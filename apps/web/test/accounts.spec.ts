import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const id = '1b36e319-51fb-422c-bc01-666a16f10621';
const validEmailLinkToken = 'synthetic-email-link-token-fixture';
const routes = [
  ['register', '/register', 'Create your tea-trade account.'],
  ['login', '/login', 'Welcome back.'],
  ['email', '/account/verify-email', 'First, confirm your email.'],
  ['phone', '/account/verify-phone', 'Keep your account yours.'],
  ['recovery', '/account/recovery', 'Let’s get you back in.'],
  ['reset', '/account/reset-password', 'A fresh start, securely.'],
  [
    'professional',
    '/account/professional-profile',
    'A little about your work.',
  ],
  ['account', '/account', 'Your account, at a glance.'],
  ['contact', `/contact/continue/${id}`, 'One thoughtful connection.'],
] as const;

test('manufacturer studio remains private and explains account access', async ({
  page,
  request,
}) => {
  await page.goto('/studio');
  await expect(
    page.getByRole('heading', {
      // S74: Studio pages use plain workspace titles.
      name: 'Your businesses',
      exact: true,
    }),
  ).toBeVisible();
  // S70: guests never see the create form or its entry points.
  await expect(
    page.getByRole('button', { name: 'Create private draft' }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: /^(Create|Add) business$/ }),
  ).toHaveCount(0);
  await expect(page.locator('main').getByRole('alert')).toContainText(
    /sign in/i,
  );
  expect((await request.get('/studio')).headers()['x-robots-tag']).toContain(
    'noindex',
  );
  expect(
    (await request.get('/api/account/studio/organizations')).status(),
  ).toBe(401);
  await page.goto(`/studio/${id}`);
  await expect(
    page.getByRole('heading', { name: 'Business profile', exact: true }),
  ).toBeVisible();
  await expect(page.locator('main').getByRole('alert')).toContainText(
    /sign in/i,
  );
  expect(
    (await request.get(`/studio/${id}`)).headers()['x-robots-tag'],
  ).toContain('noindex');
  expect(
    (await request.get(`/api/account/studio/organizations/${id}`)).status(),
  ).toBe(401);
  await page.goto(`/studio/${id}/teas`);
  await expect(
    // S73: the catalog header is the compact workspace title.
    page.getByRole('heading', { name: 'Tea catalog', exact: true }),
  ).toBeVisible();
  await expect(page.locator('main').getByRole('alert')).toContainText(
    /sign in/i,
  );
  expect(
    (await request.get(`/studio/${id}/teas`)).headers()['x-robots-tag'],
  ).toContain('noindex');
  expect(
    (
      await request.get(`/api/account/studio/organizations/${id}/products`)
    ).status(),
  ).toBe(401);
  await page.goto(`/studio/${id}/contacts`);
  await expect(
    page.getByRole('heading', { name: 'Contact methods', exact: true }),
  ).toBeVisible();
  await expect(page.locator('main').getByRole('alert')).toContainText(
    /sign in/i,
  );
  expect(
    (await request.get(`/studio/${id}/contacts`)).headers()['x-robots-tag'],
  ).toContain('noindex');
  expect(
    (
      await request.get(`/api/account/studio/organizations/${id}/contacts`)
    ).status(),
  ).toBe(401);
  await page.goto(`/studio/${id}/specializations`);
  await expect(
    page.getByRole('heading', { name: 'Specializations', exact: true }),
  ).toBeVisible();
  await expect(page.locator('main').getByRole('alert')).toContainText(
    /sign in/i,
  );
  expect(
    (await request.get(`/studio/${id}/specializations`)).headers()[
      'x-robots-tag'
    ],
  ).toContain('noindex');
  expect(
    (
      await request.get(
        `/api/account/studio/organizations/${id}/classifications`,
      )
    ).status(),
  ).toBe(401);
  await page.goto(`/studio/${id}/revision`);
  await expect(
    page.getByRole('heading', { name: 'Profile changes', exact: true }),
  ).toBeVisible();
  await expect(page.locator('main').getByRole('alert')).toContainText(
    /sign in/i,
  );
  expect(
    (await request.get(`/studio/${id}/revision`)).headers()['x-robots-tag'],
  ).toContain('noindex');
  expect(
    (
      await request.get(`/api/account/studio/organizations/${id}/revision`)
    ).status(),
  ).toBe(401);
  await page.goto(`/studio/${id}/evidence`);
  await expect(
    page.getByRole('heading', {
      name: 'Evidence and verification',
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.locator('main').getByRole('alert')).toContainText(
    /sign in/i,
  );
  expect(
    (await request.get(`/studio/${id}/evidence`)).headers()['x-robots-tag'],
  ).toContain('noindex');
  expect(
    (
      await request.get(`/api/account/studio/organizations/${id}/evidence`)
    ).status(),
  ).toBe(401);
  expect(
    (
      await request.post(`/api/account/studio/organizations/${id}/evidence`, {
        headers: {
          origin: 'http://127.0.0.1:3100',
          'x-csrf-token': 'synthetic-invalid-token',
        },
        multipart: {
          kind: 'BUSINESS_IDENTITY',
          file: {
            name: 'synthetic.pdf',
            mimeType: 'application/pdf',
            buffer: Buffer.from('%PDF-1.4\n%%EOF'),
          },
        },
      })
    ).status(),
  ).toBe(401);
});

test('manufacturer studio synthetic owner fixture shows private revision and pending contact states', async ({
  page,
  request,
}, info) => {
  // UI-only fixture. The real API authorization and isolation are tested separately.
  const taxonomy = await (
    await request.get('http://127.0.0.1:4100/v1/taxonomy')
  ).json();
  const region = taxonomy.regions.find(
    (item: { countryCode: string }) => item.countryCode === 'IN',
  );
  expect(region).toBeTruthy();
  const company = {
    id,
    slug: 'synthetic-owner-fixture',
    publicName: 'Synthetic Approved Tea Business',
    legalName: 'Synthetic Approved Tea Business Private Limited',
    city: 'Guwahati',
    description: 'Clearly fictional browser fixture.',
    capabilities: ['Orthodox processing'],
    regionId: region.id,
    countryCode: 'IN',
    status: 'APPROVED',
    role: 'OWNER',
  };
  let revision: Record<string, unknown> = {};
  let hasRevision = false;
  let savedRevision: Record<string, unknown> = {};
  let savedDestination = '';
  const channel = {
    id: '4a1da90d-85b0-4d83-a3a0-42101d4ba0d5',
    kind: 'WHATSAPP',
    status: 'APPROVED',
    isActive: true,
    configured: true,
    pendingStatus: 'DRAFT',
  };
  await page.route('**/api/account/**', async (route) => {
    const path = new URL(route.request().url()).pathname.replace(
      '/api/account',
      '',
    );
    let data: unknown;
    if (path === '/auth/csrf')
      data = { csrfToken: 'synthetic-browser-fixture' };
    else if (path === `/studio/organizations/${id}`) data = company;
    else if (path === `/studio/organizations/${id}/classifications`)
      data = { roleIds: [], teaTypeIds: [], processingMethodIds: [] };
    else if (path === `/studio/organizations/${id}/revision`) {
      if (route.request().method() === 'GET')
        data = { revision: hasRevision ? revision : null };
      else {
        savedRevision = route.request().postDataJSON() as Record<
          string,
          unknown
        >;
        revision = {
          ...savedRevision,
          id: '1d55ecbf-dcef-4b83-9201-52aab17e824a',
          organizationId: id,
          version: 1,
          status: 'DRAFT',
          submittedAt: null,
          reviewReason: null,
        };
        hasRevision = true;
        data = revision;
      }
    } else if (path === `/studio/organizations/${id}/contacts`)
      data = [channel];
    else if (path === `/studio/organizations/${id}/contacts/WHATSAPP`) {
      savedDestination = route.request().postDataJSON().destination as string;
      data = channel;
    } else throw new Error(`Unexpected Studio fixture route ${path}`);
    await route.fulfill({ json: data });
  });
  await page.goto(`/studio/${id}/revision`);
  await expect(page.getByLabel('Public business name')).toHaveValue(
    company.publicName,
  );
  await page
    .getByLabel('Public business name')
    .fill('Synthetic Proposed Tea Business');
  await page.getByRole('button', { name: 'Save proposed changes' }).click();
  await expect(page.getByRole('status')).toContainText(
    'Your approved profile remains live.',
  );
  expect(savedRevision?.publicName).toBe('Synthetic Proposed Tea Business');
  await page.screenshot({
    path: info.outputPath('studio-synthetic-revision.png'),
    fullPage: true,
  });
  revision = { ...revision, status: 'IN_REVIEW' };
  await page.reload();
  await expect(
    page.getByText(
      'Version 1 is under review. Your approved profile remains live.',
    ),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Save proposed changes' }),
  ).toHaveCount(0);
  await page.goto(`/studio/${id}/contacts`);
  await expect(page.getByText('Available to buyers')).toBeVisible();
  await expect(page.getByText('Replacement draft')).toBeVisible();
  await expect(page.locator('main')).not.toContainText('+12025550112');
  await page
    .getByRole('button', { name: 'Update WhatsApp', exact: true })
    .click();
  await page.getByLabel('Replace WhatsApp destination').fill('+12025550125');
  await page.getByRole('button', { name: 'Replace privately' }).first().click();
  await expect(page.getByRole('status')).toContainText(
    'approved destination remains available',
  );
  expect(savedDestination).toBe('+12025550125');
  await expect(page.locator('main')).not.toContainText(savedDestination);
  await page.screenshot({
    path: info.outputPath('studio-synthetic-contact-proposal.png'),
    fullPage: true,
  });
});

test('manufacturer studio synthetic evidence fixture shows private upload and pending submission', async ({
  page,
}) => {
  let status = 'DRAFT';
  const documents: Record<string, unknown>[] = [];
  let uploaded = 0;
  await page.route('**/api/account/**', async (route) => {
    const path = new URL(route.request().url()).pathname.replace(
      '/api/account',
      '',
    );
    let data: unknown;
    if (path === '/auth/csrf')
      data = { csrfToken: 'synthetic-browser-fixture' };
    else if (path === `/studio/organizations/${id}`)
      data = {
        id,
        slug: 'synthetic-evidence-fixture',
        publicName: 'Synthetic Evidence Business',
        legalName: 'Synthetic Evidence Business Private Limited',
        city: 'Guwahati',
        description: 'Clearly fictional browser fixture for private evidence.',
        capabilities: [],
        regionId: id,
        countryCode: 'IN',
        status,
        role: 'OWNER',
      };
    else if (
      path === `/studio/organizations/${id}/verification` &&
      route.request().method() === 'GET'
    )
      data = { eligible: false, latest: null };
    else if (
      path === `/studio/organizations/${id}/evidence` &&
      route.request().method() === 'GET'
    )
      data = documents;
    else if (
      path === `/studio/organizations/${id}/evidence` &&
      route.request().method() === 'POST'
    ) {
      expect(route.request().headers()['content-type']).toContain(
        'multipart/form-data',
      );
      uploaded += 1;
      data = {
        id: `${uploaded}b36e319-51fb-422c-bc01-666a16f10621`,
        kind: uploaded === 1 ? 'BUSINESS_IDENTITY' : 'REPRESENTATIVE_AUTHORITY',
        originalFileName: uploaded === 1 ? 'identity.pdf' : 'authority.pdf',
        mimeType: 'application/pdf',
        byteSize: 22,
        scanStatus: 'PENDING',
        createdAt: '2026-11-26T00:00:00Z',
      };
      documents.unshift(data as Record<string, unknown>);
    } else if (path === `/studio/organizations/${id}/submit`) {
      status = 'IN_REVIEW';
      data = {
        organizationStatus: status,
        revisionStatus: null,
        contactProposalsInReview: 0,
      };
    } else throw new Error(`Unexpected evidence fixture route ${path}`);
    await route.fulfill({ json: data });
  });
  const pdf = Buffer.from('%PDF-1.4\nSynthetic browser document.\n%%EOF');
  await page.goto(`/studio/${id}/evidence`);
  await page.getByLabel('Choose business identity document').setInputFiles({
    name: 'identity.pdf',
    mimeType: 'application/pdf',
    buffer: pdf,
  });
  await page.getByRole('button', { name: 'Upload privately' }).first().click();
  await expect(page.getByText('identity.pdf')).toBeVisible();
  await page
    .getByLabel('Choose proof you may represent the business')
    .setInputFiles({
      name: 'authority.pdf',
      mimeType: 'application/pdf',
      buffer: pdf,
    });
  await page.getByRole('button', { name: 'Upload privately' }).last().click();
  await expect(page.getByText('authority.pdf')).toBeVisible();
  await expect(page.locator('main')).not.toContainText('storageKey');
  await page.getByRole('button', { name: 'Submit company for review' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'remains private' }),
  ).toBeVisible();
  await expect(page.getByText('IN REVIEW', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Submit company for review' }),
  ).toHaveCount(0);
  expect(uploaded).toBe(2);
});

test('manufacturer media fixture preserves approved image while replacement uploads privately', async ({
  page,
}, info) => {
  const approvedId = '4a1da90d-85b0-4d83-a3a0-42101d4ba0d5';
  const draftId = '5b2eb91e-96c1-4e94-b4b1-53212e5cb1e6';
  const image = await readFile(
    resolve('../../references/Brand_Direction_Modern_Tea_Market.png'),
  );
  const media = [
    {
      id: approvedId,
      category: 'LOGO',
      productId: null,
      replacesAssetId: null,
      status: 'APPROVED',
      originalFileName: 'synthetic-logo.png',
      mimeType: 'image/png',
      byteSize: image.length,
      width: 100,
      height: 100,
      altText: 'Synthetic company logo',
      sortOrder: 0,
      isPrimary: false,
      removalRequested: false,
      createdAt: '2026-11-27T00:00:00Z',
    },
  ];
  let uploadCount = 0;
  await page.route('**/api/account/**', async (route) => {
    const path = new URL(route.request().url()).pathname.replace(
      '/api/account',
      '',
    );
    if (path.endsWith('/content')) {
      await route.fulfill({ body: image, contentType: 'image/png' });
      return;
    }
    let data: unknown;
    if (path === '/auth/csrf') data = { csrfToken: 'synthetic-media-csrf' };
    else if (path === `/studio/organizations/${id}`)
      data = {
        id,
        slug: 'synthetic-media-business',
        publicName: 'Synthetic Media Business',
        legalName: 'Synthetic Media Business Limited',
        city: 'Guwahati',
        description: 'Fictional browser-only media fixture.',
        capabilities: [],
        regionId: id,
        countryCode: 'IN',
        status: 'APPROVED',
        role: 'OWNER',
      };
    else if (path === `/studio/organizations/${id}/products`) data = [];
    else if (
      path === `/studio/organizations/${id}/media` &&
      route.request().method() === 'GET'
    )
      data = media;
    else if (
      path === `/studio/organizations/${id}/media` &&
      route.request().method() === 'POST'
    ) {
      const posted = route.request().postDataBuffer()!.toString('utf8');
      expect(route.request().headers()['content-type']).toContain(
        'multipart/form-data',
      );
      expect(posted).toContain(approvedId);
      expect(posted).toContain('LOGO');
      uploadCount += 1;
      data = {
        ...media[0],
        id: draftId,
        status: 'DRAFT',
        replacesAssetId: approvedId,
        originalFileName: 'replacement.png',
        altText: 'Replacement synthetic logo',
      };
      media.unshift(data as (typeof media)[number]);
    } else if (
      path === `/studio/organizations/${id}/media/${approvedId}` &&
      route.request().method() === 'DELETE'
    ) {
      media.find((item) => item.id === approvedId)!.removalRequested = true;
      data = media.find((item) => item.id === approvedId);
    } else throw new Error(`Unexpected media fixture route ${path}`);
    await route.fulfill({ json: data });
  });
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto(`/studio/${id}/media`);
  await expect(
    page.getByRole('heading', { name: 'Media and brochures', exact: true }),
  ).toBeVisible();
  await expect(page.getByText('Synthetic company logo')).toBeVisible();
  await expect
    .poll(() =>
      page
        .locator('main img')
        .first()
        .evaluate((element) => (element as HTMLImageElement).naturalWidth),
    )
    .toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Replace', exact: true }).click();
  await page
    .getByPlaceholder('Describe what the file shows')
    .fill('Replacement synthetic logo');
  await page
    .getByPlaceholder('e.g. Owned by our business')
    .fill('Owned by synthetic fixture');
  await page.locator('input[name=file]').setInputFiles({
    name: 'replacement.png',
    mimeType: 'image/png',
    buffer: image,
  });
  await page.getByRole('button', { name: 'Upload privately' }).click();
  await expect(page.getByText('draft · replacement')).toBeVisible();
  expect(uploadCount).toBe(1);
  await page.getByRole('button', { name: 'Request removal' }).click();
  await expect(page.getByRole('status')).toContainText(
    'approved file remains live',
  );
  await expect(page.getByText('approved · removal requested')).toBeVisible();
  for (const width of [320, 360, 375, 390, 430, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth,
      ),
      `Studio media at ${width}px`,
    ).toBe(false);
    if (width === 320 || width === 1440)
      await page.screenshot({
        path: info.outputPath(`studio-synthetic-media-${width}.png`),
        fullPage: true,
      });
  }
});

test('real same-origin proxy preserves privacy and rejects unsupported endpoints and foreign writes', async ({
  request,
}) => {
  const status = await request.get('/api/account/auth/status');
  expect(status.ok()).toBe(true);
  expect(await status.json()).toMatchObject({
    authenticationAvailable: false,
    phoneVerificationAvailable: false,
  });
  expect(status.headers()['cache-control']).toBe('no-store');
  const csrf = await request.get('/api/account/auth/csrf');
  expect(csrf.ok()).toBe(true);
  expect(csrf.headers()['set-cookie']).toContain('HttpOnly');
  expect((await request.get('/api/account/auth/admin/users')).status()).toBe(
    404,
  );
  expect(
    (
      await request.post('/api/account/auth/login', {
        headers: { origin: 'https://attacker.example.invalid' },
        data: {
          email: 'synthetic@example.invalid',
          password: 'synthetic-password',
        },
      })
    ).status(),
  ).toBe(403);
  expect((await request.get('/account')).headers()['x-robots-tag']).toContain(
    'noindex',
  );
});

test('unconfigured account forms are truthful, password controls and keyboard focus remain usable', async ({
  page,
}) => {
  await page.goto('/register');
  await expect(
    page.getByText('Account services are not connected yet.', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Create account', exact: true }),
  ).toBeDisabled();
  await page.getByLabel('Full name', { exact: true }).focus();
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Email address', { exact: true })).toBeFocused();
  expect(
    await page
      .getByLabel('Email address', { exact: true })
      .evaluate((el) => getComputedStyle(el).outlineWidth),
  ).toBe('3px');
  await page.getByRole('button', { name: 'Show', exact: true }).click();
  await expect(page.locator('#password')).toHaveAttribute('type', 'text');
  await expect(
    page.getByRole('button', { name: 'Hide', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await page.goto('/account/verify-phone');
  await expect(
    page.getByText('Phone verification is not available yet.', { exact: true }),
  ).toBeVisible();
  // Nothing to fill in while no code can be sent.
  await expect(
    page.getByRole('button', { name: 'Request phone code' }),
  ).toHaveCount(0);
});

const otherTabIntent = '2c47f42a-62fc-433d-8d12-777b27f21732';
async function fixture(page: Page, ready = false, twoTabs = false) {
  let actor = {
    id,
    fullName: 'Synthetic Test Buyer',
    email: 'buyer@example.invalid',
    phone: '12025550110',
    emailVerified: true,
    phoneVerified: ready,
    nextStep: ready ? 'professional-profile' : 'verify-phone',
    professionalProfile: null as null | { purpose: string },
  };
  await page.route('**/api/account/**', async (route) => {
    const path = new URL(route.request().url()).pathname.replace(
      '/api/account',
      '',
    );
    let data: unknown;
    let status = 200;
    if (path === '/auth/status')
      data = {
        authenticationAvailable: true,
        sessionAvailable: true,
        phoneVerificationAvailable: false,
      };
    else if (path === '/auth/csrf')
      data = { csrfToken: 'strict-browser-fixture-csrf' };
    else if (path === '/auth/context')
      data = {
        email: actor.email,
        phone: '+12025550110',
        ...(ready
          ? twoTabs
            ? { intentId: otherTabIntent, intentIds: [id, otherTabIntent] }
            : { intentId: id }
          : {}),
      };
    else if (path === '/auth/register' && route.request().method() === 'POST') {
      expect(route.request().postDataJSON()).toMatchObject({
        fullName: 'Synthetic Test Buyer',
        email: actor.email,
        phone: '+12025550110',
      });
      data = { ok: true };
    } else if (
      path === '/auth/email/confirm-link' &&
      route.request().method() === 'POST'
    ) {
      if (route.request().postDataJSON().token !== validEmailLinkToken) {
        status = 401;
        data = { error_code: 'AUTH_REJECTED' };
      } else data = { ok: true };
    } else if (path === '/auth/email/resend') data = { ok: true };
    else if (path === '/auth/login') data = actor;
    else if (path === '/me') data = actor;
    else if (
      path === '/me/professional-profile' &&
      route.request().method() === 'PUT'
    ) {
      expect(route.request().postDataJSON().purpose).toBe('SOURCING');
      actor = {
        ...actor,
        nextStep: 'ready',
        professionalProfile: { purpose: 'SOURCING' },
      };
      data = actor;
    } else if (
      path === `/contact/intents/${otherTabIntent}` ||
      path === `/contact/intents/${otherTabIntent}/claim`
    )
      data = {
        id: otherTabIntent,
        companyName: 'Synthetic second-tab supplier',
        companySlug: 'fixture-second-supplier',
        productTitle: 'Synthetic Darjeeling tea',
        channel: 'PHONE',
        expiresAt: '2099-11-18T18:00:00Z',
      };
    else if (
      path === `/contact/intents/${id}` ||
      path === `/contact/intents/${id}/claim`
    )
      data = {
        id,
        companyName: 'Synthetic contact test supplier',
        companySlug: 'fixture-supplier',
        productTitle: 'Synthetic Assam tea',
        channel: 'WHATSAPP',
        expiresAt: '2099-11-18T18:00:00Z',
      };
    else if (
      path === `/contact/intents/${id}/resolve` &&
      route.request().method() === 'POST'
    )
      data = {
        eventId: id,
        destination: 'https://wa.me/12025550112?text=Synthetic%20Assam%20tea',
      };
    else throw new Error(`Unexpected fixture route ${path}`);
    await route.fulfill({ status, json: data });
  });
}
test('strict UI fixtures exercise required registration, refused email link, resend countdown and phone boundary', async ({
  page,
}) => {
  await fixture(page);
  await page.goto('/register');
  await expect(
    page.getByRole('button', { name: 'Create account', exact: true }),
  ).toBeEnabled();
  await page
    .getByLabel('Full name', { exact: true })
    .fill('Synthetic Test Buyer');
  await page
    .getByLabel('Email address', { exact: true })
    .fill('buyer@example.invalid');
  await page.locator('#password').fill('synthetic-test-password');
  await page.getByLabel('Phone number', { exact: true }).fill('+12025550110');
  await page
    .getByRole('button', { name: 'Create account', exact: true })
    .click();
  await expect(page).toHaveURL(/account\/verify-email/);
  await expect(
    page.getByRole('heading', { name: 'Check your inbox' }),
  ).toBeVisible();
  // Link mode: no code entry exists for email verification.
  await expect(
    page.getByLabel('Six-digit confirmation code', { exact: true }),
  ).toHaveCount(0);
  await page
    .getByLabel('Email address', { exact: true })
    .fill('buyer@example.invalid');
  await page
    .getByRole('button', { name: 'Request another email link' })
    .click();
  await expect(
    page.getByRole('button', { name: /Request another link in \d+s/ }),
  ).toBeDisabled();

  await page.goto(`/account/verify-email#token=${'r'.repeat(32)}`);
  // The one-time token leaves the address bar before anything is submitted.
  await expect(page).toHaveURL(/\/account\/verify-email$/);
  await page
    .getByRole('button', { name: 'Confirm email', exact: true })
    .click();
  await expect(page.locator('main').getByRole('alert')).toContainText(
    'invalid or has expired',
  );
  await expect(page.locator('main').getByRole('alert')).toBeFocused();
  await expect(
    page.getByRole('link', { name: 'Request a new link' }),
  ).toBeVisible();

  await page.goto(`/account/verify-email#token=${validEmailLinkToken}`);
  await page
    .getByRole('button', { name: 'Confirm email', exact: true })
    .click();
  await expect(page).toHaveURL(/\/login/);
  await page
    .getByLabel('Email address', { exact: true })
    .fill('buyer@example.invalid');
  await page.locator('#password').fill('synthetic-test-password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/account\/verify-phone/);
  await expect(
    page.getByText('Phone verification is not available yet.', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Confirm phone', exact: true }),
  ).toHaveCount(0);
});
test('strict UI fixtures preserve supplier, tea and channel through login and purpose before explicit contact confirmation', async ({
  page,
}) => {
  await fixture(page, true);
  await page.goto('/login');
  await page
    .getByLabel('Email address', { exact: true })
    .fill('buyer@example.invalid');
  await page.locator('#password').fill('synthetic-test-password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/professional-profile/);
  await expect(
    page.getByRole('button', { name: 'Save professional profile' }),
  ).toBeEnabled();
  await page
    .getByLabel('What brings you to the tea trade?', { exact: true })
    .selectOption('SOURCING');
  await page.getByRole('button', { name: 'Save professional profile' }).click();
  await expect(page).toHaveURL(new RegExp(`/contact/continue/${id}`));
  await expect(
    page.getByRole('heading', { name: 'Synthetic contact test supplier' }),
  ).toBeVisible();
  await expect(
    page.getByText('Synthetic Assam tea', { exact: true }),
  ).toBeVisible();
  await expect(page.locator('a[href*="wa.me"]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Confirm WhatsApp contact' }).click();
  await expect(
    page.getByRole('link', { name: 'Open WhatsApp' }),
  ).toHaveAttribute(
    'href',
    'https://wa.me/12025550112?text=Synthetic%20Assam%20tea',
  );
  await expect(
    page.getByRole('link', { name: 'Open WhatsApp' }),
  ).toHaveAttribute('rel', 'noreferrer noopener');
  expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([]);
});
test('a tab that selected an earlier supplier resumes its own selection, not the newest one from another tab', async ({
  page,
}) => {
  await fixture(page, true, true);
  // This tab chose the first supplier; another tab in the same browser later
  // chose a second one, which the server reports as the latest selection.
  await page.addInitScript(
    (intent) => window.sessionStorage.setItem('atm.contact.intent', intent),
    id,
  );
  await page.goto('/login');
  await page
    .getByLabel('Email address', { exact: true })
    .fill('buyer@example.invalid');
  await page.locator('#password').fill('synthetic-test-password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/professional-profile/);
  await expect(
    page.getByRole('button', { name: 'Save professional profile' }),
  ).toBeEnabled();
  await page
    .getByLabel('What brings you to the tea trade?', { exact: true })
    .selectOption('SOURCING');
  await page.getByRole('button', { name: 'Save professional profile' }).click();
  await expect(page).toHaveURL(new RegExp(`/contact/continue/${id}$`));
  await expect(
    page.getByRole('heading', { name: 'Synthetic contact test supplier' }),
  ).toBeVisible();
});

test('a tab with no selection of its own, or one the server no longer lists, falls back to the latest selection', async ({
  page,
}) => {
  await fixture(page, true, true);
  await page.addInitScript(() =>
    window.sessionStorage.setItem(
      'atm.contact.intent',
      '9d000000-0000-4000-8000-000000000000',
    ),
  );
  await page.goto('/login');
  await page
    .getByLabel('Email address', { exact: true })
    .fill('buyer@example.invalid');
  await page.locator('#password').fill('synthetic-test-password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/professional-profile/);
  await expect(
    page.getByRole('button', { name: 'Save professional profile' }),
  ).toBeEnabled();
  await page
    .getByLabel('What brings you to the tea trade?', { exact: true })
    .selectOption('SOURCING');
  await page.getByRole('button', { name: 'Save professional profile' }).click();
  await expect(page).toHaveURL(
    new RegExp(`/contact/continue/${otherTabIntent}$`),
  );
});
for (const width of [320, 360, 375, 390, 430, 768, 1024, 1440]) {
  test(`manufacturer studio guest surfaces fit ${width}px`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width, height: 1000 });
    for (const [name, path] of [
      ['start', '/studio'],
      ['profile', `/studio/${id}`],
      ['catalog', `/studio/${id}/teas`],
      ['contacts', `/studio/${id}/contacts`],
      ['specializations', `/studio/${id}/specializations`],
      ['revision', `/studio/${id}/revision`],
      ['evidence', `/studio/${id}/evidence`],
    ] as const) {
      await page.goto(path);
      // The start page invites a guest to sign in; it is not an error.
      await expect(
        name === 'start'
          ? page.getByText('Sign in to use Manufacturer Studio')
          : page.locator('main').getByRole('alert'),
      ).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth >
            document.documentElement.clientWidth,
        ),
        `${name} at ${width}px`,
      ).toBe(false);
      expect(
        await page
          .locator('h1')
          .evaluate((el) => getComputedStyle(el).fontFamily),
      ).toContain('Bricolage Grotesque Variable');
      expect(
        await page
          .locator('body')
          .evaluate((el) => getComputedStyle(el).fontFamily),
      ).toContain('DM Sans Variable');
      await page.screenshot({
        path: info.outputPath(`studio-${name}-${width}.png`),
        fullPage: true,
      });
    }
  });
  test(`account surfaces fit ${width}px with actual unavailable-service states`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width, height: 1000 });
    for (const [name, path, title] of routes) {
      await page.goto(path);
      await expect(
        page.getByRole('heading', { name: title, exact: true }),
      ).toBeVisible();
      if (name === 'contact')
        await expect(page.locator('main').getByRole('alert')).toBeVisible();
      else
        await expect(
          page.getByText('Account services are not connected yet.', {
            exact: true,
          }),
        ).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth >
            document.documentElement.clientWidth,
        ),
        `${name} at ${width}px`,
      ).toBe(false);
      expect(
        await page
          .locator('h1')
          .evaluate((el) => getComputedStyle(el).fontFamily),
      ).toContain('Bricolage Grotesque Variable');
      expect(
        await page
          .locator('main input, main p')
          .first()
          .evaluate((el) => getComputedStyle(el).fontFamily),
      ).toContain('Instrument Sans Variable');
      await page.screenshot({
        path: info.outputPath(`${name}-${width}.png`),
        fullPage: true,
      });
    }
  });
}
