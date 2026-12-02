import { expect, test } from '@playwright/test';
import { createServer } from 'node:http';
import { adminApiKey, adminApiPort, adminOrigin } from './admin-fixture';
import { capture } from './capture';

test('admin filters rate reviews, compares exact terms and records a versioned correction', async ({
  page,
}) => {
  const id = '8e63ede8-2ab5-4087-b53e-98726cf271fc';
  const queue = '/v1/admin/rate-reviews';
  const detail = `${queue}/${id}`;
  const token = 'rate-review-browser-fixture';
  const title = 'Assam Orthodox fixture';
  const terms = {
    productTitle: title,
    teaType: 'Black tea',
    grade: 'OP',
    sku: 'FIXTURE-OP',
    priceInrPerKg: '125.0010',
    minimumQuantity: '10.125',
    minimumUnit: 'KG',
    notes: 'Supplier pickup terms',
    validFrom: '2026-11-28',
    validUntil: '2030-11-28',
  };
  let reason = '';
  let filteredPage = '';
  const server = createServer((req, res) => {
    const json = (status: number, body: object) => {
      res
        .writeHead(status, { 'content-type': 'application/json' })
        .end(JSON.stringify(body));
    };
    if (
      req.headers.origin !== adminOrigin ||
      req.headers['x-admin-api-key'] !== adminApiKey
    )
      return json(403, {});
    if (req.url === '/v1/admin/auth/status') return json(200, { ready: true });
    if (req.url === '/v1/admin/auth/login' && req.method === 'POST')
      return json(200, {
        accessToken: token,
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
      });
    if (req.headers.authorization !== `Bearer ${token}`) return json(401, {});
    if (req.url === '/v1/admin/me')
      return json(200, {
        id: 'reviewer-fixture',
        fullName: 'Fixture Reviewer',
        email: 'fixture@example.invalid',
        permissions: ['dashboard:read'],
      });
    const url = new URL(req.url ?? '/', adminOrigin);
    const row = {
      id,
      title,
      company: 'Fixture Tea Company',
      version: 2,
      status: reason ? 'CHANGES_REQUESTED' : 'IN_REVIEW',
      submittedAt: '2026-11-28T10:00:00Z',
      submittedById: 'manufacturer-fixture',
      reviewedAt: reason ? '2026-11-28T11:00:00Z' : null,
      reviewerId: reason ? 'reviewer-fixture' : null,
      reason,
    };
    if (url.pathname === queue) {
      const number = url.searchParams.get('page') ?? '1';
      if (
        url.searchParams.get('company') === 'Fixture Tea' &&
        url.searchParams.get('product') === 'Orthodox' &&
        url.searchParams.get('status') === 'IN_REVIEW'
      )
        filteredPage = number;
      return json(200, { page: Number(number), total: 21, items: [row] });
    }
    if (url.pathname === detail)
      return json(200, {
        ...row,
        current: terms,
        proposed: { ...terms, priceInrPerKg: null, minimumQuantity: '20.445' },
        approvalAvailable: !reason,
        history: [row],
      });
    if (url.pathname === `${detail}/decision` && req.method === 'POST') {
      let buffer = '';
      req.setEncoding('utf8').on('data', (chunk: string) => {
        buffer += chunk;
      });
      req.on('end', () => {
        const input = JSON.parse(buffer) as {
          decision: string;
          version: number;
          confirmed: boolean;
          reason: string;
        };
        if (
          input.version !== 2 ||
          !input.confirmed ||
          input.decision !== 'CHANGES_REQUESTED' ||
          !input.reason.trim()
        )
          return json(422, { error_code: 'REVIEW_REASON_REQUIRED' });
        reason = input.reason;
        res.writeHead(204).end();
      });
      return;
    }
    return json(404, {});
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject).listen(adminApiPort, '127.0.0.1', resolve);
  });
  try {
    await page.goto('/rate-reviews');
    await expect(page).toHaveURL(/\/login$/);
    await page.getByLabel('Email address').fill('fixture@example.invalid');
    await page.getByLabel('Password').fill('Synthetic reviewer credential');
    await page.getByRole('button', { name: 'Sign in to operations' }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    // Wait for the dashboard to render before probing the mobile menu.
    await expect(
      page.getByRole('heading', { name: /^Good to see you/ }),
    ).toBeVisible();
    const sections = page.getByText('Sections', { exact: true });
    if (await sections.isVisible()) await sections.click();
    await page.getByRole('link', { name: 'Rate Reviews', exact: true }).click();
    await page.getByLabel('Manufacturer').fill('Fixture Tea');
    await page.getByLabel('Product', { exact: true }).fill('Orthodox');
    await page.getByRole('button', { name: 'Apply filters' }).click();
    await expect(page).toHaveURL(/product=Orthodox/);
    await page.getByRole('link', { name: 'Next', exact: true }).click();
    await expect(page.getByText('Page 2', { exact: true })).toBeVisible();
    expect(filteredPage).toBe('2');
    await page.getByRole('link', { name: title }).click();
    await expect(page.getByText('125.0010', { exact: true })).toBeVisible();
    await expect(
      page.getByText('Request price', { exact: true }),
    ).toBeVisible();
    await expect(page.getByText('20.445 kg', { exact: true })).toBeVisible();
    await capture(page, 'rate-review-detail');
    const submit = async (value?: string) => {
      await page
        .getByRole('combobox', { name: 'Decision', exact: true })
        .selectOption('CHANGES_REQUESTED');
      if (value) await page.getByLabel(/Reason/).fill(value);
      await page.getByLabel('Confirm decision for version 2').check();
      await page.getByRole('button', { name: 'Save decision' }).click();
    };
    await submit();
    await expect(
      page.getByText('Enter a reason for corrections or rejection.', {
        exact: true,
      }),
    ).toBeVisible();
    await submit('Confirm the revised minimum quantity.');
    await expect(
      page.getByText('Confirm the revised minimum quantity.'),
    ).toBeVisible();
    await expect(
      page.getByText(/Reviewed .* by reviewer-fixture/),
    ).toBeVisible();
    for (const width of [320, 360, 375, 390, 430, 1440]) {
      await page.setViewportSize({ width, height: 850 });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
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
