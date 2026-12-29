import { expect, test } from '@playwright/test';
import { createServer, type Server } from 'node:http';

/* Early access: nothing published, registration closed, no phone step. */
let server: Server;
test.beforeAll(async () => {
  const origin = 'http://127.0.0.1:3100';
  server = createServer((req, res) => {
    const { pathname } = new URL(req.url ?? '/', origin);
    const empty = { page: 1, pages: 0, total: 0, items: [] };
    const answers: Record<string, unknown> = {
      '/v1/taxonomy': {
        roles: [],
        teaTypes: [],
        processingMethods: [],
        grades: [],
        regions: [],
      },
      '/v1/companies': empty,
      '/v1/teas': empty,
      '/v1/auth/status': {
        authenticationAvailable: true,
        sessionAvailable: true,
        phoneVerificationAvailable: false,
        emailLinks: true,
        registrationAvailable: false,
      },
    };
    const body = answers[pathname];
    res.writeHead(body ? 200 : 401, { 'content-type': 'application/json' });
    res.end(
      JSON.stringify(
        body ?? {
          error_code: 'AUTH_REQUIRED',
          message: 'Please sign in to continue.',
        },
      ),
    );
  });
  await new Promise<void>((done) => server.listen(4100, '127.0.0.1', done));
});
test.afterAll(() => {
  server.closeAllConnections();
  server.close();
});

for (const width of [320, 430, 1280])
  test(`early-access pages say what is open at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    const open = async (path: string, text: string) => {
      await page.goto(path);
      await expect(page.getByText(text).first()).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - innerWidth,
        ),
      ).toBeLessThanOrEqual(0);
    };
    await open('/companies', 'The first suppliers are still to come.');
    await expect(page.getByText('No matches this time.')).toHaveCount(0);
    await expect(page.getByText('Clear filters')).toHaveCount(0);
    await open('/teas', 'The first teas are still to come.');
    // A search that finds nothing keeps the ordinary message.
    await open('/teas?q=nothing', 'No matches this time.');
    await open('/register', 'New accounts are not open yet.');
    await expect(page.locator('input[type=password]')).toHaveCount(0);
    await open('/studio', 'Sign in to use Manufacturer Studio');
    // Unapproved legal text is always marked, and never shown in production.
    for (const path of ['/privacy', '/terms', '/support'])
      await open(path, 'Draft, not in force.');
  });
