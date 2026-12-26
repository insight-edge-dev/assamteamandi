import { expect, test, type Page, type Route } from '@playwright/test';

/*
 * S82 buyer account sections. UI-only fixtures through the account relay:
 * the real authorization, isolation, password, phone, session and deletion
 * rules are covered by apps/api/test/account.integration-spec.ts and the
 * acceptance journey. Every value here is synthetic.
 */

const userId = '7c1a2b14-5d6e-4f70-8a91-b2c3d4e5f601';
const noticeA = '0f1e2d3c-4b5a-4697-8877-665544332211';
const noticeB = '1f1e2d3c-4b5a-4697-8877-665544332212';
const me = {
  id: userId,
  fullName: 'Synthetic Account Buyer',
  email: 'buyer.s82@example.invalid',
  phone: '+919800000001',
  emailVerified: true,
  phoneVerified: true,
  nextStep: 'ready',
  professionalProfile: { purpose: 'SOURCING' },
};
const page1 = { page: 1, limit: 20, pages: 1 };
const when = '2026-12-10T09:30:00.000Z';

type Handler = (
  path: string,
  method: string,
  body: unknown,
) => { status?: number; json: unknown } | undefined;

/** Mocks the relay; unknown routes fail the test instead of passing silently. */
async function relay(page: Page, handler: Handler, calls: string[] = []) {
  await page.route('**/api/account/**', async (route: Route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace('/api/account', '') + url.search;
    const method = request.method();
    calls.push(`${method} ${path}`);
    if (path === '/auth/csrf')
      return route.fulfill({ json: { csrfToken: 'synthetic-s82-csrf' } });
    if (path === '/me' && method === 'GET') return route.fulfill({ json: me });
    if (path === '/me/notifications/unread-count')
      return route.fulfill({ json: { unread: 2 } });
    const body = method === 'GET' ? undefined : request.postDataJSON();
    const result = handler(path, method, body);
    if (!result)
      throw new Error(`Unexpected S82 fixture route ${method} ${path}`);
    await route.fulfill({ status: result.status ?? 200, json: result.json });
  });
}

test('S82 overview summarises only stored account data', async ({ page }) => {
  await relay(page, (path) => {
    if (path === '/auth/status')
      return {
        json: {
          authenticationAvailable: true,
          sessionAvailable: true,
          phoneVerificationAvailable: true,
        },
      };
    if (path === '/auth/context') return { json: {} };
    if (path === '/me/overview')
      return {
        json: {
          savedSuppliers: { total: 3 },
          savedTeas: { total: 0 },
          contactActivity: {
            total: 1,
            items: [
              {
                id: noticeA,
                createdAt: when,
                channel: 'WHATSAPP',
                supplier: { slug: 'fixture-supplier', name: 'Fixture Leaf Co' },
              },
            ],
          },
          notifications: {
            unread: 2,
            items: [
              {
                id: noticeA,
                title: 'Password changed',
                createdAt: when,
                readAt: null,
              },
            ],
          },
        },
      };
  });
  await page.goto('/account');
  const nav = page.getByRole('navigation', { name: 'Account sections' });
  for (const name of [
    'Saved suppliers',
    'Saved teas',
    'Contact activity',
    'Security',
    'Preferences',
    'Privacy and deletion',
  ])
    await expect(nav.getByRole('link', { name, exact: true })).toBeVisible();
  await expect(
    page.getByRole('list', { name: 'Latest contact clicks' }),
  ).toContainText('Fixture Leaf Co');
  await expect(
    page.getByRole('list', { name: 'Latest notifications' }),
  ).toContainText('Password changed');
});

test('S82 saved suppliers and teas list, remove and show empty states', async ({
  page,
}) => {
  let suppliers = [
    {
      slug: 'fixture-supplier',
      name: 'Fixture Leaf Co',
      demo: true,
      location: 'Jorhat, Assam',
      verified: true,
      savedAt: when,
    },
  ];
  const calls: string[] = [];
  await relay(
    page,
    (path, method) => {
      if (path === '/me/saved/suppliers?page=1')
        return {
          json: {
            ...page1,
            total: suppliers.length,
            items: suppliers,
            unavailable: 1,
          },
        };
      if (
        path === '/me/saved/suppliers/fixture-supplier' &&
        method === 'DELETE'
      ) {
        suppliers = [];
        return { json: { saved: false } };
      }
      if (path === '/me/saved/teas?page=1')
        return { json: { ...page1, total: 0, items: [], unavailable: 0 } };
    },
    calls,
  );
  await page.goto('/account/saved-suppliers');
  const list = page.getByRole('list', { name: 'Saved suppliers' });
  await expect(list).toContainText('Fixture Leaf Co');
  await expect(list).toContainText('Verified business');
  await expect(list).toContainText('Demo record');
  await expect(
    page.getByText('1 saved supplier is not currently published'),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Remove Fixture Leaf Co', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'No saved suppliers yet' }),
  ).toBeVisible();
  expect(calls).toContain('DELETE /me/saved/suppliers/fixture-supplier');
  await page.goto('/account/saved-teas');
  await expect(
    page.getByRole('heading', { name: 'No saved teas yet' }),
  ).toBeVisible();
  await expect(page.locator('main')).not.toContainText(
    /cart|checkout|order now/i,
  );
});

test('S82 contact activity is described as clicks and hides delisted records', async ({
  page,
}) => {
  await relay(page, (path) => {
    if (path === '/me/contact-activity?page=1')
      return {
        json: {
          ...page1,
          total: 2,
          purpose: 'SOURCING',
          items: [
            {
              id: noticeA,
              createdAt: when,
              channel: 'WHATSAPP',
              fromRate: true,
              supplier: { slug: 'fixture-supplier', name: 'Fixture Leaf Co' },
              tea: { slug: 'fixture-tea', title: 'Fixture CTC BOP' },
              teaUnavailable: false,
            },
            {
              id: noticeB,
              createdAt: when,
              channel: 'PHONE',
              fromRate: false,
              supplier: null,
              tea: null,
              teaUnavailable: true,
            },
          ],
        },
      };
  });
  await page.goto('/account/activity');
  await expect(
    page.getByText('Each row is a contact option you opened (a click)'),
  ).toBeVisible();
  const list = page.getByRole('list', { name: 'Contact activity' });
  await expect(
    list.getByRole('link', { name: 'Fixture CTC BOP' }),
  ).toHaveAttribute('href', '/companies/fixture-supplier/teas/fixture-tea');
  await expect(list).toContainText('From a wholesale quote');
  await expect(list).toContainText('Supplier no longer listed');
  await expect(
    page.getByText('Stated purpose on your profile: Sourcing tea'),
  ).toBeVisible();
  // No private destination is ever rendered.
  await expect(page.locator('main')).not.toContainText(/wa\.me|tel:|mailto:/);
});

test('S82 notifications mark read, mark all read and refuse unsafe links', async ({
  page,
}) => {
  const calls: string[] = [];
  await relay(
    page,
    (path, method) => {
      if (path === '/me/notifications?page=1')
        return {
          json: {
            ...page1,
            total: 2,
            unread: 2,
            items: [
              {
                id: noticeA,
                type: 'PASSWORD_CHANGED',
                category: 'SECURITY',
                title: 'Password changed',
                message: 'Your password was changed.',
                destination: '/account/security',
                createdAt: when,
                readAt: null,
              },
              {
                id: noticeB,
                type: 'SUBMISSION_RECEIVED',
                category: 'ACCOUNT',
                title: 'Submission received',
                message: 'Your submission is waiting for review.',
                destination: '/\\evil.example',
                createdAt: when,
                readAt: null,
              },
            ],
          },
        };
      if (path === `/me/notifications/${noticeA}/read` && method === 'POST')
        return { json: { unread: 1 } };
      if (path === '/me/notifications/read-all' && method === 'POST')
        return { json: { unread: 0 } };
    },
    calls,
  );
  await page.goto('/account/notifications');
  await expect(page.getByText('2 unread notifications')).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Open Password changed' }),
  ).toHaveAttribute('href', '/account/security');
  await expect(
    page.getByRole('link', { name: 'Open Submission received' }),
  ).toHaveCount(0);
  await page
    .getByRole('button', { name: 'Mark read Password changed' })
    .click();
  await expect(
    page.getByText('1 unread notification', { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Mark all as read' }).click();
  await expect(page.getByText('All caught up')).toBeVisible();
  expect(calls).toContain('POST /me/notifications/read-all');
});

test('S82 list sections show a retryable error state', async ({ page }) => {
  let fail = true;
  await relay(page, (path) => {
    if (path === '/me/notifications?page=1') {
      if (fail) {
        fail = false;
        return { status: 503, json: { error_code: 'SERVICE_UNAVAILABLE' } };
      }
      return { json: { ...page1, total: 0, unread: 0, items: [] } };
    }
  });
  await page.goto('/account/notifications');
  const alert = page.getByRole('alert');
  await expect(alert).toBeVisible();
  await alert.getByRole('button').click();
  await expect(
    page.getByRole('heading', { name: 'No notifications' }),
  ).toBeVisible();
});

test('S82 profile and security show identity, change forms and sessions', async ({
  page,
}) => {
  const bodies: Record<string, unknown> = {};
  await relay(page, (path, method, body) => {
    if (path === '/me/security')
      return {
        json: {
          emailVerified: true,
          phoneVerified: true,
          emailChange: 'available',
          pendingEmailChange: null,
          sessions: [
            {
              id: 'session-current',
              kind: 'browser',
              current: true,
              createdAt: when,
              lastActiveAt: when,
              expiresAt: '2026-12-30T09:30:00.000Z',
            },
            {
              id: 'session-other',
              kind: 'app',
              current: false,
              createdAt: when,
              lastActiveAt: null,
              expiresAt: '2026-12-30T09:30:00.000Z',
            },
          ],
          events: [{ type: 'PASSWORD_CHANGED', createdAt: when }],
        },
      };
    if (method === 'POST' && path.startsWith('/me/security/')) {
      bodies[path] = body;
      if (path === '/me/security/password')
        return {
          status: 401,
          json: { error_code: 'AUTH_REJECTED' },
        };
      return { json: { message: 'Done for the fixture.' } };
    }
  });
  await page.goto('/account/profile');
  await expect(
    page.getByRole('heading', { name: 'Email and phone' }),
  ).toBeVisible();
  await expect(page.locator('main')).toContainText(me.email);
  await expect(
    page.getByText('A new email takes over only after you confirm it'),
  ).toBeVisible();

  await page.goto('/account/security');
  const sessions = page.getByRole('list', { name: 'Active sessions' });
  await expect(sessions).toContainText('This session');
  await expect(sessions).toContainText('Mobile app');
  await expect(page.getByText('Password changed').first()).toBeVisible();

  // Mismatched confirmation never reaches the API.
  await page.locator('#currentPassword').fill('synthetic-old-pass');
  await page
    .getByLabel('New password', { exact: true })
    .fill('synthetic-new-pass-1');
  await page.getByLabel('Confirm new password').fill('synthetic-new-pass-2');
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByText('do not match')).toBeVisible();
  expect(bodies['/me/security/password']).toBeUndefined();
  await page.getByLabel('Confirm new password').fill('synthetic-new-pass-1');
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(
    page.getByText('Your current password was not recognised.'),
  ).toBeVisible();
  expect(bodies['/me/security/password']).toMatchObject({
    signOutOtherSessions: true,
  });

  await page.getByLabel('New Indian mobile number').fill('+91 98000 00002');
  await page.locator('#phoneCurrentPassword').fill('synthetic-old-pass');
  await page.getByRole('button', { name: 'Send code to new number' }).click();
  // Each step starts empty; values must not carry between the two forms.
  await expect(page.getByLabel('Six-digit code')).toHaveValue('');
  await expect(page.getByText(`Current number: ${me.phone}`)).toBeVisible();
  await page.getByLabel('Six-digit code').fill('123456');
  await page.getByRole('button', { name: 'Confirm new number' }).click();
  await expect(page.getByLabel('New Indian mobile number')).toHaveValue('');
  await expect(page.getByText('Done for the fixture.')).toBeVisible();
  expect(bodies['/me/security/phone/verify']).toMatchObject({
    phone: '+91 98000 00002',
    code: '123456',
  });

  await page
    .getByRole('button', { name: /^Sign out mobile app session/ })
    .click();
  await expect
    .poll(() => Object.keys(bodies))
    .toContain('/me/security/sessions/session-other/revoke');
  await expect(
    page.getByRole('button', { name: /^Sign out web browser session/ }),
  ).toHaveCount(0);
});

test('S82 email change asks for the password, shows the pending address and can cancel it', async ({
  page,
}) => {
  const bodies: Record<string, unknown> = {};
  let pending: { email: string; expiresAt: string } | null = null;
  const longAddress =
    'a.very.long.synthetic.mailbox.name.for.wrapping@subdomain.example.invalid';
  await relay(page, (path, method, body) => {
    if (path === '/me/security')
      return {
        json: {
          emailVerified: true,
          phoneVerified: true,
          emailChange: 'available',
          pendingEmailChange: pending,
          sessions: [],
          events: [],
        },
      };
    if (path === '/me/security/email/request' && method === 'POST') {
      bodies[path] = body;
      pending = { email: longAddress, expiresAt: '2026-12-10T10:00:00.000Z' };
      return { json: { message: 'Link on its way for the fixture.' } };
    }
    if (path === '/me/security/email/cancel' && method === 'POST') {
      pending = null;
      return { json: { message: 'The pending email change was cancelled.' } };
    }
  });
  await page.goto('/account/security');
  await expect(page.getByText(`Current email: ${me.email}`)).toBeVisible();
  await page.getByLabel('New email address').fill(longAddress);
  await page.locator('#emailCurrentPassword').fill('synthetic-old-pass');
  await page.getByRole('button', { name: 'Send confirmation link' }).click();
  await expect(
    page.getByText('Link on its way for the fixture.'),
  ).toBeVisible();
  expect(bodies['/me/security/email/request']).toEqual({
    currentPassword: 'synthetic-old-pass',
    newEmail: longAddress,
  });
  // The form clears, and the pending address is shown without overflowing.
  await expect(page.getByLabel('New email address')).toHaveValue('');
  await expect(page.getByText('Waiting for confirmation from')).toContainText(
    longAddress,
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.getByRole('button', { name: 'Cancel email change' }).click();
  await expect(
    page.getByText('The pending email change was cancelled.'),
  ).toBeVisible();
  await expect(page.getByText('Waiting for confirmation from')).toHaveCount(0);
});

test('S82 email change link is consumed from the fragment and confirmed only on request', async ({
  page,
}) => {
  const token = 'Synthetic_Change_Token_0123456789abcdefghij';
  const bodies: unknown[] = [];
  let reply: { status: number; json: unknown } = {
    status: 200,
    json: {
      message: 'Email address changed. Use it the next time you sign in.',
    },
  };
  await relay(page, (path, method, body) => {
    if (path === '/auth/email-change/confirm-link' && method === 'POST') {
      bodies.push(body);
      return reply;
    }
  });
  await page.goto(`/account/change-email#token=${token}`);
  const confirm = page.getByRole('button', { name: 'Confirm new email' });
  await expect(confirm).toBeVisible();
  // The token leaves the address bar before anything is sent.
  await expect.poll(() => page.evaluate(() => location.hash)).toBe('');
  expect(bodies).toEqual([]);
  await confirm.click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Sign-in email changed' }),
  ).toBeVisible();
  expect(bodies).toEqual([{ token }]);

  reply = { status: 400, json: { error_code: 'EMAIL_CHANGE_LINK_INVALID' } };
  await page.goto(`/account/change-email#token=${token}`);
  await page.getByRole('button', { name: 'Confirm new email' }).click();
  await expect(
    page.getByRole('alert').filter({ hasText: 'This link cannot be used' }),
  ).toContainText('invalid, expired or already used');
  await expect(
    page.getByRole('button', { name: 'Confirm new email' }),
  ).toHaveCount(0);

  await page.goto('/account/change-email');
  await expect(page.getByText('Open the link from your email')).toBeVisible();
});

test('S82 preferences keep essential notices on and save optional consent', async ({
  page,
}) => {
  let saved: unknown;
  await relay(page, (path, method, body) => {
    if (path === '/me/notification-preferences' && method === 'GET')
      return {
        json: {
          security: true,
          account: true,
          productUpdates: false,
          educationalUpdates: false,
        },
      };
    if (path === '/me/notification-preferences' && method === 'PUT') {
      saved = body;
      return {
        json: { security: true, account: true, ...(body as object) },
      };
    }
  });
  await page.goto('/account/preferences');
  await expect(page.getByLabel(/Security notices/)).toBeDisabled();
  await expect(page.getByLabel(/Security notices/)).toBeChecked();
  await expect(page.getByLabel(/Product updates/)).not.toBeChecked();
  await page.getByLabel(/Knowledge Hub updates/).check();
  await page.getByRole('button', { name: 'Save preferences' }).click();
  await expect(
    page.getByText('Your preferences have been saved.'),
  ).toBeVisible();
  expect(saved).toEqual({ productUpdates: false, educationalUpdates: true });
});

test('S82 deletion requires typed confirmation and explains it is a request', async ({
  page,
}) => {
  let requested: unknown;
  await relay(page, (path, method, body) => {
    if (path === '/me/deletion' && method === 'GET')
      return {
        json: {
          eligible: true,
          blockers: [],
          confirmation: 'DELETE MY ACCOUNT',
        },
      };
    if (path === '/me/deletion' && method === 'POST') {
      requested = body;
      return { json: { status: 'PENDING' } };
    }
  });
  await page.goto('/account/privacy');
  await expect(
    page.getByText('it is not an instant, permanent erasure'),
  ).toBeVisible();
  await page
    .getByLabel('Type DELETE MY ACCOUNT to confirm')
    .fill('DELETE MY ACCOUNT');
  await page.locator('#deleteCurrentPassword').fill('synthetic-old-pass');
  await page.getByRole('button', { name: 'Request deletion' }).click();
  await expect(page).toHaveURL(/\/account\/deletion-requested$/);
  expect(requested).toEqual({
    currentPassword: 'synthetic-old-pass',
    confirmation: 'DELETE MY ACCOUNT',
  });
});

test('S82 deletion is blocked for business owners', async ({ page }) => {
  await relay(page, (path) => {
    if (path === '/me/deletion')
      return {
        json: {
          eligible: false,
          blockers: ['ORGANIZATION_MEMBERSHIP'],
          confirmation: 'DELETE MY ACCOUNT',
        },
      };
  });
  await page.goto('/account/privacy');
  await expect(
    page.getByText('belongs to a business in Manufacturer Studio'),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Request deletion' }),
  ).toHaveCount(0);
});

test('S82 guest save on a supplier profile remembers the item and asks to sign in', async ({
  page,
}) => {
  // Real API: a guest's saved-state read is refused, so the guest path shows.
  await page.goto('/companies/borpathar-leaf-works');
  const save = page.getByRole('button', {
    name: 'Sign in to save Borpathar Leaf Works',
  });
  await expect(save).toBeVisible();
  await save.click();
  await expect(page).toHaveURL(/\/login$/);
  const pending = await page.evaluate(() =>
    window.sessionStorage.getItem('atm.pending.save'),
  );
  expect(JSON.parse(pending ?? 'null')).toEqual({
    company: 'borpathar-leaf-works',
    path: '/companies/borpathar-leaf-works',
  });
});

test('S82 account relay refuses unlisted private paths and query strings', async ({
  request,
}) => {
  for (const path of [
    '/api/account/me/saved/suppliers/../../admin',
    '/api/account/me/notifications/not-a-uuid/read',
    '/api/account/me/security/sessions',
  ]) {
    const response = await request.post(path, { data: {} });
    expect([400, 403, 404, 405]).toContain(response.status());
  }
  const overview = await request.get('/api/account/me/overview?next=//evil');
  expect([400, 401, 403, 404]).toContain(overview.status());
});

test('S82 studio owner can switch an approved contact channel off and on', async ({
  page,
}) => {
  const orgId = '5b36e319-51fb-422c-bc01-666a16f10622';
  let isActive = true;
  const switches: unknown[] = [];
  await page.route('**/api/account/**', async (route) => {
    const path = new URL(route.request().url()).pathname.replace(
      '/api/account',
      '',
    );
    const channel = () => ({
      id: '4a1da90d-85b0-4d83-a3a0-42101d4ba0d6',
      kind: 'WHATSAPP',
      status: 'APPROVED',
      isActive,
      configured: true,
      pendingStatus: null,
    });
    let data: unknown;
    if (path === '/auth/csrf') data = { csrfToken: 'synthetic-s82-csrf' };
    else if (path === `/studio/organizations/${orgId}`)
      data = {
        id: orgId,
        slug: 'synthetic-switch-fixture',
        publicName: 'Synthetic Switch Tea Business',
        legalName: 'Synthetic Switch Tea Business Private Limited',
        city: 'Guwahati',
        description: 'Clearly fictional browser fixture.',
        capabilities: [],
        regionId: orgId,
        countryCode: 'IN',
        status: 'APPROVED',
        role: 'OWNER',
      };
    else if (path === `/studio/organizations/${orgId}/contacts`)
      data = [channel()];
    else if (
      path === `/studio/organizations/${orgId}/contacts/WHATSAPP/availability`
    ) {
      const body = route.request().postDataJSON() as { enabled: boolean };
      switches.push(body);
      isActive = body.enabled;
      data = channel();
    } else throw new Error(`Unexpected Studio fixture route ${path}`);
    await route.fulfill({ json: data });
  });
  await page.goto(`/studio/${orgId}/contacts`);
  const off = page.getByRole('switch', {
    name: 'Switch off WhatsApp for buyers',
  });
  await expect(off).toHaveAttribute('aria-checked', 'true');
  await off.click();
  await expect(
    page.getByText('Switched off · hidden from buyers'),
  ).toBeVisible();
  await expect(page.getByRole('status')).toContainText(
    'earlier contact clicks are kept',
  );
  await page.getByRole('switch', { name: 'Switch WhatsApp back on' }).click();
  await expect(
    page.getByText('Available to buyers', { exact: true }),
  ).toBeVisible();
  expect(switches).toEqual([{ enabled: false }, { enabled: true }]);
});
