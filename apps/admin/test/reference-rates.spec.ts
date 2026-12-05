import { expect, test, type Page } from '@playwright/test';
import { createServer, type IncomingMessage } from 'node:http';
import { adminApiKey, adminApiPort, adminOrigin } from './admin-fixture';
import { capture } from './capture';

/*
 * Wholesale reference-rate management against a stateful fake API. All
 * values are synthetic fixtures (example.test source, FX lots); the real
 * service rules are covered by apps/api/test/reference-rates.integration-spec.
 */

type Rate = Record<string, unknown> & {
  id: string;
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  lockVersion: number;
  history: Record<string, unknown>[];
};

const token = 'reference-rate-browser-fixture';
const actor = { id: 'admin-fixture', fullName: 'Fixture Editor' };
const day = (offset: number) =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const source = {
  name: 'Fixture Price Bulletin',
  url: 'https://prices.example.test/bulletin',
};

function body(req: IncomingMessage) {
  return new Promise<Record<string, unknown>>((resolve) => {
    let buffer = '';
    req.setEncoding('utf8').on('data', (chunk: string) => (buffer += chunk));
    req.on('end', () => resolve(buffer ? JSON.parse(buffer) : {}));
  });
}

function fakeApi(options: { forbidden?: boolean } = {}) {
  const rates = new Map<string, Rate>();
  const writes: string[] = [];
  let sequence = 0;
  const stateOf = (rate: Rate) =>
    rate.status === 'DRAFT'
      ? 'DRAFT'
      : rate.status === 'ARCHIVED'
        ? 'ARCHIVED'
        : String(rate.validUntil) < day(0)
          ? 'EXPIRED'
          : String(rate.validFrom) > day(0)
            ? 'SCHEDULED'
            : 'CURRENT';
  const view = (rate: Rate) => ({ ...rate, state: stateOf(rate) });
  const event = (rate: Rate, action: string, changes: object | null = null) =>
    rate.history.unshift({
      id: `event-${++sequence}`,
      action,
      actor,
      changes,
      createdAt: new Date().toISOString(),
    });
  const make = (input: Record<string, unknown>, importId: string | null) => {
    const id = `00000000-0000-4000-8000-${String(++sequence).padStart(12, '0')}`;
    const rate: Rate = {
      id,
      sourceName: input.sourceName,
      sourceUrl: input.sourceUrl,
      lotCode: input.lotCode ?? null,
      teaType: null,
      gradeCode: String(input.gradeCode).toUpperCase(),
      gradeName: input.gradeName ?? null,
      priceInrPerKg: Number(input.priceInrPerKg).toFixed(2),
      quantityKg: input.quantityKg ?? null,
      qualityNote: input.qualityNote ?? null,
      editorialNote: input.editorialNote ?? null,
      observedOn: input.observedOn,
      validFrom: input.validFrom,
      validUntil: input.validUntil,
      status: 'DRAFT',
      lockVersion: 0,
      publishedAt: null,
      importId,
      createdBy: actor,
      updatedBy: actor,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      history: [],
    };
    event(rate, importId ? 'IMPORTED' : 'CREATED');
    rates.set(id, rate);
    return rate;
  };
  const invalid = (input: Record<string, unknown>) =>
    !/^\d{1,6}(\.\d{1,2})?$/.test(String(input.priceInrPerKg)) ||
    Number(input.priceInrPerKg) <= 0
      ? 'REFERENCE_RATE_PRICE'
      : String(input.validUntil) < String(input.validFrom)
        ? 'REFERENCE_RATE_DATES'
        : null;
  let imported = false;

  const server = createServer(async (req, res) => {
    const json = (status: number, payload: object) =>
      res
        .writeHead(status, { 'content-type': 'application/json' })
        .end(JSON.stringify(payload));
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
        ...actor,
        email: 'fixture@example.invalid',
        permissions: ['dashboard:read'],
      });
    const url = new URL(req.url ?? '/', adminOrigin);
    const path = url.pathname.replace(/^\/v1\/admin\/reference-rates/, '');
    if (path === url.pathname) return json(404, {});
    if (options.forbidden)
      return json(403, { error_code: 'ADMIN_PERMISSION_REQUIRED' });
    if (req.method === 'POST') writes.push(path || '/');

    if (path === '' && req.method === 'GET') {
      const q = url.searchParams.get('q')?.toLowerCase();
      const state = url.searchParams.get('state');
      const importId = url.searchParams.get('importId');
      const items = [...rates.values()]
        .filter(
          (r) =>
            (!q ||
              `${r.gradeCode} ${r.lotCode ?? ''} ${r.sourceName}`
                .toLowerCase()
                .includes(q)) &&
            (!state || stateOf(r) === state) &&
            (!importId || r.importId === importId),
        )
        .map(view);
      return json(200, {
        page: 1,
        limit: 50,
        total: items.length,
        pages: 1,
        today: day(0),
        items,
      });
    }
    if (path === '/options')
      return json(200, {
        teaTypes: [],
        sources: rates.size ? [source] : [],
      });
    if (path === '' && req.method === 'POST') {
      const input = await body(req);
      const problem = invalid(input);
      if (problem) return json(422, { error_code: problem });
      return json(201, { id: make(input, null).id });
    }
    if (path === '/imports' && req.method === 'POST') {
      const input = (await body(req)) as { csv: string; dryRun: boolean };
      const [header, ...lines] = input.csv.split(/\r?\n/).filter(Boolean);
      if (!header?.startsWith('source_name,'))
        return json(422, { error_code: 'REFERENCE_IMPORT_HEADER' });
      if (!input.dryRun && imported)
        return json(409, { error_code: 'REFERENCE_IMPORT_DUPLICATE' });
      const keys = header.split(',');
      const parsed = lines.map((line, i) => {
        const values = line.split(',');
        const row = Object.fromEntries(keys.map((k, j) => [k, values[j]]));
        return { line: i + 2, row };
      });
      const errors = parsed
        .filter(({ row }) => !(Number(row.price_inr_per_kg) > 0))
        .map(({ line }) => ({
          line,
          field: 'price_inr_per_kg',
          message: 'Enter a price above ₹0.',
        }));
      const importId = '11111111-1111-4111-8111-111111111111';
      if (!input.dryRun && !errors.length) {
        imported = true;
        for (const { row } of parsed)
          make(
            {
              sourceName: row.source_name,
              sourceUrl: row.source_url,
              lotCode: row.lot_code || null,
              gradeCode: row.grade_code,
              priceInrPerKg: row.price_inr_per_kg,
              quantityKg: row.quantity_kg || null,
              observedOn: row.observed_on,
              validFrom: row.valid_from,
              validUntil: row.valid_until,
            },
            importId,
          );
      }
      return json(200, {
        dryRun: input.dryRun,
        committed: !input.dryRun && !errors.length,
        importId: !input.dryRun && !errors.length ? importId : null,
        rowCount: parsed.length,
        newCount: errors.length ? 0 : parsed.length,
        duplicateCount: 0,
        errors,
        rows: errors.length
          ? []
          : parsed.map(({ line, row }) => ({
              line,
              outcome: 'new',
              lotCode: row.lot_code || null,
              gradeCode: row.grade_code,
              priceInrPerKg: row.price_inr_per_kg,
              validUntil: row.valid_until,
            })),
      });
    }
    const batch = path.match(/^\/imports\/([0-9a-f-]{36})\/publish$/);
    if (batch && req.method === 'POST') {
      let published = 0;
      for (const rate of rates.values())
        if (rate.importId === batch[1] && rate.status === 'DRAFT') {
          rate.status = 'PUBLISHED';
          rate.publishedAt = new Date().toISOString();
          rate.lockVersion++;
          event(rate, 'PUBLISHED');
          published++;
        }
      return json(200, { published, skippedExpired: 0 });
    }
    const match = path.match(/^\/([0-9a-f-]{36})(?:\/(\w+))?$/);
    const rate = match && rates.get(match[1]!);
    if (!rate) return json(404, { error_code: 'REFERENCE_RATE_NOT_FOUND' });
    if (!match[2] && req.method === 'GET') return json(200, view(rate));
    const input = await body(req);
    if (input.lockVersion !== rate.lockVersion)
      return json(409, { error_code: 'REFERENCE_RATE_CONFLICT' });
    if (match[2] === 'edit') {
      const problem = invalid(input);
      if (problem) return json(422, { error_code: problem });
      const changes: Record<string, [unknown, unknown]> = {};
      const next: Record<string, unknown> = {
        ...input,
        priceInrPerKg: Number(input.priceInrPerKg).toFixed(2),
      };
      for (const key of ['priceInrPerKg', 'qualityNote', 'validUntil'])
        if (rate[key] !== next[key]) changes[key] = [rate[key], next[key]];
      Object.assign(rate, {
        priceInrPerKg: next.priceInrPerKg,
        qualityNote: input.qualityNote,
        validUntil: input.validUntil,
      });
      rate.lockVersion++;
      event(rate, 'UPDATED', changes);
      return json(200, { id: rate.id });
    }
    const moves: Record<string, [Rate['status'], string]> = {
      publish: ['PUBLISHED', 'PUBLISHED'],
      unpublish: ['DRAFT', 'UNPUBLISHED'],
      archive: ['ARCHIVED', 'ARCHIVED'],
      restore: ['DRAFT', 'RESTORED'],
    };
    const move = moves[match[2] ?? ''];
    if (!move) return json(404, {});
    rate.status = move[0];
    rate.publishedAt =
      move[0] === 'PUBLISHED' ? new Date().toISOString() : null;
    rate.lockVersion++;
    event(rate, move[1]);
    return json(200, { id: rate.id });
  });
  return { server, rates, writes };
}

async function withApi(
  api: ReturnType<typeof fakeApi>,
  run: () => Promise<void>,
) {
  await new Promise<void>((resolve, reject) => {
    api.server.once('error', reject).listen(adminApiPort, '127.0.0.1', resolve);
  });
  try {
    await run();
  } finally {
    await new Promise<void>((resolve) => {
      api.server.close(() => resolve());
      api.server.closeAllConnections();
    });
  }
}

async function signIn(page: Page, path: string) {
  await page.goto(path);
  await expect(page).toHaveURL(/\/login$/);
  await page.getByLabel('Email address').fill('fixture@example.invalid');
  await page.getByLabel('Password').fill('Synthetic editor credential');
  await page.getByRole('button', { name: 'Sign in to operations' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(
    page.getByRole('heading', { name: /^Good to see you/ }),
  ).toBeVisible();
}

test('admin adds, validates, publishes, edits and archives a reference rate with history', async ({
  page,
}) => {
  const api = fakeApi();
  await withApi(api, async () => {
    await signIn(page, '/reference-rates');
    const sections = page.getByText('Sections', { exact: true });
    if (await sections.isVisible()) await sections.click();
    await page
      .getByRole('link', { name: 'Wholesale reference rates', exact: true })
      .click();
    await expect(
      page.getByText('No reference rates yet', { exact: true }),
    ).toBeVisible();

    await page.getByRole('link', { name: 'Add a rate' }).click();
    await page.getByLabel('Source name').fill(source.name);
    await page.getByLabel('Source address').fill(source.url);
    await page.getByLabel('Lot or SKU at the source (optional)').fill('FX01');
    await page.getByLabel('Grade code').fill('bop');
    await page.getByLabel('Grade name (optional)').fill('Broken Orange Pekoe');
    await page.getByLabel('Valid from').fill(day(0));
    await page.getByLabel('Valid until').fill(day(5));
    // Invalid input is rejected by the API and explained, nothing saved.
    await page.getByLabel('Price, ₹ per kg').fill('0');
    await page.getByRole('button', { name: 'Save as draft' }).click();
    await expect(
      page.getByText(
        'Enter a price per kg above ₹0 with at most two decimals.',
      ),
    ).toBeVisible();
    expect(api.rates.size).toBe(0);

    await page.getByLabel('Source name').fill(source.name);
    await page.getByLabel('Source address').fill(source.url);
    await page.getByLabel('Lot or SKU at the source (optional)').fill('FX01');
    await page.getByLabel('Grade code').fill('bop');
    await page.getByLabel('Valid from').fill(day(0));
    await page.getByLabel('Valid until').fill(day(5));
    await page.getByLabel('Price, ₹ per kg').fill('245.50');
    await page.getByRole('button', { name: 'Save as draft' }).click();
    await expect(
      page.getByRole('heading', { name: 'BOP · ₹245.5/kg' }),
    ).toBeVisible();
    await expect(page.getByText('Not visible to the public.')).toBeVisible();

    // Publishing needs an explicit confirmation.
    await page.getByRole('button', { name: 'Publish', exact: true }).click();
    expect(api.writes.filter((w) => w.endsWith('/publish'))).toHaveLength(0);
    await page
      .getByLabel('I checked the price, grade and dates against the source')
      .check();
    await page.getByRole('button', { name: 'Publish', exact: true }).click();
    await expect(
      page.getByText('Published. The public board now shows this rate.'),
    ).toBeVisible();
    await expect(
      page.getByText('Shown on the public rate board and homepage.'),
    ).toBeVisible();

    await page.getByLabel('Price, ₹ per kg').fill('251');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('Saved.', { exact: true })).toBeVisible();
    const history = page.getByRole('region', { name: 'Change history' });
    await expect(history.getByText('Edited')).toBeVisible();
    await expect(
      history.getByText('priceInrPerKg: 245.50 → 251.00'),
    ).toBeVisible();
    await expect(history.getByText('Published')).toBeVisible();
    await expect(history.getByText('Created')).toBeVisible();
    await capture(page, 'reference-rate-detail');

    await page.getByLabel('Hide this rate everywhere').check();
    await page.getByRole('button', { name: 'Archive' }).click();
    await expect(
      page.getByText('Archived. The rate is hidden everywhere.'),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Restore as draft' }),
    ).toBeVisible();

    await page.getByRole('link', { name: 'Back to reference rates' }).click();
    await page.getByLabel('Status').selectOption('ARCHIVED');
    await page.getByRole('button', { name: 'Apply filters' }).click();
    await expect(page.getByRole('link', { name: /BOP · FX01/ })).toBeVisible();
    await capture(page, 'reference-rate-list');
    for (const width of [320, 360, 375, 390, 430, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 850 });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true);
    }
  });
});

test('admin checks a CSV, sees row errors, imports drafts once and publishes the batch', async ({
  page,
}) => {
  const api = fakeApi();
  const header =
    'source_name,source_url,lot_code,tea_type,grade_code,grade_name,price_inr_per_kg,quantity_kg,quality_note,observed_on,valid_from,valid_until,editorial_note';
  const row = (lot: string, price: string) =>
    `${source.name},${source.url},${lot},,BP,,${price},120,,${day(0)},${day(0)},${day(6)},`;
  await withApi(api, async () => {
    await signIn(page, '/reference-rates/import');
    await page.goto('/reference-rates/import');
    // The import form is a client component: wait until it is interactive.
    await page.waitForLoadState('networkidle');
    const csv = page.getByLabel('Or paste CSV rows');
    await csv.fill(`${header}\n${row('FX10', '210')}\n${row('FX11', 'abc')}`);
    await page.getByRole('button', { name: 'Check file' }).click();
    await expect(
      page.getByRole('heading', { name: 'Fix 1 problem before importing' }),
    ).toBeVisible();
    await expect(page.getByText('Enter a price above ₹0.')).toBeVisible();
    await expect(
      page.getByRole('button', { name: /Import \d+ new/ }),
    ).toHaveCount(0);

    await page
      .getByLabel('Or paste CSV rows')
      .fill(`${header}\n${row('FX10', '210')}\n${row('FX11', '198.25')}`);
    await page.getByRole('button', { name: 'Check file' }).click();
    await expect(
      page.getByRole('heading', {
        name: 'Check complete. Nothing has been saved yet.',
      }),
    ).toBeVisible();
    expect(api.rates.size).toBe(0);
    await capture(page, 'reference-rate-import-check');
    await page
      .getByRole('button', { name: 'Import 2 new rates as drafts' })
      .click();
    await expect(
      page.getByRole('heading', { name: 'Imported 2 draft rates' }),
    ).toBeVisible();
    expect(api.rates.size).toBe(2);

    // Re-submitting the same file is refused by the API.
    await page.getByRole('button', { name: 'Check file' }).click();
    await expect(
      page.getByRole('heading', { name: /Check complete/ }),
    ).toBeVisible();
    await page
      .getByRole('button', { name: 'Import 2 new rates as drafts' })
      .click();
    await expect(
      page.getByText('This exact file was already imported.'),
    ).toBeVisible();
    expect(api.rates.size).toBe(2);

    await page.goto(
      '/reference-rates?importId=11111111-1111-4111-8111-111111111111',
    );
    await page
      .getByLabel('I checked these 2 drafts against the source')
      .check();
    await page.getByRole('button', { name: 'Publish batch' }).click();
    await expect(page.getByText('Published 2 rates.')).toBeVisible();
    expect([...api.rates.values()].every((r) => r.status === 'PUBLISHED')).toBe(
      true,
    );
  });
});

test('a signed-in operator without reference-rate access is turned away', async ({
  page,
}) => {
  const api = fakeApi({ forbidden: true });
  await withApi(api, async () => {
    await signIn(page, '/reference-rates');
    await page.goto('/reference-rates');
    await expect(page).toHaveURL(/\/unauthorized$/);
    await expect(page.getByRole('link', { name: 'Add a rate' })).toHaveCount(0);
    await page.goto('/reference-rates/new');
    await expect(page).toHaveURL(/\/unauthorized$/);
    expect(api.writes).toHaveLength(0);
  });
});
