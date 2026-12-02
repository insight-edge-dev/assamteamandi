import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { createServer } from 'node:http';
import { adminApiKey, adminApiPort, adminOrigin } from './admin-fixture';
import { capture } from './capture';

test('admin routes deny unauthenticated access and sign-in fails closed', async ({
  page,
}) => {
  await page.goto('/dashboard');
  await expect(page).toHaveURL(/\/login$/);
  await expect(
    page.getByRole('heading', { name: 'Welcome back' }),
  ).toBeVisible();
  await expect(page.getByRole('status')).toContainText('unavailable');
  await expect(
    page.getByRole('button', { name: 'Sign in to operations' }),
  ).toBeDisabled();
  await page.goto('/unauthorized');
  await expect(
    page.getByRole('heading', { name: 'Administrator access required' }),
  ).toBeVisible();
  for (const width of [320, 430, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/login');
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    await expect(page.getByLabel('Email address')).toBeVisible();
  }
});

test('admin sign-in protects the dashboard and signs out through the server', async ({
  page,
  context,
}) => {
  let active = false;
  let grant = true;
  let signedOut = false;
  const applicationId = 'f2e25a70-90fc-4330-ace6-3ced73ac9827';
  let status = 'IN_REVIEW';
  let reason = '';
  const application = {
    id: applicationId,
    organizationId: 'fixture',
    publicName: 'Fixture Tea Manufacturer',
    version: 1,
    submittedAt: '2026-11-28T10:00:00.000Z',
    categories: ['Manufacturer'],
    ownerId: 'internal-owner-fixture',
    city: 'Guwahati',
    region: 'Assam',
    countryCode: 'IN',
    evidenceStatus: 'PENDING',
    legalName: 'Fixture Tea Manufacturer Ltd',
    description: 'Synthetic submitted description.',
    capabilities: [],
    teaTypes: ['Black tea'],
    processingMethods: [],
    publicationStatus: 'IN_REVIEW',
    reviewAvailable: false,
    channels: [],
    evidence: [],
  };
  const token = 'synthetic-admin-api-session';
  const changeId = '6ac8df93-c82c-4ab4-86b8-bc038b2061f8';
  const change = {
    id: changeId,
    company: 'Fixture Approved Supplier',
    version: '2',
    submittedAt: application.submittedAt,
    status: 'IN_REVIEW',
  };
  let contactReason = '';
  let mediaReason = '';
  const mediaId = '4e7b922e-af0f-49e9-b59e-006ad4448108';
  const mediaPath = `/v1/admin/media-reviews/${mediaId}`;
  const mediaReview = {
    ...change,
    id: mediaId,
    action: 'PUBLISH',
    category: 'BROCHURE',
    approvalAvailable: false,
    approvalBlock: 'Safety scanning is unavailable.',
    current: {
      fileName: 'current.pdf',
      mimeType: 'application/pdf',
      byteSize: 2000,
    },
    proposed: {
      fileName: 'proposed.pdf',
      mimeType: 'application/pdf',
      byteSize: 3000,
    },
  };
  const server = createServer((req, res) => {
    const json = (status: number, body: object) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    if (
      req.headers.origin !== adminOrigin ||
      req.headers['x-admin-api-key'] !== adminApiKey ||
      req.headers.cookie
    )
      return json(403, {});
    if (req.url === '/v1/admin/auth/status') return json(200, { ready: true });
    if (req.url === '/v1/admin/auth/login' && req.method === 'POST') {
      let body = '';
      req.setEncoding('utf8').on('data', (chunk: string) => {
        body += chunk;
      });
      req.on('end', () => {
        const credentials = JSON.parse(body) as {
          email: string;
          password: string;
        };
        if (
          !grant ||
          credentials.email !== 'admin@fixture.example' ||
          credentials.password !== 'Fixture admin password'
        )
          return json(401, {});
        active = true;
        json(200, {
          accessToken: token,
          expiresAt: new Date(Date.now() + 600_000).toISOString(),
        });
      });
      return;
    }
    if (!active || req.headers.authorization !== `Bearer ${token}`)
      return json(401, {});
    if (req.url === '/v1/admin/me')
      return grant
        ? json(200, {
            id: 'fixture',
            fullName: 'Fixture Administrator',
            email: 'admin@fixture.example',
            permissions: ['dashboard:read'],
          })
        : json(403, {});
    if (req.url === '/v1/admin/auth/logout' && req.method === 'POST') {
      active = false;
      signedOut = true;
      res.writeHead(204).end();
      return;
    }
    if (req.url?.startsWith('/v1/admin/media-reviews?'))
      return json(200, {
        items: [mediaReview],
        page: 1,
        pageSize: 20,
        total: 1,
      });
    if (req.url === mediaPath) {
      const item = {
        ...mediaReview,
        status: mediaReason ? 'CHANGES_REQUESTED' : 'IN_REVIEW',
        reason: mediaReason,
      };
      return json(200, { ...item, history: [item] });
    }
    if (req.url === `${mediaPath}/content/proposed`) return json(503, {});
    if (req.url === `${mediaPath}/decision` && req.method === 'POST') {
      let body = '';
      req.setEncoding('utf8').on('data', (chunk: string) => {
        body += chunk;
      });
      req.on('end', () => {
        const decision = JSON.parse(body) as {
          decision: string;
          confirmed: boolean;
          reason: string;
        };
        if (
          decision.decision !== 'CHANGES_REQUESTED' ||
          !decision.confirmed ||
          !decision.reason
        )
          return json(422, { error_code: 'REVIEW_REASON_REQUIRED' });
        mediaReason = decision.reason;
        res.writeHead(204).end();
      });
      return;
    }
    if (
      req.url?.startsWith('/v1/admin/changes/revisions?') ||
      req.url?.startsWith('/v1/admin/changes/contacts?')
    )
      return json(200, {
        items: [
          {
            ...change,
            channel: req.url.includes('/contacts?') ? 'PHONE' : null,
          },
        ],
        page: 1,
        total: 1,
      });
    if (req.url === `/v1/admin/changes/revisions/${changeId}`)
      return json(200, {
        ...change,
        channel: null,
        evidence: [],
        history: [],
        approvalAvailable: false,
        changes: [
          { field: 'City', current: 'Dibrugarh', proposed: 'Guwahati' },
        ],
      });
    if (req.url === `/v1/admin/changes/contacts/${changeId}`)
      return json(200, {
        ...change,
        status: contactReason ? 'REJECTED' : 'IN_REVIEW',
        channel: 'PHONE',
        evidence: [],
        approvalAvailable: true,
        changes: [
          {
            field: 'PHONE',
            current: '•••10',
            proposed: '•••27 · different destination',
          },
        ],
        history: contactReason
          ? [{ ...change, status: 'REJECTED', reason: contactReason }]
          : [],
      });
    if (
      req.url === `/v1/admin/changes/contacts/${changeId}/decision` &&
      req.method === 'POST'
    ) {
      let body = '';
      req.setEncoding('utf8').on('data', (chunk: string) => {
        body += chunk;
      });
      req.on('end', () => {
        const decision = JSON.parse(body) as {
          decision: string;
          confirmed: boolean;
          reason: string;
        };
        if (
          decision.decision !== 'REJECTED' ||
          !decision.confirmed ||
          !decision.reason
        )
          return json(422, { error_code: 'REVIEW_REASON_REQUIRED' });
        contactReason = decision.reason;
        res.writeHead(204).end();
      });
      return;
    }
    if (req.url?.startsWith('/v1/admin/applications?'))
      return json(200, {
        items: [{ ...application, status }],
        page: 1,
        pageSize: 20,
        total: 1,
      });
    if (req.url === `/v1/admin/applications/${applicationId}`)
      return json(200, {
        ...application,
        status,
        history: [{ id: applicationId, status, version: 1, reason }],
      });
    if (
      req.url === `/v1/admin/applications/${applicationId}/decision` &&
      req.method === 'POST'
    ) {
      let body = '';
      req.setEncoding('utf8').on('data', (chunk: string) => {
        body += chunk;
      });
      req.on('end', () => {
        const decision = JSON.parse(body) as {
          decision: string;
          version: number;
          reason: string;
        };
        if (
          decision.decision !== 'CHANGES_REQUESTED' ||
          decision.version !== 1 ||
          !decision.reason
        )
          return json(422, { error_code: 'REVIEW_REASON_REQUIRED' });
        status = decision.decision;
        reason = decision.reason;
        res.writeHead(204).end();
      });
      return;
    }
    return json(404, {});
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(adminApiPort, '127.0.0.1', resolve);
  });
  try {
    await page.goto('/login');
    await page.getByLabel('Email address').fill('admin@fixture.example');
    await page.getByLabel('Password').fill('Wrong fixture password');
    await page.getByRole('button', { name: 'Sign in to operations' }).click();
    await expect(page.locator('main').getByRole('alert')).toContainText(
      'Sign in could not be completed',
    );
    expect(
      (await context.cookies()).find((entry) => entry.name === 'atm_admin'),
    ).toBeUndefined();

    await page.getByLabel('Email address').fill('admin@fixture.example');
    await page.getByLabel('Password').fill('Fixture admin password');
    const signInResponse = page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' &&
        new URL(response.url()).pathname === '/login',
    );
    await page.getByRole('button', { name: 'Sign in to operations' }).click();
    await expect(
      page.getByRole('heading', {
        name: 'Good to see you, Fixture Administrator.',
      }),
    ).toBeVisible();
    const setCookie = (
      await (await signInResponse).headerValues('set-cookie')
    ).find((header) => header.startsWith('atm_admin='));
    expect(setCookie).toMatch(/; SameSite=Strict/i);
    expect(setCookie).not.toMatch(/; Domain=/i);
    const cookie = (await context.cookies()).find(
      (entry) => entry.name === 'atm_admin',
    )!;
    expect(cookie).toMatchObject({
      httpOnly: true,
      domain: '127.0.0.1',
      path: '/',
    });
    expect(cookie.value).not.toContain(token);

    await page
      .getByRole('link', { name: 'Review manufacturer applications' })
      .click();
    await page.getByRole('link', { name: application.publicName }).click();
    await expect(
      page.getByRole('heading', { name: application.publicName }),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Approve publication' }),
    ).toBeDisabled();
    await expect(
      page.getByText('Secure retrieval or safety scanning is unavailable.'),
    ).toBeVisible();
    await page
      .getByLabel('Reason for corrections or rejection')
      .fill('Please update your filing.');
    await page.getByRole('button', { name: 'Request corrections' }).click();
    await expect(page.getByText('Please update your filing.')).toBeVisible();

    await page.goto('/changes/revisions');
    await page.getByRole('link', { name: change.company }).click();
    await expect(page.getByText('Dibrugarh', { exact: true })).toBeVisible();
    await expect(page.getByText('Guwahati', { exact: true })).toBeVisible();
    // S70 visual evidence of the field comparison (fixture data only).
    await page.screenshot({
      path: resolve(
        __dirname,
        `../../../tmp/s70/acceptance/admin-revision-comparison-${test.info().project.name}.png`,
      ),
      fullPage: true,
    });
    await expect(
      page.getByRole('button', { name: 'Approve change' }),
    ).toBeDisabled();
    await page.getByRole('link', { name: 'Back to the queue' }).click();
    await page.getByRole('link', { name: 'Contact proposals' }).click();
    // Wait for the contacts queue; the revisions queue lists the same company.
    await expect(page).toHaveURL(/\/changes\/contacts$/);
    await page.getByRole('link', { name: change.company }).click();
    await expect(page.getByText('•••27 · different destination')).toBeVisible();
    await page
      .getByLabel('Reason for corrections or rejection')
      .fill('Provide a supplier contact.');
    await page.getByLabel('I confirm the selected decision').check();
    await page.getByRole('button', { name: 'Reject change' }).click();
    // S71: destructive decisions ask for confirmation in a modal dialog.
    const dialog = page.getByRole('dialog', { name: 'Reject this change?' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
    await capture(page, 'decision-dialog');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(
      page.getByRole('button', { name: 'Reject change' }),
    ).toBeFocused();
    await page.getByRole('button', { name: 'Reject change' }).click();
    await dialog.getByRole('button', { name: 'Confirm rejection' }).click();
    await expect(page.getByText('Provide a supplier contact.')).toBeVisible();

    await page.goto('/media-reviews');
    await page.getByLabel('Media type').selectOption('BROCHURE');
    await page.getByRole('button', { name: 'Apply filters' }).click();
    await expect(page).toHaveURL(/category=BROCHURE/);
    await page.getByRole('link', { name: mediaReview.company }).click();
    await expect(page.getByText('current.pdf', { exact: true })).toBeVisible();
    await expect(page.getByText('proposed.pdf', { exact: true })).toBeVisible();
    await capture(page, 'media-review-detail');
    await expect(
      page.getByRole('button', { name: 'Approve media' }),
    ).toBeDisabled();
    const proposed = await page.request.get(
      `/media-reviews/${mediaId}/content/proposed`,
    );
    expect(proposed.status()).toBe(503);
    await page
      .getByLabel('Reason for corrections or rejection')
      .fill('Remove embedded content.');
    await page.getByLabel('I confirm the selected decision').check();
    await page.getByRole('button', { name: 'Request corrections' }).click();
    await expect(page.getByText('Remove embedded content.')).toBeVisible();

    grant = false;
    await page.reload();
    await expect(page).toHaveURL(/\/unauthorized$/);
    grant = true;
    await page.goto('/dashboard');
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login$/);
    expect(signedOut).toBe(true);
    expect(
      (await context.cookies()).find((entry) => entry.name === 'atm_admin'),
    ).toBeUndefined();
    await context.addCookies([{ ...cookie, sameSite: 'Strict' }]);
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/login$/);
  } finally {
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections();
    });
  }
});
