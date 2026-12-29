import { defineConfig, devices } from '@playwright/test';

// These specs own the upstream port used by the real API in other specs.
const upstreamFixtures = [
  '**/early-access.spec.ts',
  '**/knowledge-public.spec.ts',
  '**/public-rates.spec.ts',
  '**/studio-company-suspension.spec.ts',
  '**/studio-product-review.spec.ts',
  '**/studio-rates.spec.ts',
  '**/studio-rates-visual.spec.ts',
  '**/s73-studio-visual.spec.ts',
  '**/s741-visual.spec.ts',
  '**/studio-verification.spec.ts',
  '**/trusted-ingress.spec.ts',
];
const upstream = process.env.PLAYWRIGHT_UPSTREAM;

export default defineConfig({
  testDir: './test',
  testMatch: upstream === 'fixture' ? upstreamFixtures : undefined,
  testIgnore: upstream === 'api' ? upstreamFixtures : undefined,
  outputDir: upstream ? `test-results/${upstream}` : undefined,
  timeout: 90000,
  expect: { timeout: 15000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [
    ['list'],
    [
      'html',
      {
        open: 'never',
        outputFolder: upstream && `playwright-report/${upstream}`,
      },
    ],
  ],
  use: {
    baseURL: 'http://127.0.0.1:3100',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    reducedMotion: 'reduce',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'iphone-webkit', use: { ...devices['iPhone 13'] } },
  ],
  webServer: {
    command: 'pnpm start --port 3100',
    url: 'http://127.0.0.1:3100',
    reuseExistingServer: false,
    timeout: 60000,
    env: {
      NODE_ENV: 'production',
      DEPLOYMENT_ENV: 'test',
      API_BASE_URL: 'http://127.0.0.1:4100',
      NEXT_PUBLIC_API_BASE_URL: 'http://127.0.0.1:4100',
      WEB_BASE_URL: 'http://127.0.0.1:3100',
    },
  },
});
