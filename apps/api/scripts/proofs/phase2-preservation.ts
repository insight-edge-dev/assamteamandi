/** Compare existing discovery data with the pre-Phase-2 backup, without restoring over it. */
import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { config } from 'dotenv';
import { Client } from 'pg';
const root = resolve(__dirname, '../../../../');
config({ path: resolve(root, '.env'), quiet: true });
async function fingerprint(client: Client) {
  await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  try {
    const tables = await client.query<{ tablename: string }>(
      "SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename <> '_prisma_migrations' ORDER BY tablename",
    );
    const rows = [];
    for (const { tablename } of tables.rows) {
      const identifier = `"${tablename.replaceAll('"', '""')}"`;
      const result = await client.query<{ count: number; digest: string }>(
        `SELECT count(*)::int AS count, md5(COALESCE(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text)::text, '[]')) AS digest FROM public.${identifier} t`,
      );
      rows.push({ table: tablename, ...result.rows[0] });
    }
    return rows;
  } finally {
    await client.query('ROLLBACK');
  }
}
async function run() {
  const address = new URL(process.env.DATABASE_URL ?? '');
  if (
    !['localhost', '127.0.0.1'].includes(address.hostname) ||
    address.pathname !== '/assam_tea_mandi' ||
    process.env.NODE_ENV === 'production'
  )
    throw new Error('Existing local project database required.');
  const dump = readFileSync(resolve(root, 'tmp/phase2-m2/before.dump'));
  const name = `assam_tea_mandi_preservation_${randomBytes(6).toString('hex')}`;
  const current = new Client({
    connectionString: address.href,
    connectionTimeoutMillis: 5000,
  });
  await current.connect();
  let created = false;
  let restored: Client | undefined;
  try {
    await current.query(`CREATE DATABASE "${name}"`);
    created = true;
    const restore = spawnSync(
      'docker',
      [
        'compose',
        'exec',
        '-T',
        'postgres',
        'pg_restore',
        '-U',
        decodeURIComponent(address.username),
        '-d',
        name,
        '--no-owner',
        '--no-privileges',
        '--exit-on-error',
      ],
      { cwd: root, input: dump, encoding: 'utf8' },
    );
    if (restore.status !== 0)
      throw new Error(
        'Restoring backup to the new isolated review database failed.',
      );
    const reviewAddress = new URL(address);
    reviewAddress.pathname = `/${name}`;
    restored = new Client({
      connectionString: reviewAddress.href,
      connectionTimeoutMillis: 5000,
    });
    await restored.connect();
    const before = await fingerprint(restored);
    const after = await fingerprint(current);
    const unchanged = before.every((row) =>
      after.some(
        (candidate) =>
          candidate.table === row.table &&
          candidate.count === row.count &&
          candidate.digest === row.digest,
      ),
    );
    const report = {
      checkedAt: new Date().toISOString(),
      unchanged,
      before,
      after,
    };
    writeFileSync(
      resolve(root, 'tmp/phase2-m2/data-preservation.json'),
      `${JSON.stringify(report, null, 2)}\n`,
    );
    console.log(
      JSON.stringify({
        unchanged,
        existingTablesCompared: before.length,
        companies: after.find((row) => row.table === 'Organization')?.count,
        teas: after.find((row) => row.table === 'TeaProduct')?.count,
      }),
    );
    if (!unchanged)
      throw new Error(
        'Pre-existing data differs from the backup; inspect the local report.',
      );
  } finally {
    await restored?.end();
    // Only drop the fresh database allocated by this invocation, never the project database.
    if (created && /^assam_tea_mandi_preservation_[a-f0-9]{12}$/.test(name))
      await current.query(`DROP DATABASE "${name}" WITH (FORCE)`);
    await current.end();
  }
}
void run().catch(() => {
  process.stderr.write(
    'Data-preservation review failed. No restore/reset was performed against the project database.\n',
  );
  process.exitCode = 1;
});
