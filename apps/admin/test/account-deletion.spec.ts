import { expect, test, type Page } from '@playwright/test';
import { createServer, type Server } from 'node:http';
import { join } from 'node:path';
import { adminApiKey, adminApiPort, adminOrigin } from './admin-fixture';

/*
 * S82 minimal account deletion review. UI over a fixture API: the real
 * authorization, transitions and retention rules are covered by
 * apps/api/test/account-deletion-review.integration-spec.ts.
 */
const id = '5d0b2f4e-8a61-4c1f-9e27-3b6a4c8d9e10';
const root = '/v1/admin/account-deletions';
const token = 'account-deletion-fixture';
const capture = process.env.S82_CAPTURE_DIR;

async function listen(server: Server) {
  await new Promise<void>((resolve, reject) =>
    server.once('error', reject).listen(adminApiPort, '127.0.0.1', resolve),
  );
}
async function close(server: Server) {
  await new Promise<void>((resolve) => {
    server.close(() => resolve());
    server.closeAllConnections();
  });
}
function fixture(
  handle: (
    path: string,
    method: string,
    body: unknown,
  ) => {
    status: number;
    body?: object;
  },
) {
  return createServer(async (req, res) => {
    const json = (code: number, body?: object) =>
      body
        ? res
            .writeHead(code, { 'content-type': 'application/json' })
            .end(JSON.stringify(body))
        : res.writeHead(code).end();
    if (
      req.headers.origin !== adminOrigin ||
      req.headers['x-admin-api-key'] !== adminApiKey
    )
      return json(403, {});
    const url = new URL(req.url ?? '/', adminOrigin);
    const path = url.pathname + url.search;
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
    let raw = '';
    for await (const chunk of req) raw += String(chunk);
    const result = handle(
      path,
      req.method ?? 'GET',
      raw ? JSON.parse(raw) : null,
    );
    return json(result.status, result.body);
  });
}
async function signIn(page: Page, path: string) {
  await page.goto(path);
  await expect(page).toHaveURL(/\/login$/);
  await page.getByLabel('Email address').fill('fixture@example.invalid');
  await page.getByLabel('Password').fill('Synthetic admin credential');
  await page.getByRole('button', { name: 'Sign in to operations' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(
    page.getByRole('heading', { name: /^Good to see you/ }),
  ).toBeVisible();
}

test('administrator reviews a deletion request: assign, impact, reason and history', async ({
  page,
}, info) => {
  let status = 'REQUESTED';
  let assigned: string | null = null;
  let version = '2026-12-20T09:00:00.000Z';
  let attempt = 0;
  type Event = {
    id: string;
    action: string;
    previousStatus: string | null;
    resultingStatus: string;
    actorId: string;
    actorName: string;
    byAccountHolder: boolean;
    reason: string | null;
    createdAt: string;
  };
  const history: Event[] = [
    {
      id: 'e1',
      action: 'REQUESTED',
      previousStatus: null,
      resultingStatus: 'REQUESTED',
      actorId: 'holder',
      actorName: 'Synthetic Buyer With A Long Name For Wrapping',
      byAccountHolder: true,
      reason: null,
      createdAt: version,
    },
  ];
  const item = () => ({
    id,
    status,
    requestedAt: '2026-12-20T09:00:00.000Z',
    accountName: 'Synthetic Buyer With A Long Name For Wrapping',
    accountEmail:
      'synthetic.buyer.with.a.very.long.mailbox.name@subdomain.example.invalid',
    assignedAdminId: assigned,
    assignedAdminName: assigned ? 'Fixture Administrator' : null,
  });
  const bump = () =>
    (version = new Date(Date.parse(version) + 1000).toISOString());
  const server = fixture((path, method, body) => {
    if (path.startsWith(`${root}?`))
      return { status: 200, body: { items: [item()], total: 1, page: 1 } };
    if (path === `${root}/${id}`)
      return {
        status: 200,
        body: {
          ...item(),
          version,
          accountStatus:
            status === 'REJECTED' || status === 'CANCELLED'
              ? 'ACTIVE'
              : 'DELETION_PENDING',
          accountCreatedAt: '2026-10-01T09:00:00.000Z',
          impact: [
            {
              key: 'memberships',
              label: 'Business memberships (Manufacturer Studio)',
              count: 0,
              handling: 'blocks',
            },
            {
              key: 'auditTrail',
              label: 'Security, access-grant and deletion-review history',
              count: 3,
              handling: 'retain',
            },
            {
              key: 'savedItems',
              label: 'Saved suppliers and teas',
              count: 2,
              handling: 'erase-later',
            },
          ],
          blockers: [],
          allowedDecisions:
            status === 'UNDER_REVIEW' ? ['approve', 'reject', 'cancel'] : [],
          canAssign: status === 'REQUESTED',
          processingAvailable: false,
          history,
        },
      };
    const input = body as {
      version: string;
      reason?: string;
      decision?: string;
    };
    if (path === `${root}/${id}/assign` && method === 'POST') {
      if (input.version !== version) return { status: 409, body: {} };
      status = 'UNDER_REVIEW';
      assigned = 'reviewer';
      bump();
      history.push({
        ...history[0]!,
        id: 'e2',
        action: 'ASSIGNED',
        previousStatus: 'REQUESTED',
        resultingStatus: 'UNDER_REVIEW',
        actorId: 'reviewer',
        actorName: 'Fixture Administrator',
        byAccountHolder: false,
        createdAt: version,
      });
      return { status: 204 };
    }
    if (path === `${root}/${id}/decision` && method === 'POST') {
      if (!input.reason?.trim()) return { status: 422, body: {} };
      if (++attempt === 1 || input.version !== version)
        return {
          status: 409,
          body: { error_code: 'ACCOUNT_DELETION_CONFLICT' },
        };
      status = 'REJECTED';
      bump();
      history.push({
        ...history[0]!,
        id: 'e3',
        action: 'REJECTED',
        previousStatus: 'UNDER_REVIEW',
        resultingStatus: 'REJECTED',
        actorId: 'reviewer',
        actorName: 'Fixture Administrator',
        byAccountHolder: false,
        reason: input.reason!,
        createdAt: version,
      });
      return { status: 204 };
    }
    return { status: 404, body: {} };
  });
  await listen(server);
  try {
    await signIn(page, '/account-deletions');
    const sections = page.getByText('Sections', { exact: true });
    if (await sections.isVisible()) await sections.click();
    await page
      .getByRole('link', { name: 'Account deletions', exact: true })
      .click();
    await expect(
      page.getByRole('heading', { name: 'Account deletions', level: 1 }),
    ).toBeVisible();
    await expect(page.getByText('Deletion requested').first()).toBeVisible();
    if (capture)
      await page.screenshot({
        path: join(capture, `admin-deletion-queue-${info.project.name}.png`),
        fullPage: true,
      });
    await page
      .getByRole('link', {
        name: 'Synthetic Buyer With A Long Name For Wrapping',
      })
      .click();
    await expect(page.getByText('Saved suppliers and teas')).toBeVisible();
    await expect(
      page.getByText('Personal data for final processing'),
    ).toBeVisible();
    await expect(
      page.getByText('Waiting for the owner’s retention policy'),
    ).toBeVisible();
    // No decision before the review is assigned.
    await expect(
      page.getByRole('button', { name: 'Reject request' }),
    ).toHaveCount(0);
    await page.getByRole('button', { name: 'Start review' }).click();
    await expect(page.getByText('Review assigned')).toBeVisible();
    // Nothing offers erasure or completion.
    await expect(
      page.getByRole('button', { name: /delete|erase|complete/i }),
    ).toHaveCount(0);
    const reject = page.locator('form').filter({
      has: page.getByRole('heading', { name: 'Reject request' }),
    });
    await expect(reject.getByRole('textbox')).toHaveAttribute('required', '');
    const save = async () => {
      await reject.getByRole('textbox').fill('Fixture: request was a mistake');
      await reject.getByRole('checkbox').check();
      await reject.getByRole('button', { name: 'Reject request' }).click();
    };
    await save();
    await expect(
      page.getByText(
        'The request changed. Review its current state before trying again.',
      ),
    ).toBeVisible();
    await save();
    await expect(
      page.getByText('Fixture: request was a mistake'),
    ).toBeVisible();
    await expect(
      page.getByRole('main').getByText('Rejected').first(),
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Reject request' }),
    ).toHaveCount(0);
    if (capture)
      await page.screenshot({
        path: join(capture, `admin-deletion-detail-${info.project.name}.png`),
        fullPage: true,
      });
    for (const width of [320, 360, 390, 430, 768, 1440]) {
      await page.setViewportSize({ width, height: 850 });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
  } finally {
    await close(server);
  }
});

test('an administrator without access is sent to the unauthorized page', async ({
  page,
}) => {
  const server = fixture((path) =>
    path === `${root}/${id}`
      ? { status: 403, body: { error_code: 'ADMIN_ACCESS_DENIED' } }
      : { status: 404, body: {} },
  );
  await listen(server);
  try {
    await signIn(page, `/account-deletions/${id}`);
    await page.goto(`/account-deletions/${id}`);
    await expect(page).toHaveURL(/\/unauthorized$/);
  } finally {
    await close(server);
  }
});
