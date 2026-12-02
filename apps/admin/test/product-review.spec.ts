import { expect, test } from '@playwright/test';
import { createServer } from 'node:http';
import { adminApiKey, adminApiPort, adminOrigin } from './admin-fixture';
import { capture } from './capture';

test('admin filters product submissions, compares versions and requests corrections', async ({
  page,
}) => {
  const title = 'Assam Orthodox revised';
  const id = '03bcbd2a-87e3-42cd-9cae-8a08aa908ff2';
  const reviewPath = `/v1/admin/product-reviews/${id}`;
  const token = 'product-review-fixture-session';
  let reason = '';
  let filterSubmitted = false;
  const previous = {
    title: 'Assam Orthodox original',
    description: 'Original description.',
    teaType: 'Black Tea',
    grade: 'OP',
    origin: 'Assam',
    processingMethod: 'Orthodox',
    specifications: { Packaging: 'Pouch' },
  };
  const server = createServer((req, res) => {
    const json = (status: number, body: object) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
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
        id: 'fixture',
        fullName: 'Fixture Reviewer',
        email: 'fixture@example.invalid',
        permissions: ['dashboard:read'],
      });
    const row = {
      id,
      title,
      company: 'Fixture Tea Company',
      status: reason ? 'CHANGES_REQUESTED' : 'IN_REVIEW',
      action: 'PUBLISH',
      version: 2,
      submittedAt: '2026-11-28T12:00:00.000Z',
      reason,
    };
    const url = new URL(req.url ?? '/', adminOrigin);
    if (url.pathname === '/v1/admin/product-reviews') {
      if (
        url.searchParams.get('company') === 'Fixture Tea' &&
        url.searchParams.get('product') === 'Orthodox'
      )
        filterSubmitted = true;
      return json(200, { page: 1, total: 21, items: [row] });
    }
    if (url.pathname === reviewPath)
      return json(200, {
        ...row,
        current: previous,
        proposed: {
          ...previous,
          title,
          specifications: { Packaging: 'Carton' },
        },
        media: [
          {
            label: 'tea-photo.png',
            status: 'IN_REVIEW',
            reviewStatus: 'IN_REVIEW',
          },
        ],
        history: [row],
        approvalAvailable: !reason,
      });
    if (url.pathname === `${reviewPath}/decision` && req.method === 'POST') {
      let body = '';
      req.setEncoding('utf8').on('data', (chunk: string) => {
        body += chunk;
      });
      req.on('end', () => {
        const decision = JSON.parse(body) as {
          version: number;
          confirmed: boolean;
          decision: string;
          reason?: string;
        };
        if (
          decision.version !== 2 ||
          !decision.confirmed ||
          decision.decision !== 'CHANGES_REQUESTED' ||
          !decision.reason
        )
          return json(422, { error_code: 'REVIEW_REASON_REQUIRED' });
        reason = decision.reason;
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
    await page.goto('/product-reviews');
    await expect(page).toHaveURL(/\/login$/);
    await page.getByLabel('Email address').fill('fixture@example.invalid');
    await page.getByLabel('Password').fill('Synthetic reviewer credential');
    await page.getByRole('button', { name: 'Sign in to operations' }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    // Wait for the dashboard to render before probing the mobile menu.
    await expect(
      page.getByRole('heading', { name: /^Good to see you/ }),
    ).toBeVisible();
    const mobileSections = page.getByText('Sections', { exact: true });
    if (await mobileSections.isVisible()) await mobileSections.click();
    await page.getByRole('link', { name: 'Product review' }).click();
    await page.getByLabel('Company', { exact: true }).fill('Fixture Tea');
    await page.getByLabel('Product', { exact: true }).fill('Orthodox');
    await page.getByRole('button', { name: 'Apply filters' }).click();
    await expect(page).toHaveURL(/product=Orthodox/);
    await capture(page, 'product-review-queue');
    expect(filterSubmitted).toBe(true);
    await expect(page.getByRole('link', { name: 'Next' })).toHaveAttribute(
      'href',
      /page=2/,
    );
    await page.getByRole('link', { name: title }).click();
    await expect(page.getByText(previous.title)).toBeVisible();
    await expect(page.getByText('Pouch', { exact: true })).toBeVisible();
    await expect(page.getByText('Carton', { exact: true })).toBeVisible();
    await expect(page.getByText(/tea-photo.png.*in review/)).toBeVisible();
    await capture(page, 'product-review-detail');
    await page.getByLabel('I confirm the selected decision').check();
    await page.getByRole('button', { name: 'Request corrections' }).click();
    await expect(
      page.getByText('Enter a reason for corrections or rejection.', {
        exact: true,
      }),
    ).toBeVisible();
    await page
      .getByLabel('Reason for corrections or rejection')
      .fill('Clarify the packaging material.');
    await page.getByLabel('I confirm the selected decision').check();
    await page.getByRole('button', { name: 'Request corrections' }).click();
    await expect(
      page.getByText('Clarify the packaging material.'),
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
