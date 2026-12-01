import { resolve } from 'node:path';
import { config } from 'dotenv';
import { Client } from 'pg';
import { validateEnvironment } from '../src/config/environment';

config({ path: resolve(__dirname, '../../../.env'), quiet: true });

async function run(): Promise<void> {
  const environment = validateEnvironment(process.env);
  const address = new URL(environment.DATABASE_URL);
  if (
    !['localhost', '127.0.0.1', '[::1]'].includes(address.hostname) ||
    environment.NODE_ENV === 'production'
  ) {
    throw new Error(
      'Database smoke check requires a local non-production database.',
    );
  }
  const client = new Client({
    connectionString: environment.DATABASE_URL,
    connectionTimeoutMillis: 5000,
  });
  try {
    await client.connect();
    const result = await client.query('SELECT 1 AS connected');
    if (result.rows[0]?.connected !== 1)
      throw new Error('Unexpected connectivity result.');
    process.stdout.write('Local PostgreSQL connectivity passed.\n');
  } finally {
    await client.end();
  }
}
void run().catch(() => {
  process.stderr.write(
    'Local database check failed. Check PostgreSQL availability and local environment values.\n',
  );
  process.exitCode = 1;
});
