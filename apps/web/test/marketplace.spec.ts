import { expect, test } from '@playwright/test';

const company = '/companies/borpathar-leaf-works';
const product = `${company}/teas/breakfast-black-tea`;

test('guest search, URL filters, clear and empty states work', async ({
  page,
}) => {
  await page.goto('/');
  await expect(
    page.getByRole('heading', { name: 'Rooted in Assam. Built for trade.' }),
  ).toBeVisible();
  await page.getByLabel('Company name', { exact: true }).fill('Borpathar');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page).toHaveURL(/companies\?q=Borpathar/);
  await expect(
    page.getByRole('heading', { name: 'Borpathar Leaf Works' }),
  ).toBeVisible();
  await expect(page.getByRole('status')).toContainText('1 company found');
  const profileLink = page.getByRole('link', {
    name: 'Borpathar Leaf Works',
    exact: true,
  });
  await expect(profileLink).toHaveAttribute('href', company);
  // The name link covers its whole result row, so the target is the row.
  const row = page.getByRole('listitem').filter({ has: profileLink });
  expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await page
    .getByRole('navigation', { name: 'Business type' })
    .getByRole('link', { name: 'Exporter', exact: true })
    .click();
  await expect(page).toHaveURL(/role=exporter/);
  await expect(
    page.getByRole('heading', { name: 'No matches this time.' }),
  ).toBeVisible();
  await page
    .getByRole('link', { name: 'Clear filters', exact: true })
    .first()
    .click();
  await expect(page.getByRole('status')).toContainText('8 companies found');
});

test('mobile marketplace navigation closes and search focuses the homepage field', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/companies');
  const menu = page.locator('summary').filter({ hasText: 'Menu' });
  const nav = page.getByRole('navigation', { name: 'Main navigation' });
  await menu.click();
  await expect(
    nav.getByRole('link', { name: 'Account', exact: true }),
  ).toHaveAttribute('href', '/account');
  await expect(
    nav.getByRole('link', { name: 'Companies', exact: true }),
  ).toHaveAttribute('aria-current', 'page');
  await expect(
    nav.getByRole('link', { name: 'Manufacturer Studio' }),
  ).toHaveAttribute('href', '/studio');
  await nav.getByRole('link', { name: 'Teas', exact: true }).focus();
  await page.keyboard.press('Escape');
  await expect(menu).toBeFocused();
  await expect(nav).toBeHidden();
  await page
    .getByRole('banner')
    .getByRole('link', { name: 'Search', exact: true })
    .click();
  await expect(page).toHaveURL(/\/#home-search$/);
  await expect(page.locator('#home-search')).toBeFocused();
  await expect(nav).toBeHidden();
});

test('product filtering and pagination preserve query state', async ({
  page,
}) => {
  await page.goto('/teas?type=black&limit=2');
  await expect(page.getByRole('status')).toContainText('18 teas found');
  await page.getByRole('link', { name: 'Next', exact: true }).click();
  await expect(page).toHaveURL(/type=black.*page=2/);
  await expect(
    page.getByRole('navigation', { name: 'Pagination' }),
  ).toContainText('Page 2');
  await page.getByRole('link', { name: 'Remove filter: Black tea' }).click();
  await expect(page).not.toHaveURL(/type=black/);
  await expect(page).not.toHaveURL(/page=2/);
});

test('supplier profile, public media and product detail preserve contact privacy', async ({
  page,
}) => {
  await page.goto(company);
  await expect(
    page.getByRole('heading', { name: 'Borpathar Leaf Works', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText('Business not verified', { exact: true }),
  ).toBeVisible();
  const contactPanel = page.getByRole('complementary').filter({
    has: page.getByRole('heading', { name: 'Contact unavailable' }),
  });
  await expect(contactPanel).toBeVisible();
  expect((await contactPanel.boundingBox())!.height).toBeLessThan(300);
  // S70: the supplier mark in the profile header must load; the logo is no
  // longer repeated as a separate gallery item. S78: the active demo mark set
  // (lib/demo-identities.ts) serves from suppliers/ or suppliers-s78/.
  const logo = page
    .locator(
      'header img[src*="/demo-media/suppliers"][src$="/borpathar-leaf-works.svg"]',
    )
    .first();
  await expect(logo).toBeVisible();
  await expect(
    page.getByAltText('Borpathar Leaf Works fictional demo monogram'),
  ).toHaveCount(0);
  await logo.scrollIntoViewIfNeeded();
  await expect
    .poll(() =>
      logo.evaluate(
        (image) =>
          image instanceof HTMLImageElement &&
          image.complete &&
          image.naturalWidth > 0,
      ),
    )
    .toBe(true);
  await page
    .getByRole('link', { name: 'Breakfast Black Tea', exact: true })
    .click();
  await expect(page).toHaveURL(new RegExp(`${product}$`));
  await expect(
    page.getByRole('heading', { name: 'Product specifications' }),
  ).toBeVisible();
  await page.getByText('About contact options', { exact: true }).click();
  await expect(
    page.getByText('This is a fictional demo company. It cannot be contacted.'),
  ).toBeVisible();
  expect(
    await page
      .locator(
        'a[href^="tel:"],a[href^="mailto:"],a[href*="wa.me"],a[href*="whatsapp.com"]',
      )
      .count(),
  ).toBe(0);
  expect(
    await page.locator('meta[name="robots"]').getAttribute('content'),
  ).toContain('noindex');
  expect(
    await page.locator('link[rel="canonical"]').getAttribute('href'),
  ).toContain(product);
});

test('historical supplier/product URLs permanently redirect and unknown listings are 404', async ({
  page,
  request,
}) => {
  const old =
    '/companies/borpathar-leaf-works-previous/teas/breakfast-black-tea-previous';
  const response = await request.get(old, { maxRedirects: 0 });
  expect(response.status()).toBe(308);
  expect(response.headers().location).toBe(product);
  await page.goto(old);
  await expect(page).toHaveURL(new RegExp(`${product}$`));
  expect((await request.get('/companies/not-a-real-supplier')).status()).toBe(
    404,
  );
  expect((await request.get('/categories/not-a-category')).status()).toBe(404);
});

test('keyboard skip navigation and visible focus work', async ({
  page,
  browserName,
}) => {
  await page.goto('/');
  await expect(
    page.getByRole('heading', { name: 'Rooted in Assam. Built for trade.' }),
  ).toBeVisible();
  const scope = page.getByRole('radio', { name: 'Suppliers' });
  const searchCard = page.getByRole('search', {
    name: 'Search the marketplace',
  });
  if (browserName === 'webkit') {
    // Windows WebKit tabs to the native disclosure and form controls.
    // Chromium exercises the full link and skip navigation order.
    await page.keyboard.press('Tab');
    await expect(page.getByRole('banner').locator('summary')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(scope).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.locator('#home-search')).toBeFocused();
    // The whole search card carries the visible focus ring.
    expect(
      await searchCard.evaluate((el) => getComputedStyle(el).outlineWidth),
    ).toBe('3px');
    await page.keyboard.type('Borpathar');
    await page.keyboard.press('Enter');
    await expect(
      page.getByRole('heading', { name: 'Borpathar Leaf Works' }),
    ).toBeVisible();
    return;
  }
  await page.keyboard.press('Tab');
  await expect(
    page.getByRole('link', { name: 'Skip to content' }),
  ).toBeFocused();
  expect(
    await page
      .getByRole('link', { name: 'Skip to content' })
      .evaluate((el) => getComputedStyle(el).outlineWidth),
  ).toBe('3px');
  await page.keyboard.press('Enter');
  await expect(page.locator('#main')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(scope).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.locator('#home-search')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(scope).toBeFocused();
});

test('invalid filters show an accessible error and staging remains noindex', async ({
  page,
  request,
}) => {
  await page.goto('/companies?limit=999');
  await expect(
    page.getByRole('heading', { name: 'Some search values need attention.' }),
  ).toBeVisible();
  expect((await request.get('/robots.txt')).ok()).toBe(true);
  expect(await (await request.get('/robots.txt')).text()).toContain(
    'Disallow: /',
  );
});

for (const width of [320, 360, 375, 390, 430, 768, 1024, 1440]) {
  test(`marketplace pages fit ${width}px with loaded brand fonts`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 1000 });
    for (const [name, path, heading] of [
      ['home', '/', 'Rooted in Assam. Built for trade.'],
      ['companies', '/companies', 'Tea suppliers'],
      ['teas', '/teas', 'Tea catalog'],
      ['company', company, 'Borpathar Leaf Works'],
      ['product', product, 'Breakfast Black Tea'],
      ['category', '/categories/black', 'Black tea'],
      ['region', '/regions/assam', 'Assam'],
    ]) {
      await page.goto(path!);
      await expect(
        page.getByRole('heading', { name: heading!, exact: true }),
      ).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const result = await page.evaluate(() => ({
        overflow:
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth,
        headingFont: getComputedStyle(document.querySelector('main h1')!)
          .fontFamily,
        bodyFont: getComputedStyle(document.querySelector('main p')!)
          .fontFamily,
        loaded: [...document.fonts]
          .filter((face) => face.status === 'loaded')
          .map((face) => face.family),
      }));
      expect(result.overflow, `${name} at ${width}`).toBe(false);
      expect(result.headingFont).toContain('Bricolage Grotesque Variable');
      expect(result.bodyFont).toContain('Instrument Sans Variable');
      expect(result.loaded).toEqual(
        expect.arrayContaining([
          'Bricolage Grotesque Variable',
          'Instrument Sans Variable',
        ]),
      );
      await page.screenshot({
        path: testInfo.outputPath(`${name}-${width}.png`),
        fullPage: true,
      });
    }
  });
}
