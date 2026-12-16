import { expect, test, type Page } from '@playwright/test';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

/*
 * External wholesale reference board and homepage preview against the real
 * API. Rows are synthetic fixtures (example.test source, FX lots) written to
 * the disposable test database that scripts/test-web.ts creates and drops.
 * The spec refuses to run against any other database.
 */

type Db = {
  connect(): Promise<void>;
  end(): Promise<void>;
  query(sql: string, values?: unknown[]): Promise<{ rows: { id: string }[] }>;
};
const { Client } = createRequire(resolve(__dirname, '../../api/package.json'))(
  'pg',
) as { Client: new (options: { connectionString: string }) => Db };

const databaseUrl = process.env.DATABASE_URL ?? '';
const disposable = /\/assam_tea_mandi_test_web_[a-f0-9]{10}(\?|$)/.test(
  databaseUrl,
);
const today = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
}).format(new Date());
const day = (offset: number) => {
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};
const source = {
  name: 'Fixture Price Bulletin',
  url: 'https://prices.example.test/bulletin',
};
// Twelve current rows, so the homepage must cap at ten.
const current = [
  ['FX01', 'BPS', 176],
  ['FX02', 'BPS', 189],
  ['FX03', 'BPS', 168],
  ['FX04', 'BPS', 161.5],
  ['FX05', 'BOP', 362],
  ['FX06', 'BOP', 250],
  ['FX07', 'BOP', 225],
  ['FX08', 'BOP', 220],
  ['FX09', 'BOP', 226],
  ['FX10', 'BOP', 224],
  ['FX11', 'PD', 198],
  ['FX12', 'PD', 205.25],
] as const;
const shots = resolve(__dirname, '../../../tmp/s78/m3');

test.describe.configure({ mode: 'serial' });
test.skip(!disposable, 'Runs only against the disposable browser-test API.');

let db: Db;
let actorId = '';
const ids: string[] = [];

async function insert(
  lot: string,
  grade: string,
  price: number,
  options: {
    status?: 'DRAFT' | 'PUBLISHED';
    from?: string;
    until?: string;
    quantity?: number | null;
  } = {},
) {
  const status = options.status ?? 'PUBLISHED';
  const row = await db.query(
    `INSERT INTO "ReferenceRate" ("importKey","sourceName","sourceUrl","lotCode","gradeCode","priceInrPerKg","quantityKg","qualityNote","observedOn","validFrom","validUntil",status,"publishedAt","createdById","updatedById","updatedAt")
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$14,now()) RETURNING id`,
    [
      `fixture|${lot}|${options.from ?? day(-1)}`,
      source.name,
      source.url,
      lot,
      grade,
      price,
      options.quantity === undefined ? 400 : options.quantity,
      'Fixture description',
      options.from ?? day(-1),
      options.from ?? day(-1),
      options.until ?? day(5),
      status,
      status === 'PUBLISHED' ? new Date() : null,
      actorId,
    ],
  );
  ids.push(row.rows[0]!.id);
  return row.rows[0]!.id;
}

async function noOverflow(page: Page) {
  for (const width of [320, 360, 375, 390, 430, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
      `no horizontal overflow at ${width}px`,
    ).toBe(true);
  }
}

test.beforeAll(async () => {
  db = new Client({ connectionString: databaseUrl });
  await db.connect();
  // The seeded test database has no users: add a synthetic editor for the
  // creator/updater references and remove it afterwards.
  const actor = await db.query(
    `INSERT INTO "AppUser" (issuer,"providerSubject","fullName","emailNormalized","phoneE164","emailVerifiedAt","phoneVerifiedAt","updatedAt")
     VALUES ('https://fixture.example.test',gen_random_uuid(),'Fixture Editor','reference-editor@example.test','+919800000017',now(),now(),now()) RETURNING id`,
  );
  actorId = actor.rows[0]!.id;
  for (const [lot, grade, price] of current) await insert(lot, grade, price);
  await insert('FX20', 'BOP', 410, { from: day(-20), until: day(-10) });
  await insert('FX30', 'BOP', 999, { status: 'DRAFT' });
  mkdirSync(shots, { recursive: true });
});

test.afterAll(async () => {
  if (!db) return;
  if (ids.length)
    await db.query('DELETE FROM "ReferenceRate" WHERE id = ANY($1::uuid[])', [
      ids,
    ]);
  if (actorId) await db.query('DELETE FROM "AppUser" WHERE id = $1', [actorId]);
  ids.length = 0;
  await db.end();
});

test('rate board shows persisted current references with attribution and summary', async ({
  page,
}, info) => {
  await page.goto('/rates');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Assam Tea Wholesale Rates' }),
  ).toBeVisible();
  await expect(
    page.getByText('Explore published tea prices by grade, source and date.'),
  ).toBeVisible();
  const ledger = page.getByRole('definition');
  await expect(ledger.filter({ hasText: '₹161.5/kg' })).toBeVisible();
  await expect(ledger.filter({ hasText: '₹362/kg' })).toBeVisible();
  await expect(ledger.filter({ hasText: /^12$/ })).toBeVisible();

  const board = page.locator('#reference');
  const rows = board.locator('tbody tr');
  await expect(rows).toHaveCount(12);
  await expect(board.getByText('FX30')).toHaveCount(0);
  await expect(board.getByText('FX20')).toHaveCount(0);
  await expect(
    board.locator('tbody').getByText('Expired', { exact: true }),
  ).toHaveCount(0);
  await expect(
    board.getByRole('link', { name: /Fixture Price Bulletin/ }).first(),
  ).toHaveAttribute('href', source.url);
  await expect(rows.first().getByText('Valid', { exact: true })).toBeVisible();
  // Supplier quotes stay a separate section.
  await expect(
    page.getByRole('heading', {
      name: 'Wholesale tea rates from listed suppliers',
    }),
  ).toBeVisible();
  await expect(page.getByText(/add to cart|buy now/i)).toHaveCount(0);
  await page.screenshot({
    path: `${shots}/rates-board-${info.project.name}.png`,
    fullPage: true,
  });
  await noOverflow(page);
});

test('board filters, sorts, rejects an inverted range and lists expired entries separately', async ({
  page,
}) => {
  await page.goto('/rates');
  const board = page.locator('#reference');
  await board.getByLabel('Grade code').selectOption('PD');
  await board.getByLabel('Order').selectOption('price-desc');
  await board.getByRole('button', { name: 'Update board' }).click();
  await expect(page).toHaveURL(/rgrade=PD/);
  const rows = board.locator('tbody tr');
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText('₹205.25');
  await expect(rows.last()).toContainText('₹198');
  await expect(board.getByRole('status')).toContainText('2');

  await page.goto('/rates?rq=FX0&rsort=price-asc');
  await expect(rows.first()).toContainText('FX04');

  await page.goto('/rates?rmin=300&rmax=200');
  await expect(
    page.getByRole('alert').filter({ hasText: 'Check the price range' }),
  ).toBeVisible();
  // The supplier board is unaffected by a reference-board problem.
  await expect(
    page.getByRole('heading', {
      name: 'Wholesale tea rates from listed suppliers',
    }),
  ).toBeVisible();

  await page.goto('/rates');
  await page.getByRole('link', { name: 'See expired references' }).click();
  await expect(page).toHaveURL(/rperiod=past/);
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('FX20');
  await expect(
    rows.first().getByText('Expired', { exact: true }),
  ).toBeVisible();
  await expect(
    board.locator('tbody').getByText('Valid', { exact: true }),
  ).toHaveCount(0);

  await page.goto('/rates?rq=no-such-lot');
  await expect(
    page.getByRole('heading', { name: 'No references match these filters' }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Reset the board' }).click();
  await expect(rows).toHaveCount(12);
});

test('homepage shows the rate board directly below the hero with at most ten current references', async ({
  page,
}, info) => {
  await page.goto('/');
  const section = page.getByRole('region', {
    name: 'Assam Tea Wholesale Rates',
  });
  // Directly after the opening hero section.
  expect(
    await page.evaluate(() => {
      const hero = document.getElementById('home-title')?.closest('section');
      return hero?.nextElementSibling?.getAttribute('aria-labelledby');
    }),
  ).toBe('home-rates-title');
  await expect(
    section.getByText('Published tea price references, by grade.'),
  ).toBeVisible();
  const items = section
    .getByRole('list', { name: 'Reference prices' })
    .getByRole('listitem');
  await expect(items).toHaveCount(10);
  await expect(section.getByText('FX30')).toHaveCount(0);
  await expect(section.getByText('FX20')).toHaveCount(0);
  // The range summary is calculated from the rows shown.
  const prices = (await items.allTextContents()).map((text) =>
    Number(text.match(/₹([\d,.]+)/)![1]!.replace(/,/g, '')),
  );
  const format = (value: number) =>
    new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }).format(value);
  const range = section.getByRole('complementary', { name: 'Price range' });
  await expect(range).toContainText(`${prices.length} grades`);
  await expect(range.locator('p').last()).toHaveText(
    `${format(Math.min(...prices))}– to ${format(Math.max(...prices))}/kg`,
  );
  await section.scrollIntoViewIfNeeded();
  await section.screenshot({
    path: `${shots}/home-rates-${info.project.name}.png`,
  });
  await section.getByRole('link', { name: 'View All Wholesale Rates' }).click();
  await expect(page).toHaveURL(/\/rates$/);
});

test('an edit to a persisted reference is reflected on the next request', async ({
  page,
}) => {
  await db.query(
    `UPDATE "ReferenceRate" SET "priceInrPerKg" = 233.75, "updatedAt" = now() WHERE "lotCode" = 'FX07' AND id = ANY($1::uuid[])`,
    [ids],
  );
  await page.goto('/rates?rq=FX07');
  await expect(page.locator('#reference tbody tr')).toHaveCount(1);
  await expect(page.locator('#reference tbody tr').first()).toContainText(
    '₹233.75',
  );
});

test('board renders without JavaScript', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/rates?rgrade=BPS');
  await expect(page.locator('#reference tbody tr')).toHaveCount(4);
  await expect(page.getByText('More filters')).toBeVisible();
  await context.close();
});

test('with no current references both surfaces show an honest empty state', async ({
  page,
}) => {
  await db.query(
    `UPDATE "ReferenceRate" SET status = 'ARCHIVED', "publishedAt" = NULL WHERE id = ANY($1::uuid[])`,
    [ids],
  );
  await page.goto('/');
  const section = page.getByRole('region', {
    name: 'Assam Tea Wholesale Rates',
  });
  await expect(
    section.getByText(/No market reference prices are current today/),
  ).toBeVisible();
  await expect(section.getByRole('listitem')).toHaveCount(0);
  // The notice must not squeeze the heading column (S81 visual regression:
  // at 1440px the title wrapped one word per line).
  await page.setViewportSize({ width: 1440, height: 900 });
  const titleLines = await page
    .locator('#home-rates-title')
    .evaluate(
      (title) =>
        title.getBoundingClientRect().height /
        parseFloat(getComputedStyle(title).lineHeight),
    );
  expect(titleLines).toBeLessThanOrEqual(2.2);
  await page.goto('/rates');
  await expect(
    page.getByRole('heading', { name: 'No reference prices are valid today' }),
  ).toBeVisible();
  await expect(page.locator('#reference tbody tr')).toHaveCount(0);
  await noOverflow(page);
});
