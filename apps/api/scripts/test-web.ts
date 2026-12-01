import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { config } from 'dotenv';
import { Client } from 'pg';
import { createDatabaseClient } from '../src/database/client';
import { seedDemo } from '../prisma/demo';

config({ path: resolve(__dirname, '../../../.env'), quiet: true });

function runBrowser(upstream: 'api' | 'fixture', env: NodeJS.ProcessEnv) {
  const result = spawnSync(
    process.execPath,
    [
      resolve(__dirname, '../../web/node_modules/@playwright/test/cli.js'),
      'test',
      ...(process.env.PLAYWRIGHT_GREP
        ? ['--grep', process.env.PLAYWRIGHT_GREP, '--pass-with-no-tests']
        : []),
    ],
    {
      cwd: resolve(__dirname, '../../web'),
      env: { ...env, PLAYWRIGHT_UPSTREAM: upstream },
      stdio: 'inherit',
    },
  );
  return result.status === 0;
}

async function runAgainstApi(): Promise<boolean> {
  const address = new URL(process.env.DATABASE_URL ?? '');
  if (
    !['localhost', '127.0.0.1', '[::1]'].includes(address.hostname) ||
    process.env.NODE_ENV === 'production'
  )
    throw new Error('Browser tests require a local non-production database.');
  const name = `assam_tea_mandi_test_web_${randomBytes(5).toString('hex')}`;
  const admin = new Client({
    connectionString: address.toString(),
    connectionTimeoutMillis: 5000,
  });
  await admin.connect();
  let created = false;
  let api: ReturnType<typeof spawn> | undefined;
  try {
    await admin.query(`CREATE DATABASE "${name}"`);
    created = true;
    address.pathname = `/${name}`;
    const env = {
      ...process.env,
      DATABASE_URL: address.toString(),
      NODE_ENV: 'test',
      DEPLOYMENT_ENV: 'test',
      API_PORT: '4100',
      API_BASE_URL: 'http://127.0.0.1:4100',
      WEB_BASE_URL: 'http://127.0.0.1:3100',
      PUBLIC_RATE_LIMIT: '3000',
    };
    const migration = spawnSync(
      process.execPath,
      [
        resolve(__dirname, '../node_modules/prisma/build/index.js'),
        'migrate',
        'deploy',
      ],
      { env, stdio: 'inherit' },
    );
    if (migration.status !== 0)
      throw new Error('Browser test migration failed.');
    const client = createDatabaseClient(address.toString());
    try {
      await seedDemo(client);
    } finally {
      await client.$disconnect();
    }
    api = spawn(process.execPath, [resolve(__dirname, '../dist/src/main.js')], {
      env,
      stdio: 'ignore',
    });
    let ready = false;
    const startupBegan = Date.now();
    while (Date.now() - startupBegan < 60000) {
      if (api.exitCode !== null)
        throw new Error('Test API could not start; port 4100 must be free.');
      try {
        if (
          (
            await fetch('http://127.0.0.1:4100/v1/health', {
              signal: AbortSignal.timeout(2000),
            })
          ).ok
        ) {
          ready = true;
          break;
        }
      } catch {
        /* Wait for this owned process. */
      }
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    if (!ready) throw new Error('Test API readiness timed out.');
    process.stdout.write(
      `Isolated API ready in ${Date.now() - startupBegan} ms.\n`,
    );
    return runBrowser('api', env);
  } finally {
    if (api && api.exitCode === null) {
      const ended = new Promise<void>((resolve) =>
        api!.once('exit', () => resolve()),
      );
      api.kill();
      await ended;
    }
    if (created) await admin.query(`DROP DATABASE "${name}" WITH (FORCE)`);
    await admin.end();
  }
}

async function run(): Promise<void> {
  const apiPassed = await runAgainstApi();
  const fixturesPassed = runBrowser('fixture', process.env);
  if (!apiPassed || !fixturesPassed) throw new Error('Browser tests failed.');
}
void run().catch((error) => {
  process.stderr.write(
    `${error instanceof Error ? error.message : 'Browser test harness failed.'}\n`,
  );
  process.exitCode = 1;
});
