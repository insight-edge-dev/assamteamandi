import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { Client } from 'pg';

async function dropDatabase(admin: Client, name: string) {
  await admin.query(`DROP DATABASE "${name}" WITH (FORCE)`);
  const cleanup = await admin.query(
    'SELECT 1 FROM pg_database WHERE datname = $1',
    [name],
  );
  if (cleanup.rowCount !== 0) throw new Error('Test database cleanup failed.');
  process.stdout.write('Disposable database cleanup verified.\n');
}

export async function withDisposableDatabase<T>(
  address: URL,
  env: NodeJS.ProcessEnv,
  run: (databaseUrl: string) => Promise<T>,
): Promise<T> {
  if (
    !['postgresql:', 'postgres:'].includes(address.protocol) ||
    !['localhost', '127.0.0.1', '[::1]'].includes(address.hostname) ||
    env.NODE_ENV !== 'test' ||
    env.DEPLOYMENT_ENV !== 'test'
  )
    throw new Error('Disposable database requires a local test environment.');
  const name = `assam_tea_mandi_test_${randomBytes(6).toString('hex')}`;
  const server = new URL(address);
  server.pathname = '/postgres';
  const admin = new Client({
    connectionString: server.href,
    connectionTimeoutMillis: 5000,
  });
  await admin.connect();
  let created = false;
  try {
    await admin.query(`CREATE DATABASE "${name}"`);
    created = true;
    const target = new URL(address);
    target.pathname = `/${name}`;
    const result = spawnSync(
      process.execPath,
      [
        resolve(__dirname, '../node_modules/prisma/build/index.js'),
        'migrate',
        'deploy',
      ],
      {
        env: { ...env, DATABASE_URL: target.href },
        cwd: resolve(__dirname, '..'),
        stdio: 'inherit',
      },
    );
    if (result.status !== 0) throw new Error('Test database migration failed.');
    return await run(target.href);
  } finally {
    try {
      if (created) await dropDatabase(admin, name);
    } finally {
      await admin.end();
    }
  }
}
