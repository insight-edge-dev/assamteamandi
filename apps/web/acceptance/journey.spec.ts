import { expect, test, type Browser, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { createDatabaseClient } from '../../api/src/database/client';

const web = process.env.WEB_BASE_URL!;
const admin = process.env.ADMIN_BASE_URL!;
const fixtures = process.env.ACCEPTANCE_FIXTURES!;
const dbUrl = process.env.DATABASE_URL!;
const relay = '/api/account';
const api = (path: string) => new URL(`${relay}${path}`, web).href;
const syntheticPassword = randomBytes(24).toString('hex');
const operator = 'local-acceptance-operator';
const grantReason =
  'Authorize a synthetic independent reviewer for local acceptance.';

async function write(page: Page, path: string, data: object, csrf = true) {
  const headers: Record<string, string> = { origin: web };
  if (csrf) {
    const response = await page.request.get(api('/auth/csrf'));
    expect(response.ok()).toBeTruthy();
    headers['x-csrf-token'] = (await response.json()).csrfToken;
  }
  return page.request.post(api(path), { data, headers });
}

function identity(role: string, engine: string, phone: string) {
  return {
    email: `s60-${role}-${engine}@fixture.example`,
    name: `Synthetic ${role}`,
    phone,
  };
}
type Identity = ReturnType<typeof identity>;

async function signIn(page: Page, actor: Identity) {
  await page.goto(`${web}/login`);
  await page.getByLabel('Email address').fill(actor.email);
  await page.getByLabel('Password', { exact: true }).fill(syntheticPassword);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

async function registerAndConfirmEmail(
  page: Page,
  actor: Identity,
  db: ReturnType<typeof createDatabaseClient>,
) {
  await page.goto(`${web}/register`);
  await page.getByLabel('Full name').fill(actor.name);
  await page.getByLabel('Email address').fill(actor.email);
  await page.getByLabel('Phone number').fill(actor.phone);
  await page.getByLabel(/^Password/).fill(syntheticPassword);
  await page
    .getByRole('button', { name: 'Create account', exact: true })
    .click();
  await expect(page).toHaveURL(`${web}/account/verify-email`);
  await expect(
    page.getByText('Open the link in your confirmation email to continue.'),
  ).toBeVisible();
  const original = await db.selfHostedUser.findUniqueOrThrow({
    where: { email: actor.email },
    select: { id: true, emailVerified: true },
  });
  expect(original.emailVerified).toBe(false);
  const mail = await readFile(join(fixtures, `${actor.email}.email`), 'utf8');
  const href = mail.match(/http:\/\/[^\s]+/)?.[0];
  if (!href || new URL(href).origin !== web)
    throw new Error('Expected marketplace verification email.');
  await page.evaluate((url) => location.assign(url), href);
  await expect.poll(() => page.evaluate(() => location.hash.length)).toBe(0);
  await page
    .getByRole('button', { name: 'Confirm email', exact: true })
    .click();
  await expect(page).toHaveURL(`${web}/login`);
  const verified = await db.selfHostedUser.findUniqueOrThrow({
    where: { id: original.id },
    select: { email: true, emailVerified: true },
  });
  expect(verified).toEqual({ email: actor.email, emailVerified: true });
  expect((await page.request.get(api('/me'))).status()).toBe(401);
  await signIn(page, actor);
  await expect(page).toHaveURL(`${web}/account/verify-phone`);
}

async function confirmPhone(page: Page, actor: Identity) {
  await page.getByRole('button', { name: 'Request phone code' }).click();
  const codeFile = join(fixtures, `${actor.phone}.sms`);
  await expect
    .poll(async () => Boolean(await readFile(codeFile).catch(() => null)))
    .toBe(true);
  await page
    .getByLabel('Six-digit confirmation code')
    .fill(await readFile(codeFile, 'utf8'));
  await page
    .getByRole('button', { name: 'Confirm phone', exact: true })
    .click();
  await expect(page).toHaveURL(`${web}/account/professional-profile`);
  const me = await page.request.get(api('/me'));
  expect(me.ok()).toBeTruthy();
  const account = (await me.json()) as {
    id: string;
    emailVerified: boolean;
    phoneVerified: boolean;
    professionalProfile: object | null;
  };
  expect(account).toMatchObject({
    emailVerified: true,
    phoneVerified: true,
    professionalProfile: null,
  });
  return account.id;
}

/** S70 visual evidence from the disposable database (read-only capture). */
async function captureAdmin(page: Page, name: string) {
  const shots = resolve(__dirname, '../../../tmp/s70/acceptance');
  await mkdir(shots, { recursive: true });
  const engine = test.info().project.name === 'chromium' ? 'desktop' : 'mobile';
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: join(shots, name + '-' + engine + '.png'),
    fullPage: true,
  });
}

async function newActor(browser: Browser) {
  const context = await browser.newContext({ ...test.info().project.use });
  return context.newPage();
}

async function prepareApplication(owner: Page, company: string) {
  await owner.goto(`${web}/studio`);
  // S70: a first-time manufacturer opens the create form explicitly.
  await owner.getByRole('button', { name: 'Create business' }).click();
  await owner.getByLabel('Public business name').fill(company);
  await owner.getByLabel('Registered legal name').fill(`${company} Pvt Ltd`);
  await owner.getByLabel('City', { exact: true }).fill('Guwahati');
  await owner
    .locator('select[name="regionId"]')
    .selectOption({ label: 'Assam' });
  await owner.getByRole('button', { name: 'Create private draft' }).click();
  await owner.getByRole('link', { name: company, exact: true }).click();
  // Studio opens on the business overview (S70); the profile editor is its base route.
  await expect(owner).toHaveURL(/\/studio\/[0-9a-f-]{36}\/overview$/);
  const studio = new URL(owner.url()).pathname.replace(/\/overview$/, '');
  await owner.goto(`${web}${studio}`);
  await owner
    .getByLabel('Company description')
    .fill('Synthetic tea manufacturer for local workflow verification only.');
  await owner.getByRole('button', { name: 'Save private draft' }).click();
  await expect(owner.getByText('Draft saved.', { exact: true })).toBeVisible();
  await owner.goto(`${web}${studio}/specializations`);
  await owner.getByLabel('Manufacturer', { exact: true }).check();
  await owner.getByLabel('Black tea', { exact: true }).check();
  await owner.getByRole('button', { name: 'Save specializations' }).click();
  await expect(owner.getByRole('status')).toContainText(/saved/i);
  await owner.goto(`${web}${studio}/contacts`);
  // S70: each channel opens its private form on demand.
  await owner.getByRole('button', { name: 'Add Phone', exact: true }).click();
  const draftPhone = owner.getByLabel('Phone destination', { exact: true });
  await draftPhone.fill('+12025550199');
  await owner
    .locator('form')
    .filter({ has: draftPhone })
    .getByRole('button', { name: 'Save privately', exact: true })
    .click();
  await expect(owner.getByRole('status')).toContainText(
    'Phone saved as a private draft',
  );
  await owner.goto(`${web}${studio}/evidence`);
  for (const [label, name] of [
    [/Choose business identity document/i, 'identity.pdf'],
    [/Choose proof you may represent the business/i, 'authority.pdf'],
  ] as const) {
    const form = owner.locator('form').filter({ has: owner.getByLabel(label) });
    await form.getByLabel(label).setInputFiles(join(fixtures, name));
    await form.getByRole('button', { name: 'Upload privately' }).click();
    const document = owner.getByRole('listitem').filter({
      has: owner.getByText(name, { exact: true }),
    });
    await expect(document.getByText(/accepted safety review/i)).toBeVisible();
  }
  await owner
    .getByRole('button', { name: 'Submit company for review' })
    .click();
  await expect(
    owner.getByText(/submitted for review and remains private/i),
  ).toBeVisible();
  return studio;
}

async function signInAdmin(page: Page, actor: Identity) {
  await page.goto(`${admin}/login`);
  await page.getByLabel('Email address').fill(actor.email);
  await page.getByLabel('Password', { exact: true }).fill(syntheticPassword);
  await page.getByRole('button', { name: 'Sign in to operations' }).click();
}

async function approveApplication(
  reviewer: Page,
  guest: Page,
  company: string,
) {
  await reviewer.goto(`${admin}/applications`);
  await reviewer.getByRole('link', { name: company, exact: true }).click();
  await expect(
    reviewer.getByRole('heading', { name: company, exact: true }),
  ).toBeVisible();
  const documents = await reviewer
    .getByRole('link', { name: 'Download private document' })
    .all();
  expect(documents).toHaveLength(2);
  for (const document of documents) {
    const href = new URL((await document.getAttribute('href'))!, admin).href;
    const download = await reviewer.request.get(href);
    expect(download.status()).toBe(200);
    expect(download.headers()['cache-control']).toContain('no-store');
    expect(
      (await download.body()).includes(
        Buffer.from('Synthetic acceptance fixture:'),
      ),
    ).toBe(true);
    expect(
      (await guest.request.get(href, { maxRedirects: 0 })).status(),
    ).not.toBe(200);
  }
  for (const checkbox of await reviewer
    .getByRole('checkbox', { name: /I reviewed this/ })
    .all())
    await checkbox.check();
  await reviewer.getByRole('button', { name: 'Approve publication' }).click();
  await expect(reviewer.getByText(/^Reviewed \d{4}/)).toBeVisible();
}

async function submitProduct(owner: Page, studio: string, product: string) {
  await owner.goto(`${web}${studio}/teas`);
  await owner.getByLabel('Tea name').fill(product);
  await owner
    .getByLabel('Description', { exact: true })
    .fill('Synthetic Assam black tea listing for local tests.');
  await owner
    .locator('select[name="teaTypeId"]')
    .selectOption({ label: 'Black tea' });
  await owner
    .locator('select[name="originId"]')
    .selectOption({ label: 'Assam' });
  await owner.getByRole('button', { name: 'Save tea draft' }).click();
  await expect(
    owner.getByRole('heading', { name: product, exact: true }),
  ).toBeVisible();
  await owner
    .getByRole('button', { name: 'Submit for review', exact: true })
    .click();
  await expect(
    owner.getByText('Submitted for review', { exact: true }),
  ).toBeVisible();
  // S70 visual evidence of the populated catalog in the isolated database.
  const shots = resolve(__dirname, '../../../tmp/s70/acceptance');
  await mkdir(shots, { recursive: true });
  const engine = test.info().project.name === 'chromium' ? 'desktop' : 'mobile';
  if (engine === 'desktop')
    await owner.setViewportSize({ width: 1440, height: 900 });
  await owner.evaluate(() => window.scrollTo(0, 0));
  await owner.screenshot({
    path: join(shots, `studio-catalog-${engine}.png`),
    fullPage: true,
  });
  await owner.goto(owner.url().replace(/\/teas$/, '/media'));
  await owner.waitForLoadState('networkidle');
  await owner.evaluate(() => window.scrollTo(0, 0));
  await owner.screenshot({
    path: join(shots, `studio-media-${engine}.png`),
    fullPage: true,
  });
}

test('buyer verifies, supplier earns publication, and an independent reviewer enables protected contact', async ({
  browser,
}, info) => {
  if (
    new URL(dbUrl).port !== '5433' ||
    !/^\/assam_tea_mandi_test_[a-f0-9]{12}$/.test(new URL(dbUrl).pathname)
  )
    throw new Error('Acceptance requires the runner disposable database.');
  const db = createDatabaseClient(dbUrl);
  const [buyer, owner, reviewer, guest] = (await Promise.all(
    Array.from({ length: 4 }, () => newActor(browser)),
  )) as [Page, Page, Page, Page];
  try {
    const phonePrefix =
      info.project.name === 'chromium' ? '+1202555011' : '+1202555012';
    const buyerIdentity = identity(
      'buyer',
      info.project.name,
      `${phonePrefix}1`,
    );
    const ownerIdentity = identity(
      'owner',
      info.project.name,
      `${phonePrefix}2`,
    );
    const reviewerIdentity = identity(
      'reviewer',
      info.project.name,
      `${phonePrefix}3`,
    );
    const company = `Synthetic Lattice Tea ${info.project.name}`;
    const tea = `Synthetic Garden Black ${info.project.name}`;
    await test.step('real buyer registration and email verification', async () => {
      await registerAndConfirmEmail(buyer, buyerIdentity, db);
      const row = await db.selfHostedUser.findUniqueOrThrow({
        where: { email: buyerIdentity.email },
      });
      expect(row.emailVerified).toBe(true);
      expect(row.phoneVerifiedAt).toBeNull();
      expect(
        (await buyer.request.get(api('/studio/organizations'))).status(),
      ).toBe(403);
    });

    const { studio, supplier } =
      await test.step('owner submits private profile and required evidence', async () => {
        await registerAndConfirmEmail(owner, ownerIdentity, db);
        await confirmPhone(owner, ownerIdentity);
        const studio = await prepareApplication(owner, company);
        const supplier = await db.organization.findUniqueOrThrow({
          where: { id: studio.split('/').at(-1)! },
        });
        expect(supplier).toMatchObject({
          status: 'IN_REVIEW',
          publishedAt: null,
        });
        expect(
          (await guest.goto(`${web}/companies/${supplier.slug}`))?.status(),
        ).toBe(404);
        await guest.goto(`${web}/companies?q=${encodeURIComponent(company)}`);
        await expect(
          guest.getByRole('link', { name: company, exact: true }),
        ).toHaveCount(0);
        const privatePath = studio.replace(
          '/studio/',
          '/studio/organizations/',
        );
        expect((await buyer.request.get(api(privatePath))).status()).toBe(403);
        expect(
          (await guest.request.get(api(`${privatePath}/evidence`))).status(),
        ).toBe(401);
        return { studio, supplier };
      });

    const reviewerId =
      await test.step('separately verified reviewer receives an audited grant and approves', async () => {
        await guest.goto(`${admin}/dashboard`);
        await expect(guest).toHaveURL(`${admin}/login`);
        await registerAndConfirmEmail(reviewer, reviewerIdentity, db);
        const accountId = await confirmPhone(reviewer, reviewerIdentity);
        await signInAdmin(reviewer, reviewerIdentity);
        await expect(reviewer).toHaveURL(/\/login\?error=1$/);
        const apiDirectory = resolve(__dirname, '../../api');
        execFileSync(
          process.execPath,
          [
            '--import',
            'tsx',
            'scripts/provision-admin.ts',
            `--user-id=${accountId}`,
            `--operator=${operator}`,
            `--reason=${grantReason}`,
            '--confirm=GRANT_ADMIN_ACCESS',
          ],
          { cwd: apiDirectory, stdio: 'pipe' },
        );
        const grant = await db.adminAccess.findUniqueOrThrow({
          where: { userId: accountId },
        });
        expect(grant).toMatchObject({
          grantedBy: operator,
          reason: grantReason,
          revokedAt: null,
        });
        await signInAdmin(reviewer, reviewerIdentity);
        await expect(reviewer).toHaveURL(`${admin}/dashboard`);
        const adminCookies = (await reviewer.context().cookies(admin)).map(
          ({ name }) => name,
        );
        const marketplaceCookies = (await reviewer.context().cookies(web)).map(
          ({ name }) => name,
        );
        expect(adminCookies).toContain('atm_admin');
        expect(adminCookies).not.toContain('atm_sid');
        expect(marketplaceCookies).toContain('atm_sid');
        expect(marketplaceCookies).not.toContain('atm_admin');
        await approveApplication(reviewer, guest, company);
        const decision = await db.organizationRevision.findFirstOrThrow({
          where: { organizationId: supplier.id, isInitial: true },
        });
        expect(decision).toMatchObject({
          status: 'APPROVED',
          reviewedByUserId: accountId,
          reviewedAt: expect.any(Date),
        });
        expect(decision.reviewedEvidenceIds).toHaveLength(2);
        await owner.goto(`${web}${studio}/evidence`);
        await expect(
          owner.getByText('APPROVED', { exact: true }),
        ).toBeVisible();
        return accountId;
      });

    const productUrl =
      await test.step('company and separately reviewed product become public', async () => {
        const companyPage = `${web}/companies/${supplier.slug}`;
        await guest.goto(`${web}/companies?q=${encodeURIComponent(company)}`);
        await guest.getByRole('link', { name: company, exact: true }).click();
        await expect(guest).toHaveURL(companyPage);
        await expect(
          guest.getByText(
            'This supplier has no approved contact options available.',
          ),
        ).toBeVisible();
        await owner.goto(`${web}${studio}/contacts`);
        await owner
          .getByRole('button', { name: 'Update Phone', exact: true })
          .click();
        const phone = owner.getByLabel('Replace Phone destination', {
          exact: true,
        });
        await phone.fill('+12025550199');
        await owner
          .locator('form')
          .filter({ has: phone })
          .getByRole('button', { name: 'Replace privately' })
          .click();
        await owner
          .getByRole('link', { name: 'Submit saved replacements for review' })
          .click();
        await owner
          .getByRole('button', { name: 'Submit proposed changes', exact: true })
          .click();
        await expect(
          owner.getByText(/proposed changes are under review/i),
        ).toBeVisible();
        await reviewer.goto(`${admin}/changes/contacts`);
        await captureAdmin(reviewer, 'admin-change-queue');
        await reviewer
          .getByRole('link', { name: company, exact: true })
          .click();
        await reviewer.getByLabel('I confirm the selected decision').check();
        await reviewer
          .getByRole('button', { name: 'Approve change', exact: true })
          .click();
        await expect(
          reviewer.getByRole('button', { name: 'Approve change', exact: true }),
        ).toHaveCount(0);
        expect(
          await db.contactChannelProposal.findFirstOrThrow({
            where: { organizationId: supplier.id, kind: 'PHONE' },
          }),
        ).toMatchObject({
          status: 'APPROVED',
          reviewedByUserId: reviewerId,
        });
        await submitProduct(owner, studio, tea);
        const product = await db.teaProduct.findFirstOrThrow({
          where: { organizationId: supplier.id, title: tea },
        });
        const url = `${companyPage}/teas/${product.slug}`;
        expect((await guest.goto(url))?.status()).toBe(404);
        await reviewer.goto(`${admin}/product-reviews`);
        await reviewer.getByRole('link', { name: tea, exact: true }).click();
        await reviewer.getByLabel('I confirm the selected decision').check();
        await reviewer
          .getByRole('button', { name: 'Approve listing', exact: true })
          .click();
        await expect(
          reviewer.getByText(reviewerId, { exact: false }),
        ).toBeVisible();
        expect(
          await db.productReview.findFirstOrThrow({
            where: { productId: product.id },
          }),
        ).toMatchObject({
          status: 'APPROVED',
          reviewerId,
          reviewedAt: expect.any(Date),
        });
        await guest.goto(url);
        await expect(
          guest.getByRole('heading', { name: tea, exact: true }),
        ).toBeVisible();
        await expect(guest.locator('a[href^="tel:"]')).toHaveCount(0);
        return url;
      });

    await test.step('phone and sourcing purpose gate contact, then a revoked session is denied', async () => {
      await buyer.goto(productUrl);
      await buyer.getByRole('button', { name: 'Phone', exact: true }).click();
      await expect(buyer).toHaveURL(/\/contact\/continue\/[0-9a-f-]{36}$/);
      const continuation = buyer.url();
      const intent = `/contact/intents/${new URL(continuation).pathname.split('/').at(-1)}`;
      await expect(
        buyer.getByRole('heading', { name: company, exact: true }),
      ).toBeVisible();
      await expect(buyer.getByText(tea, { exact: true })).toBeVisible();
      expect((await write(buyer, `${intent}/claim`, {})).status()).toBe(403);
      expect((await guest.request.get(api(intent))).status()).toBe(404);
      await buyer.getByRole('link', { name: 'Complete account setup' }).click();
      const accountId = await confirmPhone(buyer, buyerIdentity);
      const privatePath = studio.replace('/studio/', '/studio/organizations/');
      expect((await buyer.request.get(api(privatePath))).status()).toBe(404);
      const identityRow = await db.selfHostedUser.findUniqueOrThrow({
        where: { email: buyerIdentity.email },
      });
      expect(identityRow).toMatchObject({
        appUserId: accountId,
        emailVerified: true,
        phoneVerifiedAt: expect.any(Date),
        phoneE164: buyerIdentity.phone,
      });
      expect((await write(buyer, `${intent}/claim`, {})).ok()).toBeTruthy();
      const noPurpose = await write(buyer, `${intent}/resolve`, {});
      expect(noPurpose.status()).toBe(403);
      expect((await noPurpose.json()).error_code).toBe(
        'PROFESSIONAL_PROFILE_REQUIRED',
      );
      await buyer.locator('select[name="purpose"]').selectOption('SOURCING');
      await buyer
        .getByRole('button', { name: 'Save professional profile' })
        .click();
      await expect(buyer).toHaveURL(continuation);
      expect(
        (await write(buyer, `${intent}/resolve`, {}, false)).status(),
      ).toBe(403);
      expect(
        (
          await buyer.request.post(api(`${intent}/resolve`), {
            headers: { origin: 'https://foreign.example.invalid' },
            data: {},
          })
        ).status(),
      ).toBe(403);
      await buyer
        .getByRole('button', { name: 'Confirm Phone contact' })
        .click();
      await expect(
        buyer.getByRole('link', { name: 'Open Phone' }),
      ).toHaveAttribute('href', 'tel:+12025550199');
      expect(
        await db.cTAEvent.count({
          where: { intentId: intent.split('/').at(-1)!, userId: accountId },
        }),
      ).toBe(1);
      const old = (await buyer.context().cookies(web)).filter(
        ({ name }) => name === 'atm_sid',
      );
      expect(old.length).toBe(1);
      await buyer.goto(`${web}/account`);
      await buyer
        .getByRole('button', { name: 'Sign out', exact: true })
        .click();
      await expect(buyer).toHaveURL(`${web}/login`);
      await buyer.context().addCookies(old);
      expect((await buyer.request.get(api('/me'))).status()).toBe(401);
      expect((await write(buyer, `${intent}/resolve`, {})).status()).toBe(401);
    });
  } finally {
    try {
      await Promise.all(
        [buyer, owner, reviewer, guest].map((page) => page.context().close()),
      );
    } finally {
      await db.$disconnect();
    }
  }
});

// S65 Gate 3. Runs after the journey above, in the same disposable database,
// reusing its verified buyer and the independently approved supplier.
const authWindow = () => new Promise((done) => setTimeout(done, 61_000));

test('gate 3: wrong password, recovery and expired links, profile edits, contact eligibility and session expiry', async ({
  browser,
}, info) => {
  test.setTimeout(480_000);
  if (!/^\/assam_tea_mandi_test_[a-f0-9]{12}$/.test(new URL(dbUrl).pathname))
    throw new Error('Acceptance requires the runner disposable database.');
  const db = createDatabaseClient(dbUrl);
  const project = info.project.name;
  const desktop = project === 'chromium';
  const shots = resolve(__dirname, '../../../tmp/s68/acceptance');
  await mkdir(shots, { recursive: true });
  const options = {
    ...info.project.use,
    ...(desktop ? { viewport: { width: 1440, height: 900 } } : {}),
  };
  const buyerContext = await browser.newContext(options);
  const guestContext = await browser.newContext(options);
  const buyer = await buyerContext.newPage();
  const guest = await guestContext.newPage();
  const shot = async (page: Page, name: string) => {
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(200);
    await page.screenshot({
      path: join(shots, `${name}-${desktop ? 'desktop' : 'mobile'}.png`),
      fullPage: true,
    });
  };
  const buyerIdentity = identity(
    'buyer',
    project,
    `${desktop ? '+1202555011' : '+1202555012'}1`,
  );
  const mailPath = join(fixtures, `${buyerIdentity.email}.email`);
  const recoveryToken = async (previous: string) => {
    let token = '';
    await expect
      .poll(async () => {
        const mail = await readFile(mailPath, 'utf8').catch(() => '');
        token =
          /\/account\/reset-password#token=([A-Za-z0-9._~-]+)/.exec(
            mail,
          )?.[1] ?? '';
        return Boolean(token) && token !== previous;
      })
      .toBe(true);
    return token;
  };
  try {
    const product = await db.teaProduct.findFirstOrThrow({
      where: {
        title: `Synthetic Garden Black ${project}`,
        publishedAt: { not: null },
      },
      include: { organization: true },
    });
    const productUrl = `${web}/companies/${product.organization.slug}/teas/${product.slug}`;
    const newPassword = randomBytes(24).toString('hex');

    // Start in a fresh authentication throttle window after the journey.
    await authWindow();
    await test.step('a wrong password is refused without saying which field was wrong', async () => {
      await buyer.goto(`${web}/login`);
      await buyer.getByLabel('Email address').fill(buyerIdentity.email);
      await buyer
        .getByLabel('Password', { exact: true })
        .fill('not-the-synthetic-password');
      await buyer.getByRole('button', { name: 'Sign in', exact: true }).click();
      const alert = buyer.locator('main').getByRole('alert');
      await expect(alert).toContainText('Email or password not recognised');
      await expect(alert).toBeFocused();
      await expect(buyer).toHaveURL(`${web}/login`);
      await shot(buyer, 'login-invalid');
    });

    let firstToken = '';
    await test.step('recovery answers neutrally and an expired reset link is refused', async () => {
      await buyer.goto(`${web}/account/recovery`);
      await buyer.getByLabel('Email address').fill(buyerIdentity.email);
      // Rows created by this request only; the token itself is not stored in clear.
      const requestedAt = new Date(Date.now() - 1_000);
      await buyer
        .getByRole('button', { name: 'Request recovery link' })
        .click();
      await expect(
        buyer.getByRole('status').filter({ hasText: 'If an account matches' }),
      ).toBeVisible();
      await shot(buyer, 'recovery-sent');
      firstToken = await recoveryToken('');
      const expired = await db.selfHostedVerification.updateMany({
        where: { createdAt: { gte: requestedAt } },
        data: { expiresAt: new Date(Date.now() - 60_000) },
      });
      expect(expired.count).toBeGreaterThan(0);
      await buyer.goto(`${web}/account/reset-password#token=${firstToken}`);
      await expect(buyer).toHaveURL(`${web}/account/reset-password`);
      await buyer
        .getByLabel('Password · at least 12 characters')
        .fill(newPassword);
      await buyer.getByRole('button', { name: 'Set new password' }).click();
      await expect(buyer.locator('main').getByRole('alert')).toContainText(
        'This link is invalid or has expired',
      );
      await shot(buyer, 'reset-expired');
    });

    await authWindow();
    await test.step('a fresh recovery link sets a new password and the old one stops working', async () => {
      await buyer.goto(`${web}/account/recovery`);
      await buyer.getByLabel('Email address').fill(buyerIdentity.email);
      await buyer
        .getByRole('button', { name: 'Request recovery link' })
        .click();
      const token = await recoveryToken(firstToken);
      await buyer.goto(`${web}/account/reset-password#token=${token}`);
      await expect(buyer).toHaveURL(`${web}/account/reset-password`);
      await shot(buyer, 'reset-form');
      await buyer
        .getByLabel('Password · at least 12 characters')
        .fill(newPassword);
      await buyer.getByRole('button', { name: 'Set new password' }).click();
      await expect(buyer).toHaveURL(`${web}/login`);
      await expect(
        buyer.getByRole('status').filter({ hasText: 'Password updated' }),
      ).toBeVisible();
      await shot(buyer, 'login-password-updated');
    });

    await authWindow();
    await test.step('the new password signs in to a ready account', async () => {
      await buyer.getByLabel('Email address').fill(buyerIdentity.email);
      await buyer
        .getByLabel('Password', { exact: true })
        .fill(syntheticPassword);
      await buyer.getByRole('button', { name: 'Sign in', exact: true }).click();
      await expect(buyer.locator('main').getByRole('alert')).toContainText(
        'Email or password not recognised',
      );
      await buyer.getByLabel('Password', { exact: true }).fill(newPassword);
      await buyer.getByRole('button', { name: 'Sign in', exact: true }).click();
      await expect(buyer).toHaveURL(`${web}/account`);
      await expect(buyer.getByText('Ready for supplier contact')).toBeVisible();
      await shot(buyer, 'dashboard-verified');
    });

    await test.step('name and professional profile edits save, warn and discard correctly', async () => {
      const name = buyer.getByLabel('Full name', { exact: true });
      await name.fill('Synthetic buyer, renamed');
      await expect(buyer.getByText('Unsaved change.')).toBeVisible();
      await buyer.getByRole('button', { name: 'Save name' }).click();
      await expect(
        buyer
          .getByRole('status')
          .filter({ hasText: 'Your name has been saved.' }),
      ).toBeVisible();
      await buyer
        .getByRole('button', { name: 'Edit professional profile' })
        .click();
      await expect(
        buyer.getByLabel('What brings you to the tea trade?'),
      ).toBeFocused();
      await buyer.locator('#companyName').fill('Synthetic Sourcing Co');
      await buyer.locator('#city').fill('Guwahati');
      await shot(buyer, 'profile-edit');
      await buyer.getByRole('button', { name: 'Cancel', exact: true }).click();
      await expect(
        buyer.getByRole('alert').filter({ hasText: 'unsaved changes' }),
      ).toBeVisible();
      await buyer.getByRole('button', { name: 'Save profile' }).click();
      await expect(
        buyer
          .getByRole('status')
          .filter({ hasText: 'Your professional profile has been saved.' }),
      ).toBeVisible();
      const me = await (await buyer.request.get(api('/me'))).json();
      expect(me).toMatchObject({
        fullName: 'Synthetic buyer, renamed',
        professionalProfile: {
          purpose: 'SOURCING',
          companyName: 'Synthetic Sourcing Co',
          city: 'Guwahati',
        },
      });
    });

    await test.step('a guest sees the sign-in requirement and an expired selection is refused', async () => {
      await guest.goto(productUrl);
      const panel = guest.locator('#contact-supplier');
      await expect(panel.getByRole('button', { name: 'Phone' })).toBeVisible();
      await expect(panel).toContainText('You will sign in first');
      await expect(guest.locator('a[href^="tel:"]')).toHaveCount(0);
      await shot(guest, 'contact-panel-guest');
      await panel.getByRole('button', { name: 'Phone', exact: true }).click();
      await expect(guest).toHaveURL(/\/contact\/continue\/[0-9a-f-]{36}$/);
      await expect(
        guest.getByRole('link', { name: 'Sign in to continue' }),
      ).toBeVisible();
      await expect(guest.getByText('Signed in: not yet')).toBeAttached();
      await shot(guest, 'contact-continue-guest');
      const intentId = new URL(guest.url()).pathname.split('/').at(-1)!;
      await db.contactIntent.update({
        where: { id: intentId },
        // The schema requires expiry after creation, so move both into the past.
        data: {
          createdAt: new Date(Date.now() - 120_000),
          expiresAt: new Date(Date.now() - 60_000),
        },
      });
      await guest.reload();
      await expect(
        guest.getByText('This selection has expired').first(),
      ).toBeVisible();
      await expect(
        guest.getByRole('link', { name: 'Sign in to continue' }),
      ).toHaveCount(0);
      await shot(guest, 'contact-expired');
    });

    await test.step('an eligible buyer confirms before the destination is released', async () => {
      await buyer.goto(productUrl);
      const panel = buyer.locator('#contact-supplier');
      await expect(panel).toContainText('Your account is ready');
      await shot(buyer, 'contact-panel-ready');
      await panel.getByRole('button', { name: 'Phone', exact: true }).click();
      await expect(buyer).toHaveURL(/\/contact\/continue\/[0-9a-f-]{36}$/);
      await expect(
        buyer.getByRole('heading', { name: 'Ready to contact' }),
      ).toBeVisible();
      await expect(buyer.locator('a[href^="tel:"]')).toHaveCount(0);
      expect(await buyer.content()).not.toContain('+12025550199');
      await shot(buyer, 'contact-continue-ready');
      await buyer
        .getByRole('button', { name: 'Confirm Phone contact' })
        .click();
      await expect(
        buyer.getByRole('link', { name: 'Open Phone' }),
      ).toHaveAttribute('href', 'tel:+12025550199');
      await shot(buyer, 'contact-resolved');
    });

    await test.step('an expired session is treated as signed out everywhere', async () => {
      const expired = await db.selfHostedSession.updateMany({
        where: { user: { email: buyerIdentity.email } },
        data: { expiresAt: new Date(Date.now() - 60_000) },
      });
      expect(expired.count).toBeGreaterThan(0);
      expect((await buyer.request.get(api('/me'))).status()).toBe(401);
      await buyer.goto(`${web}/account`);
      await expect(
        buyer.getByRole('heading', {
          name: /^(Your session has ended|Sign in to view your account)$/,
        }),
      ).toBeVisible();
      await expect(buyer.getByText('Ready for supplier contact')).toHaveCount(
        0,
      );
      await shot(buyer, 'session-ended');
      await buyer.goto(`${web}/account/professional-profile`);
      await expect(buyer.locator('main').getByRole('alert')).toContainText(
        /Sign in to continue|session has ended/,
      );
      await expect(
        buyer.getByRole('button', { name: 'Save professional profile' }),
      ).toHaveCount(0);
    });
    await test.step('a tea withdrawn after selection makes contact unavailable', async () => {
      await guest.goto(productUrl);
      await guest
        .locator('#contact-supplier')
        .getByRole('button', { name: 'Phone', exact: true })
        .click();
      await expect(guest).toHaveURL(/\/contact\/continue\/[0-9a-f-]{36}$/);
      await db.teaProduct.update({
        where: { id: product.id },
        data: { status: 'SUSPENDED' },
      });
      await guest.reload();
      await expect(
        guest.getByText('This supplier is not available for contact'),
      ).toBeVisible();
      await shot(guest, 'contact-withdrawn');
    });
  } finally {
    try {
      await Promise.all([buyerContext.close(), guestContext.close()]);
    } finally {
      await db.$disconnect();
    }
  }
});

// S81 journey steps 13-15. Runs after the journeys above, in the same
// disposable database: the independently granted reviewer publishes synthetic
// reference rates in Admin; the homepage and /rates must show the stored row,
// and archiving or expiry must take each off the current board.
test('reference rates: admin publishes, both public surfaces agree, archive and expiry remove', async ({
  browser,
}, info) => {
  test.setTimeout(240_000);
  if (!/^\/assam_tea_mandi_test_[a-f0-9]{12}$/.test(new URL(dbUrl).pathname))
    throw new Error('Acceptance requires the runner disposable database.');
  const db = createDatabaseClient(dbUrl);
  const desktop = info.project.name === 'chromium';
  const reviewerIdentity = identity(
    'reviewer',
    info.project.name,
    `${desktop ? '+1202555011' : '+1202555012'}3`,
  );
  const day = (offset: number) =>
    new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
  const editorContext = await browser.newContext(info.project.use);
  const guestContext = await browser.newContext(info.project.use);
  const editor = await editorContext.newPage();
  const guest = await guestContext.newPage();
  const home = () =>
    guest
      .getByRole('region', { name: 'Assam Tea Wholesale Rates' })
      .getByRole('list', { name: 'Reference prices' });
  const publish = async (lot: string, price: string) => {
    await editor.goto(`${admin}/reference-rates`);
    await editor.getByRole('link', { name: 'Add a rate' }).click();
    await editor
      .getByLabel('Source name')
      .fill('Synthetic Acceptance Bulletin');
    await editor
      .getByLabel('Source address')
      .fill('https://prices.example.test/s81-journey');
    await editor.getByLabel('Lot or SKU at the source (optional)').fill(lot);
    await editor.getByLabel('Grade code').fill('bop');
    await editor.getByLabel('Valid from').fill(day(0));
    await editor.getByLabel('Valid until').fill(day(5));
    await editor.getByLabel('Price, ₹ per kg').fill(price);
    await editor.getByRole('button', { name: 'Save as draft' }).click();
    await expect(editor.getByText('Not visible to the public.')).toBeVisible();
    // A draft is not public.
    await guest.goto(`${web}/rates`);
    await expect(guest.locator('#reference').getByText(lot)).toHaveCount(0);
    await editor.getByRole('button', { name: 'Publish', exact: true }).click();
    await editor
      .getByLabel('I checked the price, grade and dates against the source')
      .check();
    await editor.getByRole('button', { name: 'Publish', exact: true }).click();
    await expect(
      editor.getByText('Published. The public board now shows this rate.'),
    ).toBeVisible();
    return db.referenceRate.findFirstOrThrow({ where: { lotCode: lot } });
  };
  const shownOnBoth = async (lot: string, price: string) => {
    await guest.goto(`${web}/rates`);
    const row = guest.locator('#reference tbody tr').filter({ hasText: lot });
    await expect(row).toHaveCount(1);
    await expect(row).toContainText(`₹${price}`);
    await guest.goto(`${web}/`);
    await expect(
      home()
        .getByRole('listitem')
        .filter({ hasText: `₹${price}` }),
    ).toHaveCount(1);
  };
  const goneFromBoth = async (lot: string, price: string) => {
    await guest.goto(`${web}/rates`);
    await expect(guest.locator('#reference').getByText(lot)).toHaveCount(0);
    await guest.goto(`${web}/`);
    await expect(
      guest
        .getByRole('region', { name: 'Assam Tea Wholesale Rates' })
        .getByText(`₹${price}`),
    ).toHaveCount(0);
  };
  const lots = desktop ? ['S81JD1', 'S81JD2'] : ['S81JM1', 'S81JM2'];
  const prices = desktop ? ['277.25', '281.75'] : ['293.25', '297.75'];
  try {
    await test.step('administrator creates and publishes a controlled reference rate', async () => {
      // Fresh admin sign-in throttle window after the earlier journeys.
      await authWindow();
      await signInAdmin(editor, reviewerIdentity);
      await expect(editor).toHaveURL(`${admin}/dashboard`);
      const stored = await publish(lots[0]!, prices[0]!);
      expect(stored).toMatchObject({
        status: 'PUBLISHED',
        gradeCode: 'BOP',
        sourceUrl: 'https://prices.example.test/s81-journey',
      });
      expect(stored.priceInrPerKg.toFixed(2)).toBe(prices[0]);
    });
    await test.step('homepage and /rates reflect the same stored rate', async () => {
      await shownOnBoth(lots[0]!, prices[0]!);
    });
    await test.step('archiving takes the rate off both current boards', async () => {
      await editor.getByLabel('Hide this rate everywhere').check();
      await editor.getByRole('button', { name: 'Archive' }).click();
      await expect(
        editor.getByText('Archived. The rate is hidden everywhere.'),
      ).toBeVisible();
      expect(
        (
          await db.referenceRate.findFirstOrThrow({
            where: { lotCode: lots[0] },
          })
        ).status,
      ).toBe('ARCHIVED');
      await goneFromBoth(lots[0]!, prices[0]!);
    });
    await test.step('expiry takes a published rate off both current boards', async () => {
      const stored = await publish(lots[1]!, prices[1]!);
      await shownOnBoth(lots[1]!, prices[1]!);
      // Time passing: move the validity window into the past.
      await db.referenceRate.update({
        where: { id: stored.id },
        data: {
          observedOn: new Date(day(-10)),
          validFrom: new Date(day(-10)),
          validUntil: new Date(day(-3)),
        },
      });
      await goneFromBoth(lots[1]!, prices[1]!);
      await guest.goto(`${web}/rates`);
      await guest.getByRole('link', { name: 'See expired references' }).click();
      const expired = guest
        .locator('#reference tbody tr')
        .filter({ hasText: lots[1]! });
      await expect(expired.getByText('Expired', { exact: true })).toBeVisible();
    });
  } finally {
    try {
      await Promise.all([editorContext.close(), guestContext.close()]);
    } finally {
      await db.$disconnect();
    }
  }
});

// S82 buyer accounts, account security and notifications: 25 journeys with
// no mocks (real Next.js, NestJS, PostgreSQL, Better Auth; offline email and
// SMS capture only). Reuses the supplier, owner and reviewer created above.
test('S82 account journeys: identity changes, saved items, contact, notifications, sessions, channels and deletion review', async ({
  browser,
}, info) => {
  test.setTimeout(900_000);
  if (!/^\/assam_tea_mandi_test_[a-f0-9]{12}$/.test(new URL(dbUrl).pathname))
    throw new Error('Acceptance requires the runner disposable database.');
  const db = createDatabaseClient(dbUrl);
  const project = info.project.name;
  const desktop = project === 'chromium';
  const prefix = desktop ? '+1202555011' : '+1202555012';
  const shots = resolve(__dirname, '../../../tmp/s82/screenshots/after');
  await mkdir(shots, { recursive: true });
  const options = info.project.use;
  const contexts = await Promise.all(
    Array.from({ length: 5 }, () => browser.newContext(options)),
  );
  const [buyer, other, owner, reviewer, guest] = (await Promise.all(
    contexts.map((context) => context.newPage()),
  )) as [Page, Page, Page, Page, Page];
  const shot = async (page: Page, name: string) => {
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(200);
    await page.screenshot({
      path: join(shots, `real-${name}-${desktop ? 'desktop' : 'mobile'}.png`),
      fullPage: true,
    });
  };
  const account = identity('account', project, `${prefix}4`);
  const newPhone = `${prefix}5`;
  const newEmail = `s60-account-new-${project}@fixture.example`;
  const ownerIdentity = identity('owner', project, `${prefix}2`);
  const reviewerIdentity = identity('reviewer', project, `${prefix}3`);
  let password = syntheticPassword;
  const signInAs = async (page: Page, email: string, secret: string) => {
    await page.goto(`${web}/login`);
    await page.getByLabel('Email address').fill(email);
    await page.getByLabel('Password', { exact: true }).fill(secret);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  };
  const unread = async (page: Page) =>
    (
      (await (
        await page.request.get(api('/me/notifications/unread-count'))
      ).json()) as { unread: number }
    ).unread;
  try {
    const product = await db.teaProduct.findFirstOrThrow({
      where: {
        title: `Synthetic Garden Black ${project}`,
        publishedAt: { not: null },
      },
      include: { organization: true },
    });
    // Gate 3 ends by suspending this tea to prove contact is withdrawn;
    // reinstate it (still reviewed and published) for the buyer journeys.
    if (product.status === 'SUSPENDED')
      await db.teaProduct.update({
        where: { id: product.id },
        data: { status: 'APPROVED' },
      });
    const supplier = product.organization;
    const companyUrl = `${web}/companies/${supplier.slug}`;
    const productUrl = `${companyUrl}/teas/${product.slug}`;
    await authWindow();

    let accountId = '';
    await test.step('1-2. register, verify email and phone, then sign in', async () => {
      await registerAndConfirmEmail(buyer, account, db);
      accountId = await confirmPhone(buyer, account);
      // The form remounts with saved values once /me loads (the button is
      // enabled only then); choose the purpose after that.
      const saveProfile = buyer.getByRole('button', {
        name: 'Save professional profile',
      });
      await expect(saveProfile).toBeEnabled();
      const purpose = buyer.locator('select[name="purpose"]');
      await purpose.selectOption('SOURCING');
      await expect(purpose).toHaveValue('SOURCING');
      await saveProfile.click();
      await expect(buyer).toHaveURL(`${web}/account`);
      await expect(buyer.getByText('Ready for supplier contact')).toBeVisible();
    });

    await test.step('3. update the profile name', async () => {
      await buyer.goto(`${web}/account/profile`);
      await buyer
        .getByLabel('Full name', { exact: true })
        .fill('Synthetic account holder');
      await buyer.getByRole('button', { name: 'Save name' }).click();
      await expect(
        buyer
          .getByRole('status')
          .filter({ hasText: 'Your name has been saved.' }),
      ).toBeVisible();
      expect(
        (await db.appUser.findUniqueOrThrow({ where: { id: accountId } }))
          .fullName,
      ).toBe('Synthetic account holder');
      await shot(buyer, 'account-profile');
    });

    await test.step('4-5. change the password; the old one stops working', async () => {
      const next = randomBytes(24).toString('hex');
      await buyer.goto(`${web}/account/security`);
      await buyer.locator('#currentPassword').fill(password);
      await buyer.getByLabel('New password', { exact: true }).fill(next);
      await buyer.getByLabel('Confirm new password').fill(next);
      await buyer.getByRole('button', { name: 'Change password' }).click();
      await expect(
        buyer.getByRole('status').filter({ hasText: 'Password changed' }),
      ).toBeVisible();
      password = next;
      await signInAs(guest, account.email, syntheticPassword);
      await expect(guest.locator('main').getByRole('alert')).toContainText(
        'Email or password not recognised',
      );
      expect((await guest.request.get(api('/me'))).status()).toBe(401);
    });

    await test.step('6-8. phone change: the old number stays until the new one is confirmed', async () => {
      await buyer.goto(`${web}/account/security`);
      const requestCode = async () => {
        await buyer.getByLabel('New Indian mobile number').fill(newPhone);
        await buyer.locator('#phoneCurrentPassword').fill(password);
        await buyer
          .getByRole('button', { name: 'Send code to new number' })
          .click();
      };
      // Registration sent a code moments ago, so the 60-second per-account
      // cooldown applies first and the buyer is told to wait.
      await requestCode();
      await expect(
        buyer
          .getByRole('alert')
          .filter({ hasText: 'Wait before requesting another phone code.' }),
      ).toBeVisible();
      // Let the cooldown pass (disposable database, one worker) and retry.
      await db.selfHostedPhoneQuota.updateMany({
        data: { sentAt: new Date(Date.now() - 120_000) },
      });
      await requestCode();
      const codeFile = join(fixtures, `${newPhone}.sms`);
      await expect
        .poll(async () => Boolean(await readFile(codeFile).catch(() => null)))
        .toBe(true);
      // Still the old number everywhere until the code is entered.
      expect(
        (await db.appUser.findUniqueOrThrow({ where: { id: accountId } }))
          .phoneE164,
      ).toBe(account.phone);
      await expect(
        buyer.getByText(`Current number: ${account.phone}`),
      ).toBeVisible();
      await buyer
        .getByLabel('Six-digit code')
        .fill(await readFile(codeFile, 'utf8'));
      await buyer.getByRole('button', { name: 'Confirm new number' }).click();
      await expect(
        buyer.getByRole('status').filter({ hasText: 'Phone number changed.' }),
      ).toBeVisible();
      const [person, self] = await Promise.all([
        db.appUser.findUniqueOrThrow({ where: { id: accountId } }),
        db.selfHostedUser.findFirstOrThrow({ where: { appUserId: accountId } }),
      ]);
      expect([person.phoneE164, self.phoneE164]).toEqual([newPhone, newPhone]);
    });

    await test.step('9. email change confirmed from the new inbox; old address notified', async () => {
      await buyer.goto(`${web}/account/security`);
      await buyer.getByLabel('New email address').fill(newEmail);
      await buyer.locator('#emailCurrentPassword').fill(password);
      await buyer
        .getByRole('button', { name: 'Send confirmation link' })
        .click();
      await expect(
        buyer.getByText('Waiting for confirmation from'),
      ).toContainText(newEmail);
      await shot(buyer, 'account-security-email-pending');
      const mailPath = join(fixtures, `${newEmail}.email`);
      let href = '';
      await expect
        .poll(async () => {
          const mail = await readFile(mailPath, 'utf8').catch(() => '');
          href =
            /http:\/\/\S+\/account\/change-email#token=\S+/.exec(mail)?.[0] ??
            '';
          return Boolean(href);
        })
        .toBe(true);
      expect(new URL(href).origin).toBe(web);
      // Still the old address until the link is opened.
      expect(
        (await db.appUser.findUniqueOrThrow({ where: { id: accountId } }))
          .emailNormalized,
      ).toBe(account.email);
      // Opened in another browser with no session, as a mail client would.
      await guest.goto(href);
      await expect
        .poll(() => guest.evaluate(() => location.hash.length))
        .toBe(0);
      await shot(guest, 'account-change-email-confirm');
      await guest.getByRole('button', { name: 'Confirm new email' }).click();
      await expect(
        guest.getByRole('status').filter({ hasText: 'Sign-in email changed' }),
      ).toBeVisible();
      const [person, self] = await Promise.all([
        db.appUser.findUniqueOrThrow({ where: { id: accountId } }),
        db.selfHostedUser.findFirstOrThrow({ where: { appUserId: accountId } }),
      ]);
      expect([person.emailNormalized, self.email]).toEqual([
        newEmail,
        newEmail,
      ]);
      expect(person.id).toBe(accountId);
      await expect
        .poll(async () =>
          (
            await readFile(
              join(fixtures, `${account.email}.notices`),
              'utf8',
            ).catch(() => '')
          ).split('\n'),
        )
        .toEqual(
          expect.arrayContaining([
            'Your Assam Tea Mandi password was changed',
            'A change to your Assam Tea Mandi sign-in email was requested',
            'Your Assam Tea Mandi sign-in email was changed',
          ]),
        );
      // The requesting session stays signed in with the new address.
      await buyer.goto(`${web}/account/profile`);
      await expect(buyer.locator('main')).toContainText(newEmail);
      // Replay of the same link is refused.
      await guest.goto(href);
      await guest.getByRole('button', { name: 'Confirm new email' }).click();
      await expect(
        guest
          .getByRole('alert')
          .filter({ hasText: 'This link cannot be used' }),
      ).toBeVisible();
    });

    await test.step('10-13. save a supplier and a tea; they persist; then remove them', async () => {
      await buyer.goto(companyUrl);
      await buyer
        .getByRole('button', { name: `Save ${supplier.publicName}` })
        .first()
        .click();
      await expect(
        buyer
          .getByRole('button', {
            name: `Saved: ${supplier.publicName}. Remove from saved`,
          })
          .first(),
      ).toBeVisible();
      await buyer.goto(productUrl);
      await buyer
        .getByRole('button', { name: `Save ${product.title}` })
        .first()
        .click();
      await expect(
        buyer
          .getByRole('button', {
            name: `Saved: ${product.title}. Remove from saved`,
          })
          .first(),
      ).toBeVisible();
      // Persisted: a fresh load lists both.
      await buyer.goto(`${web}/account/saved-suppliers`);
      await expect(
        buyer.getByRole('list', { name: 'Saved suppliers' }),
      ).toContainText(supplier.publicName);
      await shot(buyer, 'account-saved-suppliers');
      await buyer.goto(`${web}/account/saved-teas`);
      await expect(
        buyer.getByRole('list', { name: 'Saved teas' }),
      ).toContainText(product.title);
      await shot(buyer, 'account-saved-teas');
      expect(
        await db.savedSupplier.count({ where: { userId: accountId } }),
      ).toBe(1);
      expect(
        await db.savedTeaProduct.count({ where: { userId: accountId } }),
      ).toBe(1);
      await buyer
        .getByRole('button', { name: `Remove ${product.title}` })
        .click();
      await expect(buyer.getByRole('list', { name: 'Saved teas' })).toHaveCount(
        0,
      );
      await buyer.goto(`${web}/account/saved-suppliers`);
      await buyer
        .getByRole('button', { name: `Remove ${supplier.publicName}` })
        .click();
      await expect(
        buyer.getByRole('list', { name: 'Saved suppliers' }),
      ).toHaveCount(0);
      expect(
        await db.savedSupplier.count({ where: { userId: accountId } }),
      ).toBe(0);
      expect(
        await db.savedTeaProduct.count({ where: { userId: accountId } }),
      ).toBe(0);
    });

    await test.step('14-15. contact the supplier; contact activity shows the click', async () => {
      await buyer.goto(productUrl);
      await buyer.getByRole('button', { name: 'Phone', exact: true }).click();
      await expect(buyer).toHaveURL(/\/contact\/continue\/[0-9a-f-]{36}$/);
      await buyer
        .getByRole('button', { name: 'Confirm Phone contact' })
        .click();
      await expect(
        buyer.getByRole('link', { name: 'Open Phone' }),
      ).toHaveAttribute('href', 'tel:+12025550199');
      expect(await db.cTAEvent.count({ where: { userId: accountId } })).toBe(1);
      await buyer.goto(`${web}/account/activity`);
      const activity = buyer.getByRole('list', { name: 'Contact activity' });
      await expect(activity).toContainText(supplier.publicName);
      // Clicks are listed; the destination itself is not repeated.
      await expect(activity).not.toContainText('+12025550199');
      await shot(buyer, 'account-activity');
    });

    let noticeId = '';
    await test.step('16-17. notifications arrive and can be marked read', async () => {
      await buyer.goto(`${web}/account/notifications`);
      const list = buyer.getByRole('list', { name: 'Notifications' });
      await expect(list).toContainText('Your password was changed');
      await expect(list).toContainText('Your phone number was changed');
      await expect(list).toContainText('Your sign-in email was changed');
      await shot(buyer, 'account-notifications');
      const before = await unread(buyer);
      expect(before).toBeGreaterThanOrEqual(3);
      const stored = await db.notification.findFirstOrThrow({
        where: { recipientId: accountId, type: 'PASSWORD_CHANGED' },
      });
      noticeId = stored.id;
      await buyer
        .getByRole('button', { name: 'Mark read Your password was changed' })
        .click();
      await expect.poll(() => unread(buyer)).toBe(before - 1);
      await buyer.getByRole('button', { name: 'Mark all as read' }).click();
      await expect.poll(() => unread(buyer)).toBe(0);
    });

    await test.step('18. notification preferences save and persist', async () => {
      await buyer.goto(`${web}/account/preferences`);
      await buyer.getByLabel(/Product updates/).check();
      await buyer.getByRole('button', { name: 'Save preferences' }).click();
      await expect(buyer.getByRole('status')).toBeVisible();
      await buyer.reload();
      await expect(buyer.getByLabel(/Product updates/)).toBeChecked();
      expect(
        await db.notificationPreference.findUniqueOrThrow({
          where: { userId: accountId },
        }),
      ).toMatchObject({ productUpdates: true, educationalUpdates: false });
      await shot(buyer, 'account-preferences');
    });

    await authWindow();
    await test.step('19-20. revoke another browser session; it loses access', async () => {
      await signInAs(other, newEmail, password);
      await expect(other).toHaveURL(`${web}/account`);
      expect((await other.request.get(api('/me'))).status()).toBe(200);
      await buyer.goto(`${web}/account/security`);
      await buyer
        .getByRole('button', { name: /^Sign out web browser session/ })
        .first()
        .click();
      await expect(
        buyer
          .getByRole('status')
          .filter({ hasText: 'That session was signed out.' }),
      ).toBeVisible();
      expect((await other.request.get(api('/me'))).status()).toBe(401);
      // The account page shows its signed-out panel and none of the data.
      await other.goto(`${web}/account`);
      await expect(
        other.getByRole('heading', {
          name: /Your session has ended|Sign in to view your account/,
        }),
      ).toBeVisible();
      await expect(other.locator('main')).not.toContainText(newEmail);
      expect((await buyer.request.get(api('/me'))).status()).toBe(200);
      await shot(buyer, 'account-security');
    });

    await test.step('cross-account isolation: another account sees none of this', async () => {
      await signInAs(owner, ownerIdentity.email, syntheticPassword);
      await expect(owner).not.toHaveURL(/\/login/);
      const activity = (await (
        await owner.request.get(api('/me/contact-activity'))
      ).json()) as { items: { supplier?: { name?: string } }[] };
      expect(JSON.stringify(activity)).not.toContain(accountId);
      const notices = (await (
        await owner.request.get(api('/me/notifications'))
      ).json()) as { items: { id: string }[] };
      expect(notices.items.map((item) => item.id)).not.toContain(noticeId);
      expect(
        (await write(owner, `/me/notifications/${noticeId}/read`, {})).status(),
      ).toBe(404);
    });

    await test.step('21-22. the manufacturer switches the channel off; buyers cannot use it', async () => {
      await owner.goto(`${web}/studio/${supplier.id}/contacts`);
      await owner
        .getByRole('switch', { name: 'Switch off Phone for buyers' })
        .click();
      await expect(
        owner.getByRole('switch', { name: 'Switch Phone back on' }),
      ).toBeVisible();
      await buyer.goto(productUrl);
      await expect(
        buyer.getByRole('button', { name: 'Phone', exact: true }),
      ).toHaveCount(0);
      await expect(buyer.locator('a[href^="tel:"]')).toHaveCount(0);
      // Nor through the API: a selection either fails or never resolves.
      const attempt = await write(buyer, '/contact/intents', {
        companySlug: supplier.slug,
        productId: product.id,
        channel: 'PHONE',
        channels: ['PHONE'],
      });
      if (attempt.ok()) {
        const intent = `/contact/intents/${((await attempt.json()) as { id: string }).id}`;
        await write(buyer, `${intent}/claim`, {});
        const resolved = await write(buyer, `${intent}/resolve`, {});
        expect(resolved.ok()).toBe(false);
        expect(JSON.stringify(await resolved.json())).not.toContain(
          '+12025550199',
        );
      }
      await owner.getByRole('switch', { name: 'Switch Phone back on' }).click();
      await expect(
        owner.getByRole('switch', { name: 'Switch off Phone for buyers' }),
      ).toBeVisible();
      await buyer.goto(productUrl);
      await expect(
        buyer.getByRole('button', { name: 'Phone', exact: true }),
      ).toBeVisible();
    });

    await test.step('23. the account holder requests deletion and is signed out', async () => {
      await buyer.goto(`${web}/account/privacy`);
      await buyer
        .getByLabel(/^Type DELETE MY ACCOUNT to confirm/)
        .fill('DELETE MY ACCOUNT');
      await buyer.locator('#deleteCurrentPassword').fill(password);
      await buyer.getByRole('button', { name: 'Request deletion' }).click();
      await expect(buyer).toHaveURL(`${web}/account/deletion-requested`);
      expect((await buyer.request.get(api('/me'))).status()).toBe(401);
      expect(
        await db.accountDeletionRequest.findUniqueOrThrow({
          where: { userId: accountId },
        }),
      ).toMatchObject({ status: 'REQUESTED' });
    });

    await authWindow();
    await test.step('25. people without admin access cannot reach the review', async () => {
      await owner.goto(`${admin}/account-deletions`);
      await expect(owner).toHaveURL(`${admin}/login`);
      await signInAdmin(owner, ownerIdentity);
      await expect(owner).toHaveURL(/\/login\?error=1$/);
      expect(
        (
          await owner.request.get(`${web}/api/account/admin/account-deletions`)
        ).status(),
      ).toBe(404);
    });

    await test.step('24. an authorized administrator reviews and rejects with a reason', async () => {
      await signInAdmin(reviewer, reviewerIdentity);
      await expect(reviewer).toHaveURL(`${admin}/dashboard`);
      await reviewer.goto(`${admin}/account-deletions`);
      await reviewer
        .getByRole('link', { name: 'Synthetic account holder' })
        .click();
      await expect(
        reviewer.getByText('Deletion requested').first(),
      ).toBeVisible();
      await reviewer.getByRole('button', { name: 'Start review' }).click();
      await expect(reviewer.getByText('Review assigned')).toBeVisible();
      const reject = reviewer.locator('form').filter({
        has: reviewer.getByRole('heading', { name: 'Reject request' }),
      });
      await reject
        .getByRole('textbox')
        .fill(
          'Synthetic acceptance: account holder asked to keep the account.',
        );
      await reject.getByRole('checkbox').check();
      await reject.getByRole('button', { name: 'Reject request' }).click();
      await expect(
        reviewer.getByText(
          'Synthetic acceptance: account holder asked to keep the account.',
        ),
      ).toBeVisible();
      await shot(reviewer, 'admin-deletion-review');
      const request = await db.accountDeletionRequest.findUniqueOrThrow({
        where: { userId: accountId },
        include: { events: true },
      });
      expect(request.status).toBe('REJECTED');
      expect(request.events.map((event) => event.action).sort()).toEqual([
        'ASSIGNED',
        'REJECTED',
        'REQUESTED',
      ]);
      // Nothing was erased, and the account is open again.
      expect(
        (await db.appUser.findUniqueOrThrow({ where: { id: accountId } }))
          .status,
      ).toBe('ACTIVE');
      await signInAs(buyer, newEmail, password);
      await expect(buyer).toHaveURL(`${web}/account`);
    });
  } finally {
    try {
      await Promise.all(contexts.map((context) => context.close()));
    } finally {
      await db.$disconnect();
    }
  }
});
