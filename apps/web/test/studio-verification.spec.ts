import { expect, test } from '@playwright/test';
import { createServer } from 'node:http';

test.use({ actionTimeout: 10000 });

test('Studio resubmits corrected evidence and the profile rechecks the public badge', async ({
  page,
}) => {
  const organization = '295fb1e2-2709-44ab-acdd-2c254dd87221';
  const studio = `/studio/organizations/${organization}`;
  const profile = '/companies/verification-fixture';
  const date = '2026-11-28T10:00:00.000Z';
  const company = {
    publicName: 'Fixture Tea Estate',
    status: 'APPROVED',
    role: 'OWNER',
  };
  const documents = [
    {
      id: 'identity',
      originalFileName: 'fixture-identity.pdf',
      kind: 'BUSINESS_IDENTITY',
    },
    {
      id: 'authority',
      originalFileName: 'fixture-authority.pdf',
      kind: 'REPRESENTATIVE_AUTHORITY',
    },
  ].map((item) => ({
    ...item,
    mimeType: 'application/pdf',
    byteSize: 1000,
    scanStatus: 'ACCEPTED',
  }));
  let verified = true;
  let pending = false;
  const server = createServer((req, res) => {
    const result =
      req.url === `/v1${profile}`
        ? {
            ...company,
            slug: 'verification-fixture',
            city: 'Guwahati',
            region: { name: 'Assam', countryCode: 'IN' },
            roles: [],
            teaTypes: [],
            processingMethods: [],
            capabilities: [],
            media: [],
            products: [],
            updatedAt: date,
            description: 'Fixture company profile.',
            verified,
            isDemo: false,
          }
        : req.url === `/v1${profile}/contact-options`
          ? { channels: [] }
          : null;
    if (!result) return res.writeHead(404).end();
    res.writeHead(200, {
      'content-type': 'application/json',
      'cache-control': 'no-store',
    });
    res.end(JSON.stringify(result));
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject).listen(4100, '127.0.0.1', resolve);
  });
  try {
    await page.route('**/api/account/**', async (route) => {
      const path = new URL(route.request().url()).pathname.replace(
        '/api/account',
        '',
      );
      if (path === studio) return route.fulfill({ json: company });
      if (path === `${studio}/evidence`)
        return route.fulfill({ json: documents });
      if (path === '/auth/csrf')
        return route.fulfill({
          json: { csrfToken: 'fixture-verification-csrf' },
        });
      if (path === `${studio}/verification`) {
        if (route.request().method() === 'POST') {
          expect(route.request().headers()['x-csrf-token']).toBe(
            'fixture-verification-csrf',
          );
          expect(route.request().postDataJSON()).toEqual({
            evidenceIds: ['identity', 'authority'],
          });
          pending = true;
        }
        return route.fulfill({
          json: {
            eligible: true,
            evidence: documents,
            latest: {
              submittedAt: date,
              status: pending ? 'IN_REVIEW' : 'CHANGES_REQUESTED',
              reason: pending ? null : 'Upload current authority.',
            },
          },
        });
      }
      return route.fulfill({ status: 404, json: {} });
    });
    await page.goto(`/studio/${organization}/evidence`);
    const verification = page.getByRole('region', {
      name: 'Business verification',
    });
    await expect(
      verification.getByText('Upload current authority.'),
    ).toBeVisible();
    await verification
      .getByLabel('Business identity document', { exact: true })
      .selectOption('identity');
    await verification
      .getByLabel('Proof you may represent the business', { exact: true })
      .selectOption('authority');
    await verification
      .getByRole('button', { name: 'Submit verification again' })
      .click();
    await expect(
      verification.getByText('Verification pending', { exact: true }),
    ).toBeVisible();
    await expect(
      verification.getByRole('list', {
        name: 'Submitted verification documents',
      }),
    ).toContainText('fixture-authority.pdf');
    for (const width of [320, 360, 375, 390, 430, 1440]) {
      await page.setViewportSize({ width, height: 850 });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true);
    }
    await page.goto(profile);
    await expect(
      page.getByText('Business verified', { exact: true }),
    ).toBeVisible();
    await expect(page.getByText(/fixture-authority.pdf/)).toHaveCount(0);
    verified = false;
    await page.reload();
    await expect(
      page.getByText('Business verified', { exact: true }),
    ).toHaveCount(0);
    await expect(
      page.getByText('Business not verified', { exact: true }),
    ).toBeVisible();
  } finally {
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections();
    });
  }
});
