import { expect, test } from '@playwright/test';
import { createServer } from 'node:http';
import { resolve } from 'node:path';

// S70: a populated, synthetic rate manager for visual and formatting checks.
// The fixture upstream serves read-only data; nothing is written anywhere.
test.use({ actionTimeout: 10_000 });

test('Studio rate manager shows populated rates with readable formatting and filters', async ({
  page,
  context,
}) => {
  const id = '6a0f7e8c-5d2b-4c1a-9e3f-0b1c2d3e4f50';
  const studio = `/v1/studio/organizations/${id}`;
  const origin = 'http://127.0.0.1:3100';
  const types = [
    { id: '8291ad4f-f8d7-48a2-b76e-46015ee055e7', name: 'Assam black tea' },
    { id: '1c7e1c2a-3b4d-4e5f-8a9b-0c1d2e3f4a5b', name: 'Assam green tea' },
  ];
  const grades = [
    { id: '2b8f2d3b-4c5e-4f60-9b0c-1d2e3f4a5b6c', name: 'BOP' },
    { id: '3c9a3e4c-5d6f-4071-8c1d-2e3f4a5b6c7d', name: 'FTGFOP1' },
  ];
  const base = {
    organizationId: id,
    productId: null,
    currency: 'INR',
    notes: null,
    lastConfirmedAt: null,
    createdAt: '2026-11-20T08:00:00Z',
    updatedAt: '2026-11-28T08:00:00Z',
    canEdit: false,
    canSubmit: false,
    canWithdraw: false,
    canArchive: false,
    canRevise: false,
    canUnpublish: false,
    reviewerReason: null,
    currentApproved: null,
  };
  const longSku = 'FIXTURE-BOP-2026-SECOND-FLUSH-EXPORT-CARTON-25KG-LOT-0001';
  const rates = [
    {
      ...base,
      id: 'aa000001-0000-4000-8000-000000000001',
      teaTypeId: types[0]!.id,
      gradeId: grades[0]!.id,
      sku: longSku,
      priceInrPerKg: '245.5000',
      minimumQuantity: '2',
      minimumUnit: 'TONNE',
      validFrom: '2026-11-28',
      validUntil: '2027-03-31',
      status: 'DRAFT',
      canEdit: true,
      canSubmit: true,
      canArchive: true,
    },
    {
      ...base,
      id: 'aa000001-0000-4000-8000-000000000002',
      teaTypeId: types[1]!.id,
      gradeId: null,
      sku: null,
      priceInrPerKg: null,
      minimumQuantity: '50',
      minimumUnit: 'KG',
      validFrom: '2026-11-25',
      validUntil: '2027-01-31',
      status: 'IN_REVIEW',
      lastConfirmedAt: '2026-11-28T10:00:00Z',
      canWithdraw: true,
    },
    {
      ...base,
      id: 'aa000001-0000-4000-8000-000000000003',
      teaTypeId: types[0]!.id,
      gradeId: grades[1]!.id,
      sku: 'FIX-FTGFOP1',
      priceInrPerKg: '612.0000',
      minimumQuantity: '100',
      minimumUnit: 'KG',
      validFrom: '2026-11-01',
      validUntil: '2027-02-28',
      status: 'APPROVED',
      canRevise: true,
      canUnpublish: true,
    },
    {
      ...base,
      id: 'aa000001-0000-4000-8000-000000000004',
      teaTypeId: types[0]!.id,
      gradeId: grades[0]!.id,
      sku: 'FIX-BOP-OLD',
      priceInrPerKg: '198.0000',
      minimumQuantity: '500',
      minimumUnit: 'KG',
      validFrom: '2026-06-01',
      validUntil: '2026-09-30',
      status: 'EXPIRED',
    },
    {
      ...base,
      id: 'aa000001-0000-4000-8000-000000000005',
      teaTypeId: types[1]!.id,
      gradeId: null,
      sku: 'FIX-GREEN-CR',
      priceInrPerKg: '410.0000',
      minimumQuantity: '25.125',
      minimumUnit: 'KG',
      validFrom: '2026-11-28',
      validUntil: '2027-04-30',
      status: 'CHANGES_REQUESTED',
      reviewerReason: 'Confirm the minimum quantity for the green tea.',
      canEdit: true,
    },
  ];
  const server = createServer((req, res) => {
    const json = (status: number, body: unknown) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    if (req.url === '/v1/taxonomy')
      return json(200, { teaTypes: types, grades });
    if (req.headers.cookie !== 'atm_sid=rate-visual')
      return json(401, { error_code: 'AUTH_REQUIRED' });
    if (req.url === '/v1/auth/csrf') return json(200, { csrfToken: 'x' });
    if (req.url === studio)
      return json(200, {
        id,
        status: 'APPROVED',
        role: 'OWNER',
        publicName: 'Fixture Rate Estate',
      });
    if (req.url === `${studio}/products`) return json(200, []);
    if (req.url === `${studio}/rates` && req.method === 'GET')
      return json(200, rates);
    return json(404, {});
  });
  await new Promise<void>((done, reject) => {
    server.once('error', reject).listen(4100, '127.0.0.1', done);
  });
  try {
    await context.addCookies([
      { url: origin, name: 'atm_sid', value: 'rate-visual', httpOnly: true },
    ]);
    await page.goto(`/studio/${id}/rates`);
    const cards = page.getByRole('article');
    await expect(cards).toHaveCount(5);
    // Price, unit, validity and status formatting.
    await expect(
      page.getByText(/₹245\.5000 per kg · MOQ 2 tonnes/),
    ).toBeVisible();
    await expect(page.getByText(/Request price · MOQ 50 kg/)).toBeVisible();
    await expect(
      page.getByText('Valid 2026-06-01 through 2026-09-30'),
    ).toBeVisible();
    await expect(page.getByText(`SKU ${longSku}`)).toBeVisible();
    await expect(
      page.getByText(/Confirm the minimum quantity for the green tea/),
    ).toBeVisible();
    // Long SKUs wrap inside their card instead of widening the page.
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    await page.screenshot({
      path: resolve(
        __dirname,
        `../../../tmp/s70/final/studio/rates-populated-${test.info().project.name}.png`,
      ),
      fullPage: true,
    });
    // Search by SKU and filter by status.
    await page.getByLabel('Search rates').fill('ftgfop1');
    await expect(cards).toHaveCount(1);
    await page.getByLabel('Search rates').fill('');
    await page.getByRole('button', { name: /^Expired or archived/ }).click();
    await expect(cards).toHaveCount(1);
    await expect(cards.first()).toContainText('Expired');
    // Keyboard: the editor fields are reachable and aligned.
    await page.getByRole('button', { name: /^All/ }).click();
    await page.getByLabel('Minimum quantity').focus();
    await page.keyboard.press('Tab');
    await expect(page.locator('select[name="minimumUnit"]')).toBeFocused();
    const [qty, unit] = await Promise.all([
      page.getByLabel('Minimum quantity').boundingBox(),
      page.locator('select[name="minimumUnit"]').boundingBox(),
    ]);
    expect(Math.abs((qty?.y ?? 0) - (unit?.y ?? 0))).toBeLessThanOrEqual(1);
  } finally {
    await new Promise((done) => server.close(done));
  }
});
