/** Read-only local-data fingerprint for M1 preservation checks; no row values logged. */
import { resolve } from 'node:path';
import { config } from 'dotenv';
import { Client } from 'pg';

config({ path: resolve(__dirname, '../../../../.env'), quiet: true });

async function run() {
  const address = new URL(process.env.DATABASE_URL ?? '');
  if (
    !['localhost', '127.0.0.1', '[::1]'].includes(address.hostname) ||
    address.pathname !== '/assam_tea_mandi' ||
    process.env.NODE_ENV === 'production'
  )
    throw new Error('Snapshot requires the existing local project database.');
  const db = new Client({
    connectionString: address.toString(),
    connectionTimeoutMillis: 5000,
  });
  await db.connect();
  try {
    await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const tables = await db.query<{ tablename: string }>(
      "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename",
    );
    const result = [];
    for (const { tablename } of tables.rows) {
      const identifier = `"${tablename.replaceAll('"', '""')}"`;
      const rows = await db.query<{ count: number; digest: string }>(
        `SELECT count(*)::int AS count, md5(COALESCE(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text)::text, '[]')) AS digest FROM public.${identifier} t`,
      );
      result.push({ table: tablename, ...rows.rows[0] });
    }
    await db.query('COMMIT');
    process.stdout.write(`${JSON.stringify(result)}\n`);
  } finally {
    await db.end();
  }
}
void run().catch(() => {
  process.stderr.write('Read-only local snapshot failed.\n');
  process.exitCode = 1;
});
