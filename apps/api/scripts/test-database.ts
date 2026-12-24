import { mkdirSync } from 'node:fs';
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
  // Every run keeps a machine-readable result (per-test status, duration and
  // failure messages) so an intermittent failure leaves evidence behind
  // (S81 finding F). The folder is git-ignored.
  const results = resolve(__dirname, '../test-results');
  mkdirSync(results, { recursive: true });
  const report = resolve(
    results,
    `integration-${new Date().toISOString().replace(/[:.]/g, '-')}.json`,
  );
  await withDisposableDatabase(address, env, async (databaseUrl) => {
    const result = spawnSync(
      process.execPath,
      [
        '--experimental-vm-modules',
        resolve(__dirname, '../node_modules/jest/bin/jest.js'),
        '--config',
        'test/jest-integration.json',
        '--runInBand',
        '--json',
        '--testLocationInResults',
        `--outputFile=${report}`,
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
    process.stderr.write(`Integration results kept at ${report}\n`);
    if (result.status !== 0) throw new Error('Integration tests failed.');
  });
}

void run().catch(() => {
  process.stderr.write(
    'Isolated database tests failed; see check output above.\n',
  );
  process.exitCode = 1;
});
