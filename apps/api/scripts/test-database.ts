import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { config } from 'dotenv';
import { withDisposableDatabase } from './disposable-database';

config({ path: resolve(__dirname, '../../../.env'), quiet: true });

async function run(): Promise<void> {
  const address = new URL(process.env.DATABASE_URL ?? '');
  if (
    !['localhost', '127.0.0.1', '[::1]'].includes(address.hostname) ||
    process.env.NODE_ENV === 'production'
  ) {
    throw new Error(
      'Integration harness requires a local non-production database.',
    );
  }
  const env = { ...process.env, NODE_ENV: 'test', DEPLOYMENT_ENV: 'test' };
  await withDisposableDatabase(address, env, async (databaseUrl) => {
    const result = spawnSync(
      process.execPath,
      [
        '--experimental-vm-modules',
        resolve(__dirname, '../node_modules/jest/bin/jest.js'),
        '--config',
        'test/jest-integration.json',
        '--runInBand',
        ...process.argv.slice(2),
      ],
      {
        env: {
          ...env,
          DATABASE_URL: databaseUrl,
          TEST_DATABASE_URL: databaseUrl,
        },
        stdio: 'inherit',
      },
    );
    if (result.status !== 0) throw new Error('Integration tests failed.');
  });
}

void run().catch(() => {
  process.stderr.write(
    'Isolated database tests failed; see check output above.\n',
  );
  process.exitCode = 1;
});
