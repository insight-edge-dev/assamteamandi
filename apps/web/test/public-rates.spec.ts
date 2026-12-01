import { expect, test } from '@playwright/test';
import { createServer } from 'node:http';

test.use({ actionTimeout: 10000 });

test('rate directory filters and resumes the exact supplier enquiry after sign-in', async ({
  page,
}) => {
  const type = { id: 'type-fixture', slug: 'black', name: 'Assam black tea' };
  const grade = { id: 'grade-fixture', slug: 'op', name: 'OP' };
  const region = { id: 'region-fixture', slug: 'assam', name: 'Assam' };
  const supplier = {
    id: 'supplier-fixture',
    slug: 'fixture-estate',
    publicName: 'Fixture Tea Estate',
    city: 'Jorhat',
    region,
  };
  const product = {
    id: '295fb1e2-2709-44ab-acdd-2c254dd87221',
    slug: 'orthodox',
    title: 'Fixture orthodox tea',
    origin: region,
  };
  const rateId = '56031b5a-a5ef-417f-a5ab-7e8b81540e42';
  const intentId = '36344ff2-e3d0-4e7e-a4e3-4fc90f81a4a0';
  const otherId = '49bf171a-7024-4e2a-bf11-b568e7d0adbe';
  const rate = {
    id: rateId,
    title: product.title,
    product,
    supplier,
    teaType: type,
    grade,
    priceInrPerKg: null,
    minimumQuantity: '25.125',
    minimumUnit: 'KG',
    validFrom: '2026-11-01',
    validUntil: '2035-03-30',
    lastConfirmedAt: '2026-11-28T10:00:00Z',
  };
  const actor = { nextStep: 'ready', emailVerified: true, phoneVerified: true };
  let authed = false;
  let eligible = true;
  let received: object | undefined;
  let filtered = false;
  const origin = 'http://127.0.0.1:3100';
  const endpoint = `/v1/contact/intents/${intentId}`;
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', origin);
    const json = (status: number, body: unknown) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    if (url.pathname === '/v1/taxonomy')
      return json(200, {
        teaTypes: [type],
        grades: [grade],
        regions: [region],
      });
    if (url.pathname === '/v1/rates') {
      filtered ||=
        url.searchParams.get('q') === 'orthodox' &&
        url.searchParams.get('grade') === 'op';
      const number = Number(url.searchParams.get('page') ?? 1);
      return json(200, {
        page: number,
        pages: 2,
        total: 2,
        items: [
          number === 1
            ? rate
            : { ...rate, id: otherId, priceInrPerKg: '102.1234' },
        ],
      });
    }
    if (url.pathname === `/v1/rates/${rateId}`)
      return json(eligible ? 200 : 404, eligible ? rate : {});
    if (url.pathname === `/v1/companies/${supplier.slug}/contact-options`)
      return json(200, { channels: ['PHONE'] });
    if (url.pathname === '/v1/auth/status')
      return json(200, {
        authenticationAvailable: true,
        sessionAvailable: true,
      });
    if (url.pathname === '/v1/auth/csrf')
      return json(200, { csrfToken: 'rates-fixture-csrf' });
    if (url.pathname === '/v1/auth/context')
      return json(200, received ? { intentId } : {});
    if (url.pathname === '/v1/me')
      return authed
        ? json(200, actor)
        : json(401, { error_code: 'AUTH_REQUIRED' });
    const summary = {
      id: intentId,
      companyName: supplier.publicName,
      companySlug: supplier.slug,
      productTitle: product.title,
      productSlug: product.slug,
      rateId,
      channel: 'PHONE',
      expiresAt: '2035-03-30T12:00:00Z',
    };
    if (url.pathname === endpoint && req.method === 'GET')
      return eligible
        ? json(200, summary)
        : json(409, { error_code: 'CONTACT_UNAVAILABLE' });
    if (
      req.method !== 'POST' ||
      req.headers.origin !== origin ||
      req.headers['x-csrf-token'] !== 'rates-fixture-csrf'
    )
      return json(403, {});
    if (url.pathname === '/v1/auth/login') {
      authed = true;
      return json(200, actor);
    }
    if (url.pathname === '/v1/contact/intents') {
      let body = '';
      req.setEncoding('utf8').on('data', (chunk: string) => {
        body += chunk;
      });
      req.on('end', () => {
        received = JSON.parse(body) as object;
        json(200, summary);
      });
      return;
    }
    if (url.pathname === `${endpoint}/claim` && authed)
      return json(200, summary);
    if (url.pathname === `${endpoint}/resolve` && authed && eligible)
      return json(200, { destination: 'tel:+12025550128', eventId: 'fixture' });
    return json(409, { error_code: 'CONTACT_UNAVAILABLE' });
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject).listen(4100, '127.0.0.1', resolve);
  });
  try {
    await page.goto('/rates');
    await expect(
      page.getByRole('heading', { name: 'Wholesale tea rates' }),
    ).toBeVisible();
    await expect(
      page.getByRole('article').getByText('Request price', { exact: true }),
    ).toBeVisible();
    await page.getByLabel('Search rates').fill('orthodox');
    await page.getByLabel('Grade', { exact: true }).selectOption('op');
    await page.getByRole('button', { name: 'Apply filters' }).click();
    await expect(page).toHaveURL(/q=orthodox/);
    await expect.poll(() => filtered).toBe(true);
    await page.getByRole('link', { name: 'Next' }).click();
    await expect(page.getByText('₹102.1234 per kg')).toBeVisible();
    await page.getByRole('link', { name: 'Previous' }).click();
    for (const width of [320, 360, 375, 390, 430, 1440]) {
      await page.setViewportSize({ width, height: 850 });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true);
    }
    await page.getByRole('link', { name: 'Contact supplier' }).click();
    await page.getByRole('button', { name: 'Phone', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/contact/continue/${intentId}$`));
    expect(received).toEqual({
      companySlug: supplier.slug,
      productId: product.id,
      rateId,
      channel: 'PHONE',
    });
    await expect(
      page.getByRole('link', { name: 'View selected rate' }),
    ).toHaveAttribute('href', `/rates/${rateId}`);
    await expect(page.locator('a[href^="tel:"]')).toHaveCount(0);
    await page.getByRole('link', { name: 'Sign in to continue' }).click();
    await page.getByLabel('Email address').fill('buyer@example.invalid');
    await page.getByLabel('Password').fill('Synthetic credential');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/contact/continue/${intentId}$`));
    await page.getByRole('button', { name: 'Confirm Phone contact' }).click();
    await expect(
      page.getByRole('link', { name: 'Open Phone' }),
    ).toHaveAttribute('href', 'tel:+12025550128');
    eligible = false;
    await page.reload();
    await expect(
      page.getByText('This supplier is not available for contact.', {
        exact: true,
      }),
    ).toBeVisible();
    await expect(page.locator('a[href^="tel:"]')).toHaveCount(0);
  } finally {
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections();
    });
  }
});
