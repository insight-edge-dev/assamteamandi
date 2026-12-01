import { defineConfig, devices } from '@playwright/test';
import { resolve } from 'node:path';

if (
  process.env.NODE_ENV !== 'test' ||
  process.env.DEPLOYMENT_ENV !== 'test' ||
  !process.env.ACCEPTANCE_FIXTURES
)
  throw new Error('Start acceptance with the isolated API test runner.');

const {
  API_BASE_URL,
  WEB_BASE_URL,
  ADMIN_BASE_URL,
  ADMIN_API_SHARED_KEY,
  ADMIN_SESSION_ENCRYPTION_KEY,
} = process.env;
const appEnv = {
  NODE_ENV: 'production',
  DEPLOYMENT_ENV: 'test',
  API_BASE_URL: API_BASE_URL!,
  DATABASE_URL: '',
};

export default defineConfig({
  testDir: '.',
  testMatch: 'journey.spec.ts',
  timeout: 150_000,
  expect: { timeout: 12_000 },
  workers: 1,
  retries: 0,
  use: { actionTimeout: 12_000, navigationTimeout: 20_000 },
  reporter: 'list',
  outputDir: resolve(process.env.ACCEPTANCE_FIXTURES, 'browser-output'),
  projects: [
    { name: 'chromium', use: devices['Desktop Chrome'] },
    { name: 'iphone-webkit', use: devices['iPhone 13'] },
  ],
  webServer: [
    {
      command:
        'node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 4310',
      cwd: resolve(__dirname, '..'),
      url: WEB_BASE_URL!,
      env: { ...appEnv, WEB_BASE_URL: WEB_BASE_URL! },
    },
    {
      command:
        'node node_modules/next/dist/bin/next start --hostname localhost --port 4311',
      cwd: resolve(__dirname, '../../admin'),
      url: `${ADMIN_BASE_URL}/login`,
      env: {
        ...appEnv,
        ADMIN_BASE_URL: ADMIN_BASE_URL!,
        ADMIN_API_SHARED_KEY: ADMIN_API_SHARED_KEY!,
        ADMIN_SESSION_ENCRYPTION_KEY: ADMIN_SESSION_ENCRYPTION_KEY!,
      },
    },
  ],
});
