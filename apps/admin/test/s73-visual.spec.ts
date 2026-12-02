import { expect, test } from '@playwright/test';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { adminApiKey, adminApiPort, adminOrigin } from './admin-fixture';

// S73: populated, explicitly synthetic Admin operations for design review.
// The in-test upstream serves read-only fixture data; no decision is sent.
const token = 's73-visual-session';
const id = '5c6d7e8f-9a0b-4c1d-8e2f-3a4b5c6d7e8f';
const day = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
const companies = [
  'Preview Riverside Tea Estate',
  'Preview Hill Garden Manufacturers',
  'Preview Brahmaputra Leaf Co.',
  'Preview Monsoon Tea Works',
];
const items = [
  ['Preview Second Flush Orthodox FTGFOP1', 0, 'PUBLISH', 'IN_REVIEW', 0],
  ['Preview Estate Breakfast CTC BOP', 1, 'PUBLISH', 'IN_REVIEW', 1],
  ['Preview Quick-Brew CTC Dust', 2, 'PUBLISH', 'IN_REVIEW', 2],
  ['Preview Garden Green Orthodox', 3, 'ARCHIVE', 'IN_REVIEW', 3],
  ['Preview Autumn Flush Orthodox OP', 0, 'PUBLISH', 'IN_REVIEW', 5],
  ['Preview Monsoon Blend CTC BOP', 1, 'PUBLISH', 'IN_REVIEW', 8],
  ['Preview Assam Gold Tips', 2, 'PUBLISH', 'IN_REVIEW', 12],
] as const;
const queueItems = items.map(([title, c, action, status, age], n) => ({
  id: n === 0 ? id : `5c6d7e8f-9a0b-4c1d-8e2f-${String(n).padStart(12, '0')}`,
  title,
  company: companies[c],
  status,
  action,
  version: n === 0 ? 3 : 1,
  submittedAt: day(age),
  reason: null,
}));
const current = {
  title: 'Preview Second Flush Orthodox',
  description: 'Second flush orthodox leaf from the preview estate.',
  teaType: 'Black tea',
  grade: 'FTGFOP',
  origin: 'Dibrugarh',
  processingMethod: 'Orthodox',
  specifications: {
    Format: 'Whole leaf',
    Packaging: '25 kg sack',
    Availability: 'Seasonal',
  },
};
const proposed = {
  ...current,
  title: 'Preview Second Flush Orthodox FTGFOP1',
  description:
    'Second flush orthodox leaf from the preview estate, graded FTGFOP1 with golden tips.',
  grade: 'FTGFOP1',
  specifications: {
    Format: 'Whole leaf',
    Packaging: '10 kg carton',
    Availability: 'Seasonal',
    'Leaf style': 'Wiry, golden tips',
  },
};

test('S73 Admin operations: dashboard, populated queue and review case', async ({
  page,
}, testInfo) => {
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
        fullName: 'Preview Reviewer',
        email: 'preview@example.invalid',
        permissions: ['dashboard:read'],
      });
    const url = new URL(req.url ?? '/', adminOrigin);
    const totals: Record<string, number> = {
      '/v1/admin/applications': 2,
      '/v1/admin/changes/revisions': 1,
      '/v1/admin/changes/contacts': 1,
      '/v1/admin/media-reviews': 3,
      '/v1/admin/rate-reviews': 2,
      '/v1/admin/verifications': 1,
      '/v1/admin/knowledge/articles': 0,
    };
    if (url.pathname === '/v1/admin/product-reviews')
      return json(200, {
        page: 1,
        pageSize: 20,
        total: queueItems.length,
        items: queueItems,
      });
    if (Object.hasOwn(totals, url.pathname))
      return json(200, {
        page: 1,
        pageSize: 20,
        total: totals[url.pathname],
        items: [],
      });
    if (url.pathname === `/v1/admin/product-reviews/${id}`)
      return json(200, {
        ...queueItems[0],
        current,
        proposed,
        media: [
          {
            label: 'second-flush-leaf.jpg',
            status: 'IN_REVIEW',
            reviewStatus: 'IN_REVIEW',
          },
        ],
        history: [
          queueItems[0],
          {
            id: '5c6d7e8f-9a0b-4c1d-8e2f-9a9a9a9a9a9a',
            title: current.title,
            company: companies[0],
            status: 'CHANGES_REQUESTED',
            action: 'PUBLISH',
            version: 2,
            submittedAt: day(9),
            reviewedAt: day(7),
            reviewerId: 'preview-reviewer',
            reason: 'State the grade exactly as printed on the invoice.',
          },
        ],
        approvalAvailable: true,
      });
    return json(404, {});
  });
  await new Promise<void>((done, reject) => {
    server.once('error', reject).listen(adminApiPort, '127.0.0.1', done);
  });
  const shot = (name: string) =>
    resolve(
      __dirname,
      `../../../tmp/s73/visual-review/after/${name}-${testInfo.project.name}.png`,
    );
  try {
    if (testInfo.project.name === 'chromium')
      await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/login');
    await page.getByLabel('Email address').fill('preview@example.invalid');
    await page.getByLabel('Password').fill('Synthetic preview credential');
    await page.getByRole('button', { name: 'Sign in to operations' }).click();
    await expect(
      page.getByRole('heading', { name: /^Good to see you/ }),
    ).toBeVisible();
    // 2 + 2 (changes) + 7 + 3 + 2 + 1 + 0 = 17 from the fixture totals.
    await expect(page.getByText('17', { exact: true })).toBeVisible();
    await page.screenshot({ path: shot('admin-dashboard'), fullPage: true });

    await page.goto('/product-reviews');
    await expect(
      page.getByRole('link', { name: queueItems[0]!.title }),
    ).toBeVisible();
    await expect(page.getByText('Today').first()).toBeVisible();
    await page.screenshot({ path: shot('admin-queue'), fullPage: true });

    await page.getByRole('link', { name: queueItems[0]!.title }).click();
    await expect(page.getByText('10 kg carton', { exact: true })).toBeVisible();
    await expect(
      page.getByText('State the grade exactly as printed on the invoice.'),
    ).toBeVisible();
    await page.screenshot({ path: shot('admin-case'), fullPage: true });
    // Destructive decisions still ask for confirmation; cancel it.
    await page.getByLabel('I confirm the selected decision').check();
    await page.getByRole('button', { name: 'Reject', exact: true }).click();
    const dialog = page.getByRole('dialog', {
      name: 'Reject this listing submission?',
    });
    await expect(dialog).toBeVisible();
    await page.screenshot({ path: shot('admin-case-dialog') });
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  } finally {
    await new Promise<void>((done) => {
      server.close(() => done());
      server.closeAllConnections();
    });
  }
});
