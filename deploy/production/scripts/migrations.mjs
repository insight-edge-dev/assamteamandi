// Migration compatibility classifier for deploy.sh and rollback.sh.
//
// A migration is classified by what it means for the PREVIOUS application
// release still running against the new schema (during a deploy, and after a
// code rollback):
//   additive    - the previous release keeps working (new tables, nullable or
//                 defaulted columns, plain indexes, constraints on new tables);
//   conditional - usually fine, but needs a human look (new enum values the
//                 old Prisma client cannot read, new CHECK/UNIQUE rules on
//                 existing tables, data backfills, triggers on existing tables,
//                 dropped indexes, anything unrecognised);
//   breaking    - the previous release will fail or data is lost (DROP or
//                 RENAME of tables/columns/types, column type changes, NOT NULL
//                 columns without a default, DELETE/TRUNCATE).
// Nothing is assumed backward-compatible: unknown statements are conditional.
//
//   node migrations.mjs classify <migrations-dir>
//   node migrations.mjs plan <migrations-dir> <applied-names-file>
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const rank = { additive: 0, conditional: 1, breaking: 2 };
export const worst = (classes) =>
  classes.reduce((a, b) => (rank[b] > rank[a] ? b : a), 'additive');

/** Splits SQL into statements; understands comments, quotes and $tag$ bodies. */
export function statements(sql) {
  const out = [];
  let current = '';
  for (let i = 0; i < sql.length;) {
    const rest = sql.slice(i);
    let match;
    if (rest.startsWith('--')) {
      const end = sql.indexOf('\n', i);
      i = end === -1 ? sql.length : end + 1;
      current += ' ';
    } else if (rest.startsWith('/*')) {
      const end = sql.indexOf('*/', i + 2);
      i = end === -1 ? sql.length : end + 2;
      current += ' ';
    } else if ((match = /^\$[A-Za-z_]*\$/.exec(rest))) {
      const tag = match[0];
      const end = sql.indexOf(tag, i + tag.length);
      const stop = end === -1 ? sql.length : end + tag.length;
      current += sql.slice(i, stop);
      i = stop;
    } else if (rest[0] === "'" || rest[0] === '"') {
      const quote = rest[0];
      let j = i + 1;
      while (j < sql.length) {
        if (sql[j] === quote && sql[j + 1] === quote) j += 2;
        else if (sql[j] === quote) break;
        else j++;
      }
      current += sql.slice(i, j + 1);
      i = j + 1;
    } else if (rest[0] === ';') {
      if (current.trim()) out.push(current.trim().replace(/\s+/g, ' '));
      current = '';
      i++;
    } else {
      current += rest[0];
      i++;
    }
  }
  if (current.trim()) out.push(current.trim().replace(/\s+/g, ' '));
  return out;
}

const ident = String.raw`(?:"(?:[^"]|"")+"|[A-Za-z_][\w$]*)(?:\.(?:"(?:[^"]|"")+"|[A-Za-z_][\w$]*))?`;
const name = (value) =>
  value
    ?.replace(/^(?:"?public"?\.)/i, '')
    .replace(/^"|"$/g, '')
    .replace(/""/g, '"');

/** Removes string literals and $..$ bodies so keywords inside them are ignored. */
const code = (statement) =>
  statement
    .replace(/\$([A-Za-z_]*)\$[\s\S]*?\$\1\$/g, '$$body$$')
    .replace(/'(?:[^']|'')*'/g, "''");

/** Splits an ALTER TABLE action list on top-level commas. */
function actions(list) {
  const parts = [];
  let depth = 0;
  let current = '';
  for (const char of list) {
    if (char === '(') depth++;
    if (char === ')') depth--;
    if (char === ',' && depth === 0) {
      parts.push(current.trim());
      current = '';
    } else current += char;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

function classifyAlterTable(table, list, fresh) {
  const results = [];
  for (const action of actions(list)) {
    const upper = action.toUpperCase();
    const on = `ALTER TABLE ${table}: ${action.slice(0, 80)}`;
    if (fresh.has(table)) results.push(['additive', on]);
    else if (/^DROP\s+(COLUMN\b|(?!CONSTRAINT)\S)/.test(upper))
      results.push(['breaking', on]);
    else if (/^RENAME\b/.test(upper)) results.push(['breaking', on]);
    else if (/^ALTER\s+(COLUMN\s+)?\S+\s+(SET\s+DATA\s+)?TYPE\b/.test(upper))
      results.push(['breaking', on]);
    else if (
      /^ADD\s+(COLUMN\s+)?/.test(upper) &&
      !/^ADD\s+(CONSTRAINT|PRIMARY|UNIQUE|CHECK|FOREIGN|EXCLUDE)\b/.test(upper)
    ) {
      const notNull = /\bNOT\s+NULL\b/.test(upper);
      const hasDefault =
        /\bDEFAULT\b/.test(upper) || /\bGENERATED\b/.test(upper);
      if (notNull && !hasDefault)
        results.push(['breaking', `${on} (NOT NULL without DEFAULT)`]);
      else if (/\bREFERENCES\b/.test(upper)) results.push(['additive', on]);
      else results.push(['additive', on]);
    } else if (/^ADD\s+(CONSTRAINT\s+\S+\s+)?FOREIGN\s+KEY\b/.test(upper)) {
      results.push(['conditional', `${on} (foreign key on an existing table)`]);
    } else if (
      /^ADD\s+(CONSTRAINT\s+\S+\s+)?(CHECK|UNIQUE|PRIMARY|EXCLUDE)\b/.test(
        upper,
      )
    ) {
      results.push(['conditional', `${on} (new rule on an existing table)`]);
    } else if (/^ALTER\s+(COLUMN\s+)?\S+\s+SET\s+NOT\s+NULL\b/.test(upper)) {
      results.push(['conditional', `${on} (previous release may write NULL)`]);
    } else if (
      /^ALTER\s+(COLUMN\s+)?\S+\s+(DROP\s+NOT\s+NULL|DROP\s+DEFAULT)\b/.test(
        upper,
      )
    ) {
      results.push(['conditional', on]);
    } else if (/^ALTER\s+(COLUMN\s+)?\S+\s+SET\s+DEFAULT\b/.test(upper)) {
      results.push(['additive', on]);
    } else if (/^DROP\s+CONSTRAINT\b/.test(upper)) {
      results.push(['conditional', on]);
    } else results.push(['conditional', `${on} (unrecognised)`]);
  }
  return results;
}

/** @returns {{class: string, reasons: string[]}} */
export function classifySql(sql) {
  const fresh = new Set();
  const results = [];
  for (const statement of statements(sql)) {
    const text = code(statement);
    const upper = text.toUpperCase();
    let m;
    const add = (cls, why = statement.slice(0, 100)) =>
      results.push([cls, why]);
    if (/^(BEGIN|COMMIT|START TRANSACTION|END)$/.test(upper)) continue;
    if (
      (m = new RegExp(
        `^CREATE\\s+(?:UNLOGGED\\s+)?TABLE\\s+(?:IF\\s+NOT\\s+EXISTS\\s+)?(${ident})`,
        'i',
      ).exec(text))
    ) {
      fresh.add(name(m[1]));
      add('additive');
    } else if (
      (m = new RegExp(
        `^ALTER\\s+TABLE\\s+(?:IF\\s+EXISTS\\s+)?(?:ONLY\\s+)?(${ident})\\s+(.*)$`,
        'is',
      ).exec(text))
    ) {
      const table = name(m[1]);
      if (/^(ENABLE|DISABLE|FORCE|NO\s+FORCE)\b/i.test(m[2]))
        add('conditional');
      else
        for (const [cls, why] of classifyAlterTable(table, m[2], fresh))
          add(cls, why);
    } else if (
      (m = new RegExp(
        `^CREATE\\s+(UNIQUE\\s+)?INDEX\\s+(?:CONCURRENTLY\\s+)?(?:IF\\s+NOT\\s+EXISTS\\s+)?(?:${ident}\\s+)?ON\\s+(?:ONLY\\s+)?(${ident})`,
        'i',
      ).exec(text))
    ) {
      add(m[1] && !fresh.has(name(m[2])) ? 'conditional' : 'additive');
    } else if (
      /^CREATE\s+(TYPE|SEQUENCE|SCHEMA\s+IF\s+NOT\s+EXISTS|EXTENSION\s+IF\s+NOT\s+EXISTS)\b/.test(
        upper,
      )
    ) {
      add('additive');
    } else if (/^ALTER\s+TYPE\s+\S+\s+ADD\s+VALUE\b/.test(upper)) {
      add(
        'conditional',
        `${statement.slice(0, 100)} (previous Prisma client cannot read the new value)`,
      );
    } else if (/^ALTER\s+TYPE\s+\S+\s+RENAME\b/.test(upper)) {
      add('breaking');
    } else if (
      (m = new RegExp(
        `^CREATE\\s+(?:OR\\s+REPLACE\\s+)?(?:CONSTRAINT\\s+)?TRIGGER\\s+\\S+\\s+.*?\\bON\\s+(${ident})`,
        'is',
      ).exec(text))
    ) {
      add(fresh.has(name(m[1])) ? 'additive' : 'conditional');
    } else if (/^CREATE\s+(OR\s+REPLACE\s+)?FUNCTION\b/.test(upper)) {
      add(/^CREATE\s+OR\s+REPLACE\b/.test(upper) ? 'conditional' : 'additive');
    } else if (
      (m = new RegExp(
        `^(?:WITH\\s+.*?\\)\\s*)?INSERT\\s+INTO\\s+(${ident})`,
        'is',
      ).exec(text)) ||
      (m = new RegExp(
        `^WITH\\s+\\S+\\s+AS\\s*\\(\\s*INSERT\\s+INTO\\s+(${ident})`,
        'is',
      ).exec(text))
    ) {
      add(
        fresh.has(name(m[1])) ? 'additive' : 'conditional',
        `${statement.slice(0, 100)} (data change)`,
      );
    } else if (
      (m = new RegExp(`^UPDATE\\s+(?:ONLY\\s+)?(${ident})`, 'i').exec(text))
    ) {
      add(
        fresh.has(name(m[1])) ? 'additive' : 'conditional',
        `${statement.slice(0, 100)} (data change)`,
      );
    } else if (/^(DELETE\s+FROM|TRUNCATE)\b/.test(upper)) {
      add('breaking', `${statement.slice(0, 100)} (data removal)`);
    } else if (
      /^DROP\s+(TABLE|TYPE|SCHEMA|VIEW|MATERIALIZED\s+VIEW|SEQUENCE|EXTENSION)\b/.test(
        upper,
      )
    ) {
      add('breaking');
    } else if (/^DROP\s+(INDEX|TRIGGER|FUNCTION)\b/.test(upper)) {
      add('conditional');
    } else if (/^COMMENT\s+ON\b/.test(upper)) {
      add('additive');
    } else add('conditional', `${statement.slice(0, 100)} (unrecognised)`);
  }
  const cls = worst(results.map(([c]) => c));
  return {
    class: cls,
    reasons: results
      .filter(([c]) => c !== 'additive')
      .map(([c, why]) => `${c}: ${why}`),
  };
}

export function releaseMigrations(dir) {
  return readdirSync(dir, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isDirectory() &&
        existsSync(join(dir, entry.name, 'migration.sql')),
    )
    .map((entry) => entry.name)
    .sort();
}

export function classifyDir(dir) {
  return releaseMigrations(dir).map((migration) => ({
    name: migration,
    ...classifySql(readFileSync(join(dir, migration, 'migration.sql'), 'utf8')),
  }));
}

/**
 * pending: in the release, not yet applied (deploy will apply them).
 * extra:   applied, but unknown to the release (the release is older).
 * Each class says how the PREVIOUS code fares with those migrations present.
 */
export function plan(dir, applied, newerDir) {
  const classified = classifyDir(dir);
  const known = new Set(classified.map((m) => m.name));
  const done = new Set(applied);
  const pending = classified.filter((m) => !done.has(m.name));
  const extraNames = applied.filter((m) => !known.has(m));
  // Classify the extra migrations from the newer release that introduced them.
  const newer = newerDir
    ? new Map(classifyDir(newerDir).map((m) => [m.name, m]))
    : new Map();
  const extra = extraNames.map(
    (m) =>
      newer.get(m) ?? {
        name: m,
        class: 'breaking',
        reasons: ['breaking: migration source unavailable'],
      },
  );
  return {
    pending: pending.map(({ name: n, class: c }) => ({ name: n, class: c })),
    pendingClass: worst(pending.map((m) => m.class)),
    extra: extra.map(({ name: n, class: c }) => ({ name: n, class: c })),
    extraClass: worst(extra.map((m) => m.class)),
    reasons: [...pending, ...extra].flatMap((m) =>
      m.reasons.map((why) => `${m.name}: ${why}`),
    ),
  };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const [command, dir, appliedFile, newerDir] = process.argv.slice(2);
  if (command === 'classify' && dir) {
    console.log(JSON.stringify(classifyDir(dir), null, 2));
  } else if (command === 'plan' && dir && appliedFile) {
    const applied = readFileSync(appliedFile, 'utf8')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    console.log(JSON.stringify(plan(dir, applied, newerDir), null, 2));
  } else {
    console.error(
      'usage: migrations.mjs classify <dir> | plan <dir> <applied-file> [newer-dir]',
    );
    process.exitCode = 2;
  }
}
