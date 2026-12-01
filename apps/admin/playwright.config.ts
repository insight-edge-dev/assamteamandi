import { defineConfig, devices } from '@playwright/test';
import {
  adminApiKey,
  adminApiPort,
  adminCookieKey,
  adminOrigin,
} from './test/admin-fixture';

export default defineConfig({
  testDir: './test',
  reporter: 'list',
  workers: 1,
  retries: 0,
  use: { baseURL: 'http://127.0.0.1:3001', reducedMotion: 'reduce' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'webkit', use: { ...devices['iPhone 13'] } },
  ],
  webServer: {
    command: 'pnpm start',
    url: 'http://127.0.0.1:3001/login',
    reuseExistingServer: false,
    timeout: 60000,
    env: {
      NODE_ENV: 'production',
      DEPLOYMENT_ENV: 'test',
      ADMIN_BASE_URL: adminOrigin,
      API_BASE_URL: `http://127.0.0.1:${adminApiPort}`,
      ADMIN_API_SHARED_KEY: adminApiKey,
      ADMIN_SESSION_ENCRYPTION_KEY: adminCookieKey,
    },
  },
});
