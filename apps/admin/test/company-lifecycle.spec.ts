import { expect, test } from '@playwright/test';
import { createServer } from 'node:http';
import { adminApiKey, adminApiPort, adminOrigin } from './admin-fixture';

test('administrator suspends and reactivates a company with reason and visible history', async ({
  page,
}) => {
  const id = '21971923-5f13-4718-b5ba-540e8c965f44';
  const company = '/v1/admin/companies';
  const token = 'company-lifecycle-fixture';
  const history: object[] = [];
  let status: 'APPROVED' | 'SUSPENDED' = 'APPROVED';
  let version = '2026-11-28T11:00:00.000Z';
  let attempt = 0;
  const server = createServer(async (req, res) => {
    const json = (code: number, body: object) =>
      res
        .writeHead(code, { 'content-type': 'application/json' })
        .end(JSON.stringify(body));
    if (
      req.headers.origin !== adminOrigin ||
      req.headers['x-admin-api-key'] !== adminApiKey
    )
      return json(403, {});
    const path = new URL(req.url ?? '/', adminOrigin).pathname;
    if (path === '/v1/admin/auth/status') return json(200, { ready: true });
    if (path === '/v1/admin/auth/login')
      return json(200, {
        accessToken: token,
        expiresAt: new Date(Date.now() + 120000).toISOString(),
      });
    if (req.headers.authorization !== `Bearer ${token}`) return json(401, {});
    if (path === '/v1/admin/me')
      return json(200, {
        id: 'reviewer',
        fullName: 'Fixture Administrator',
        email: 'fixture@example.invalid',
        permissions: ['dashboard:read'],
      });
    const item = {
      id,
      slug: 'fixture-manufacturer',
      publicName: 'Fixture manufacturer',
      status,
    };
    if (path === company)
      return json(200, { items: [item], page: 1, total: 1 });
    if (path === `${company}/${id}`)
      return json(200, {
        ...item,
        history,
        version,
        publishedAt: '2026-11-27T11:00:00.000Z',
      });
    const action = status === 'APPROVED' ? 'suspend' : 'reactivate';
    if (path === `${company}/${id}/${action}` && req.method === 'POST') {
      let raw = '';
      for await (const chunk of req) raw += String(chunk);
      const body = JSON.parse(raw) as {
        reason: string;
        confirmed: boolean;
        version: string;
        expectedStatus: string;
      };
      if (!body.reason.trim() || !body.confirmed) return json(422, {});
      if (
        ++attempt === 1 ||
        body.version !== version ||
        body.expectedStatus !== status
      ) {
        return json(409, { error_code: 'COMPANY_LIFECYCLE_CONFLICT' });
      }
      const previousStatus = status;
      status = status === 'APPROVED' ? 'SUSPENDED' : 'APPROVED';
      version = new Date(Date.parse(version) + 1000).toISOString();
      history.unshift({
        id: String(attempt),
        previousStatus,
        resultingStatus: status,
        reason: body.reason,
        actorId: 'fixture-admin',
        createdAt: version,
      });
      return res.writeHead(204).end();
    }
    return json(404, {});
  });
  await new Promise<void>((resolve, reject) =>
    server.once('error', reject).listen(adminApiPort, '127.0.0.1', resolve),
  );
  try {
    await page.goto('/companies');
    await expect(page).toHaveURL(/\/login$/);
    await page.getByLabel('Email address').fill('fixture@example.invalid');
    await page.getByLabel('Password').fill('Synthetic admin credential');
    await page.getByRole('button', { name: 'Sign in to operations' }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    // Wait for the dashboard to render before probing the mobile menu.
    await expect(
      page.getByRole('heading', { name: /^Good to see you/ }),
    ).toBeVisible();
    const sections = page.getByText('Sections', { exact: true });
    if (await sections.isVisible()) await sections.click();
    await page
      .getByRole('link', { name: 'Manufacturers', exact: true })
      .click();
    await page.getByRole('link', { name: 'Fixture manufacturer' }).click();
    await expect(page.getByText('Current status: Approved')).toBeVisible();
    const save = async (label: string, reason: string) => {
      await page.getByLabel('Reason', { exact: true }).fill(reason);
      await page.getByRole('checkbox', { name: /^Confirm/ }).check();
      await page.getByRole('button', { name: label, exact: true }).click();
    };
    await expect(page.getByLabel('Reason', { exact: true })).toHaveAttribute(
      'required',
      '',
    );
    await save('Suspend company', 'Fixture safety review');
    await expect(
      page.getByText(
        'The company changed. Review its current state before trying again.',
      ),
    ).toBeVisible();
    await save('Suspend company', 'Fixture safety review');
    await expect(page.getByText('Current status: Suspended')).toBeVisible();
    await expect(page.getByText('Approved → Suspended')).toBeVisible();
    await expect(page.getByText('Fixture safety review')).toBeVisible();
    await save('Reactivate company', 'Fixture safety clearance');
    await expect(page.getByText('Current status: Approved')).toBeVisible();
    await expect(page.getByText('Suspended → Approved')).toBeVisible();
    await expect(page.getByText('Fixture safety clearance')).toBeVisible();
    for (const width of [320, 360, 375, 390, 430, 1440]) {
      await page.setViewportSize({ width, height: 850 });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
  } finally {
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections();
    });
  }
});
