import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import {
  classifySql,
  classifyDir,
  plan,
  statements,
} from '../scripts/migrations.mjs';

const real = fileURLToPath(
  new URL('../../../apps/api/prisma/migrations', import.meta.url),
);
const cls = (sql) => classifySql(sql).class;

test('statement splitting respects comments, quotes and dollar-quoted bodies', () => {
  const sql = `-- a; comment
CREATE TABLE "a;b" (x text DEFAULT ';');
/* block; */ CREATE FUNCTION f() RETURNS trigger AS $$ BEGIN RETURN NEW; END; $$ LANGUAGE plpgsql;
SELECT 1`;
  assert.equal(statements(sql).length, 3);
});

test('additive changes keep the previous release working', () => {
  for (const sql of [
    'CREATE TABLE "T" (id uuid PRIMARY KEY); ALTER TABLE "T" ADD CONSTRAINT "c" CHECK (id IS NOT NULL);',
    'CREATE TABLE "T" (id uuid); ALTER TABLE "T" ADD CONSTRAINT "f" FOREIGN KEY (id) REFERENCES "U"(id);',
    'CREATE INDEX "i" ON "Existing"("x");',
    'ALTER TABLE "Existing" ADD COLUMN "note" TEXT;',
    'ALTER TABLE "Existing" ADD COLUMN "flag" BOOLEAN NOT NULL DEFAULT false, ADD COLUMN "ids" UUID[] NOT NULL DEFAULT ARRAY[]::UUID[];',
    "CREATE TYPE \"Kind\" AS ENUM ('A', 'B');",
    'CREATE EXTENSION IF NOT EXISTS pg_trgm;',
    'BEGIN; CREATE TABLE "N" (id int); INSERT INTO "N" VALUES (1); COMMIT;',
  ])
    assert.equal(cls(sql), 'additive', sql);
});

test('conditional changes need review before a code rollback', () => {
  for (const sql of [
    'ALTER TYPE "Status" ADD VALUE \'NEW\';',
    'ALTER TABLE "Existing" ADD CONSTRAINT "c" CHECK (x > 0);',
    'ALTER TABLE "Existing" ADD CONSTRAINT "f" FOREIGN KEY (a) REFERENCES "B"(id);',
    'CREATE UNIQUE INDEX "u" ON "Existing"("x");',
    'UPDATE "Existing" SET a = b;',
    'INSERT INTO "Existing" (a) SELECT 1;',
    'DROP INDEX "i";',
    'ALTER TABLE "Existing" ALTER COLUMN "a" SET NOT NULL;',
    'CREATE TRIGGER t AFTER INSERT ON "Existing" FOR EACH ROW EXECUTE FUNCTION f();',
    'GRANT SELECT ON "Existing" TO someone;',
  ])
    assert.equal(cls(sql), 'conditional', sql);
});

test('breaking changes are never treated as compatible', () => {
  for (const sql of [
    'DROP TABLE "Existing";',
    'ALTER TABLE "Existing" DROP COLUMN "a";',
    'ALTER TABLE "Existing" RENAME COLUMN "a" TO "b";',
    'ALTER TABLE "Existing" RENAME TO "Other";',
    'ALTER TABLE "Existing" ALTER COLUMN "a" TYPE BIGINT;',
    'ALTER TABLE "Existing" ADD COLUMN "required" TEXT NOT NULL;',
    "ALTER TYPE \"Status\" RENAME VALUE 'A' TO 'B';",
    'DELETE FROM "Existing";',
    'TRUNCATE "Existing";',
    'DROP TYPE "Kind";',
  ])
    assert.equal(cls(sql), 'breaking', sql);
});

test('keywords inside strings and function bodies do not change the class', () => {
  assert.equal(
    cls('CREATE TABLE "T" (note text DEFAULT \'DROP TABLE x\');'),
    'additive',
  );
  assert.equal(
    cls(
      'CREATE FUNCTION g() RETURNS void AS $fn$ BEGIN DELETE FROM x; END $fn$ LANGUAGE plpgsql;',
    ),
    'additive',
  );
});

test('the 24 repository migrations: none breaking, five conditional', () => {
  const result = classifyDir(real);
  assert.equal(result.length, 24);
  assert.deepEqual(
    result.filter((m) => m.class === 'breaking'),
    [],
  );
  assert.deepEqual(
    result.filter((m) => m.class === 'conditional').map((m) => m.name),
    [
      '202611260002_media_lifecycle',
      '202611280003_initial_application_review',
      '202611280005_media_moderation',
      '202611280009_rate_contact_intent',
      '202612260001_s82_email_change_deletion_review',
    ],
  );
  assert.equal(
    result.find((m) => m.name === '202611170001_discovery').class,
    'additive',
  );
});

function fakeRelease(migrations) {
  const dir = mkdtempSync(join(tmpdir(), 'atm-mig-'));
  for (const [name, sql] of Object.entries(migrations)) {
    mkdirSync(join(dir, name));
    writeFileSync(join(dir, name, 'migration.sql'), sql);
  }
  return dir;
}

test('plan reports pending migrations for a deploy and extra ones for a rollback', () => {
  const older = fakeRelease({ '1_a': 'CREATE TABLE "A" (id int);' });
  const newer = fakeRelease({
    '1_a': 'CREATE TABLE "A" (id int);',
    '2_b': 'ALTER TABLE "A" ADD COLUMN b text;',
    '3_c': 'ALTER TYPE "S" ADD VALUE \'X\';',
  });
  const deploy = plan(newer, ['1_a']);
  assert.deepEqual(
    deploy.pending.map((m) => m.name),
    ['2_b', '3_c'],
  );
  assert.equal(deploy.pendingClass, 'conditional');
  assert.deepEqual(deploy.extra, []);

  const rollback = plan(older, ['1_a', '2_b', '3_c'], newer);
  assert.deepEqual(rollback.pending, []);
  assert.deepEqual(
    rollback.extra.map((m) => m.name),
    ['2_b', '3_c'],
  );
  assert.equal(rollback.extraClass, 'conditional');

  // Without the newer release's SQL, unknown applied migrations are breaking.
  assert.equal(plan(older, ['1_a', '9_unknown']).extraClass, 'breaking');
});
