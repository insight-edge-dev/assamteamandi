import { expect, test, type Page } from '@playwright/test';
import { createServer } from 'node:http';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

/**
 * S74.1 visual acceptance for detail routes the local demo cannot populate
 * truthfully. Every record below is synthetic, labelled as such and served
 * from an isolated upstream on the test port; no database is touched.
 */
const out = resolve(__dirname, '../../../tmp/s74-1/final-screenshots/fixture');
const region = { id: 'r1', slug: 'dibrugarh', name: 'Dibrugarh' };
const type = { id: 't1', slug: 'black', name: 'Black tea' };
const grade = { id: 'g1', slug: 'bop', name: 'BOP' };
const supplier = {
  id: 's1',
  slug: 'synthetic-fixture-estate',
  publicName: 'Synthetic Fixture Estate',
  city: 'Dibrugarh',
  region,
};
const rateId = '7c1d3a52-9a51-4c43-8a3f-3b0f0d6f1a10';
const brokenRateId = '7c1d3a52-9a51-4c43-8a3f-3b0f0d6f1a11';
const intentId = '0f6f8a1e-2b4c-4d5e-8f90-a1b2c3d4e5f6';
const rate = {
  id: rateId,
  title: 'Synthetic fixture BOP (CTC)',
  product: {
    id: '8a0b1c2d-3e4f-4a5b-8c6d-7e8f9a0b1c2d',
    slug: 'synthetic-bop',
    title: 'Synthetic fixture BOP (CTC)',
    origin: region,
  },
  supplier,
  teaType: type,
  grade,
  sku: 'FIX-BOP-01',
  priceInrPerKg: '248.50',
  minimumQuantity: '50',
  minimumUnit: 'KG',
  validFrom: '2026-11-25',
  validUntil: '2035-12-31',
  lastConfirmedAt: '2026-11-28T10:00:00Z',
  notes:
    'Synthetic test record. Quote applies to a single dispatch from the factory; packing in 25 kg paper sacks.',
};
const article = {
  slug: 'synthetic-reading-ctc-grades',
  title: 'Reading CTC grades on a supplier sheet (synthetic fixture)',
  summary:
    'A synthetic article used only to check the article layout: headings, paragraphs, lists, sources and related reading.',
  category: { slug: 'buying-guides', name: 'Buying guides' },
  cover: null,
  publishedAt: '2026-11-20T10:30:00.000Z',
  lastReviewedAt: '2026-11-28T11:30:00.000Z',
  tags: [
    { slug: 'ctc', name: 'CTC' },
    { slug: 'grading', name: 'Grading' },
  ],
  blocks: [
    {
      kind: 'paragraph',
      text: 'This paragraph is placeholder fixture copy. It exists so the article body can be checked at phone and desktop widths with realistic line lengths.',
    },
    { kind: 'heading', text: 'What the grade column tells you' },
    {
      kind: 'paragraph',
      text: 'Fixture copy describing how a buyer might read a grade, a minimum quantity and a validity date together, and then confirm terms directly with the supplier.',
    },
    { kind: 'heading', text: 'Questions to ask before you contact' },
    {
      kind: 'paragraph',
      text: 'Fixture copy: ask about dispatch timing, packing and sampling. Assam Tea Mandi does not take orders or payments.',
    },
  ],
  sources: [
    {
      label: 'Synthetic fixture source',
      url: 'https://source.example.invalid/fixture',
    },
  ],
  related: [
    { slug: 'synthetic-related', title: 'A related synthetic article' },
  ],
};

async function upstream(state: { empty: boolean }) {
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1:4100');
    const json = (status: number, body: unknown) =>
      res
        .writeHead(status, {
          'content-type': 'application/json',
          'cache-control': 'no-store',
        })
        .end(JSON.stringify(body));
    const path = url.pathname;
    if (path === '/v1/taxonomy')
      return json(200, {
        teaTypes: [type],
        grades: [grade],
        regions: [region],
        roles: [],
      });
    if (path === '/v1/rates')
      return json(200, {
        page: 1,
        pages: 1,
        total: state.empty ? 0 : 1,
        items: state.empty ? [] : [rate],
      });
    if (path === `/v1/rates/${rateId}`) return json(200, rate);
    if (path === `/v1/rates/${brokenRateId}`)
      return json(503, { error_code: 'UPSTREAM_UNAVAILABLE' });
    if (path === `/v1/companies/${supplier.slug}/contact-options`)
      return json(200, { channels: ['WHATSAPP', 'PHONE', 'EMAIL'] });
    if (path === '/v1/knowledge/articles') {
      const card = {
        slug: article.slug,
        title: article.title,
        summary: article.summary,
        category: article.category,
        cover: null,
        publishedAt: article.publishedAt,
        lastReviewedAt: article.lastReviewedAt,
      };
      return json(200, {
        items: state.empty ? [] : [card],
        categories: state.empty ? [] : [article.category],
        tags: state.empty ? [] : article.tags,
        page: 1,
        limit: 12,
        total: state.empty ? 0 : 1,
        pages: 1,
      });
    }
    if (path === `/v1/knowledge/articles/${article.slug}`)
      return json(200, article);
    if (path === '/v1/knowledge/sitemap') return json(200, []);
    if (path === '/v1/auth/status')
      return json(200, {
        authenticationAvailable: true,
        sessionAvailable: true,
      });
    if (path === '/v1/auth/csrf')
      return json(200, { csrfToken: 'synthetic-visual-csrf' });
    if (path === '/v1/auth/context') return json(200, {});
    if (path === '/v1/me')
      return json(200, {
        nextStep: 'ready',
        emailVerified: true,
        phoneVerified: true,
        professionalProfile: { purpose: 'SOURCING' },
      });
    if (path === `/v1/contact/intents/${intentId}`)
      return json(200, {
        id: intentId,
        companyName: supplier.publicName,
        companySlug: supplier.slug,
        productTitle: rate.title,
        productSlug: 'synthetic-bop',
        rateId,
        channel: 'WHATSAPP',
        expiresAt: '2099-11-18T18:00:00Z',
      });
    return json(404, { error_code: 'NOT_FOUND' });
  });
  await new Promise<void>((done, fail) =>
    server.once('error', fail).listen(4100, '127.0.0.1', done),
  );
  return server;
}

async function shoot(page: Page, name: string) {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: width > 500 ? 900 : 844 });
    await page.evaluate(() => document.fonts.ready);
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth,
    );
    expect(overflow, `${name} overflow at ${width}`).toBe(false);
    await page.screenshot({
      path: `${out}/${name}-${width > 500 ? 'desktop' : 'mobile'}.png`,
      fullPage: true,
    });
  }
}

test('S74.1 synthetic detail, restricted, empty and error states render', async ({
  page,
  request,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== 'chromium',
    'One engine captures evidence.',
  );
  await mkdir(out, { recursive: true });
  const state = { empty: false };
  const server = await upstream(state);
  try {
    await page.goto(`/rates/${rateId}`);
    await expect(
      page.getByRole('heading', { level: 1, name: rate.title }),
    ).toBeVisible();
    await expect(page.getByText('248.50', { exact: false })).toBeVisible();
    await shoot(page, 'rate-detail');

    await page.goto(`/learn/${article.slug}`);
    await expect(
      page.getByRole('heading', { level: 1, name: article.title }),
    ).toBeVisible();
    await expect(
      page.getByRole('link', { name: /Synthetic fixture source/ }),
    ).toBeVisible();
    await shoot(page, 'article-detail');

    // Unpublished or restricted articles are not served: the route is a 404.
    expect((await request.get('/learn/synthetic-unpublished')).status()).toBe(
      404,
    );
    await page.goto('/learn/synthetic-unpublished');
    await expect(
      page.getByRole('heading', {
        level: 1,
        name: 'This article isn’t available.',
      }),
    ).toBeVisible();
    await shoot(page, 'article-restricted');

    await page.goto(`/rates/${brokenRateId}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await shoot(page, 'rate-error');

    await page.goto(`/contact/continue/${intentId}`);
    await expect(
      page.getByRole('heading', { name: supplier.publicName }),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Confirm WhatsApp contact' }),
    ).toBeVisible();
    await expect(page.locator('a[href*="wa.me"]')).toHaveCount(0);
    await shoot(page, 'contact-continue');

    await page.goto('/rates');
    await shoot(page, 'rates-populated');
    await page.goto('/learn');
    await shoot(page, 'learn-populated');

    state.empty = true;
    await page.goto('/rates');
    await shoot(page, 'rates-empty');
    await page.goto('/learn');
    await shoot(page, 'learn-empty');
  } finally {
    await new Promise((done) => server.close(done));
  }
});
