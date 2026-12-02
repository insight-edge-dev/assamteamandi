import { expect, test } from '@playwright/test';
import { createServer } from 'node:http';
import { resolve } from 'node:path';

// S73: a populated, explicitly synthetic Studio workspace for design review.
// The in-test upstream serves read-only fixture data; nothing is written to
// any database and nothing is saved from the editor.
test.use({ actionTimeout: 10_000 });

const id = '7b1d2c3e-4f50-4a6b-8c7d-9e0f1a2b3c4d';
const studio = `/v1/studio/organizations/${id}`;
const origin = 'http://127.0.0.1:3100';
const term = (slug: string, name: string, n: number) => ({
  id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
  slug,
  name,
});
const black = term('black', 'Black tea', 1);
const green = term('green', 'Green tea', 2);
const ctc = term('ctc', 'CTC', 3);
const orthodox = term('orthodox', 'Orthodox', 4);
const bop = term('bop', 'BOP', 5);
const ftgfop = term('ftgfop', 'FTGFOP1', 6);
const dust = term('dust', 'Dust', 7);
const assam = {
  ...term('assam', 'Assam', 8),
  countryCode: 'IN',
  description: '',
  parentId: null,
};
const dibrugarh = {
  ...term('dibrugarh', 'Dibrugarh', 9),
  countryCode: 'IN',
  description: '',
  parentId: assam.id,
};
const manufacturer = term('manufacturer', 'Manufacturer', 10);
const tea = (
  n: number,
  title: string,
  status: string,
  extra: Record<string, unknown> = {},
) => ({
  id: `11111111-0000-4000-8000-${String(n).padStart(12, '0')}`,
  organizationId: id,
  slug: `preview-tea-${n}`,
  title,
  description: 'Synthetic preview listing for design review only.',
  teaTypeId: black.id,
  originId: dibrugarh.id,
  gradeId: bop.id,
  processingMethodId: ctc.id,
  status,
  specifications: { Format: 'Loose leaf', Packaging: '25 kg sack' },
  ...extra,
});
const teas = [
  tea(1, 'Preview Estate Breakfast CTC BOP', 'APPROVED'),
  tea(2, 'Preview Second Flush Orthodox FTGFOP1', 'APPROVED', {
    gradeId: ftgfop.id,
    processingMethodId: orthodox.id,
    specifications: { Format: 'Whole leaf', Packaging: '10 kg carton' },
  }),
  tea(3, 'Preview Quick-Brew CTC Dust', 'IN_REVIEW', { gradeId: dust.id }),
  tea(4, 'Preview Garden Green Orthodox', 'APPROVED', {
    teaTypeId: green.id,
    gradeId: null,
    processingMethodId: orthodox.id,
    reviewAction: 'PUBLISH',
    reviewStatus: 'CHANGES_REQUESTED',
    reviewReason: 'Confirm the packaging size for the revised listing.',
  }),
  tea(5, 'Preview Monsoon Blend CTC BOP', 'DRAFT'),
];
const media = [
  {
    id: '22222222-0000-4000-8000-000000000001',
    category: 'GALLERY',
    productId: null,
    replacesAssetId: null,
    status: 'APPROVED',
    originalFileName: 'withering-shed.jpg',
    mimeType: 'image/jpeg',
    byteSize: 182000,
    width: 1600,
    height: 1000,
    altText: 'Synthetic preview image',
    sortOrder: 0,
    isPrimary: false,
    removalRequested: false,
    createdAt: '2026-11-20T08:00:00Z',
  },
  {
    id: '22222222-0000-4000-8000-000000000002',
    category: 'BROCHURE',
    productId: null,
    replacesAssetId: null,
    status: 'IN_REVIEW',
    originalFileName: 'catalog-2026.pdf',
    mimeType: 'application/pdf',
    byteSize: 820000,
    width: null,
    height: null,
    altText: '',
    sortOrder: 1,
    isPrimary: false,
    removalRequested: false,
    createdAt: '2026-11-25T08:00:00Z',
  },
];
const rate = (n: number, status: string, validUntil: string) => ({
  id: `33333333-0000-4000-8000-${String(n).padStart(12, '0')}`,
  organizationId: id,
  teaTypeId: black.id,
  gradeId: bop.id,
  productId: null,
  sku: `PREVIEW-${n}`,
  priceInrPerKg: '240.0000',
  currency: 'INR',
  minimumQuantity: '500',
  minimumUnit: 'KG',
  notes: null,
  validFrom: '2026-11-01',
  validUntil,
  status,
  lastConfirmedAt: null,
  createdAt: '2026-11-01T08:00:00Z',
  updatedAt: '2026-11-28T08:00:00Z',
  canEdit: status === 'DRAFT',
  canSubmit: status === 'DRAFT',
  canWithdraw: false,
  canArchive: false,
  canRevise: status === 'APPROVED',
  canUnpublish: false,
  reviewerReason: null,
  currentApproved: null,
});
const rates = [
  rate(1, 'APPROVED', '2027-03-31'),
  rate(2, 'IN_REVIEW', '2027-03-31'),
  rate(3, 'DRAFT', '2027-03-31'),
];
const contacts = [
  {
    id: '44444444-0000-4000-8000-000000000001',
    kind: 'WHATSAPP',
    isActive: true,
    status: 'APPROVED',
    configured: true,
    pendingStatus: null,
  },
  {
    id: '44444444-0000-4000-8000-000000000002',
    kind: 'EMAIL',
    isActive: true,
    status: 'APPROVED',
    configured: true,
    pendingStatus: 'IN_REVIEW',
  },
];

test('S73 Studio workspace renders populated overview and catalog', async ({
  page,
  context,
}, testInfo) => {
  const server = createServer((req, res) => {
    const json = (status: number, body: unknown) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    const url = (req.url ?? '').split('?')[0];
    if (url === '/v1/taxonomy')
      return json(200, {
        roles: [manufacturer],
        teaTypes: [black, green],
        processingMethods: [ctc, orthodox],
        grades: [bop, ftgfop, dust],
        regions: [assam, dibrugarh],
      });
    if (req.headers.cookie !== 'atm_sid=s73-visual')
      return json(401, { error_code: 'AUTH_REQUIRED' });
    if (url === '/v1/auth/csrf') return json(200, { csrfToken: 'x' });
    if (url === studio)
      return json(200, {
        id,
        publicName: 'Preview Synthetic Tea Works',
        legalName: 'Preview Synthetic Tea Works (design fixture)',
        slug: 'preview-synthetic-tea-works',
        city: 'Dibrugarh',
        description: 'Synthetic business for S73 design review.',
        capabilities: ['CTC processing', 'Orthodox processing'],
        regionId: dibrugarh.id,
        countryCode: 'IN',
        status: 'APPROVED',
        role: 'OWNER',
      });
    if (url === `${studio}/products`) return json(200, teas);
    if (url === `${studio}/media`) return json(200, media);
    if (url === `${studio}/rates`) return json(200, rates);
    if (url === `${studio}/contacts`) return json(200, contacts);
    if (url === `${studio}/verification`)
      return json(200, { eligible: true, latest: null, evidence: [] });
    if (url === `${studio}/classifications`)
      return json(200, {
        roleIds: [manufacturer.id],
        teaTypeIds: [black.id, green.id],
        processingMethodIds: [ctc.id, orthodox.id],
      });
    return json(404, {});
  });
  await new Promise<void>((done, reject) => {
    server.once('error', reject).listen(4100, '127.0.0.1', done);
  });
  const shot = (name: string) =>
    resolve(
      __dirname,
      `../../../tmp/s73/visual-review/after/${name}-${testInfo.project.name}.png`,
    );
  try {
    if (testInfo.project.name === 'chromium')
      await page.setViewportSize({ width: 1440, height: 900 });
    await context.addCookies([
      { url: origin, name: 'atm_sid', value: 's73-visual', httpOnly: true },
    ]);
    await page.goto(`/studio/${id}/overview`);
    await expect(
      page.getByRole('heading', {
        level: 1,
        name: 'Preview Synthetic Tea Works',
      }),
    ).toBeVisible();
    // Workspace counts come straight from the fixture records.
    const teaRow = page.getByRole('row', { name: /Tea catalog/ });
    await expect(teaRow.getByRole('cell').nth(0)).toHaveText(/5$/);
    await expect(teaRow.getByRole('cell').nth(1)).toHaveText(/3$/);
    await expect(teaRow.getByRole('cell').nth(2)).toHaveText(/1$/);
    await expect(
      page.getByText('Confirm the packaging size for the revised listing.'),
    ).toBeVisible();
    await page.screenshot({ path: shot('studio-overview'), fullPage: true });

    await page.goto(`/studio/${id}/teas`);
    await expect(
      page.getByRole('heading', { name: 'Preview Synthetic Tea Works teas' }),
    ).toBeVisible();
    await expect(
      page.getByText('Preview Second Flush Orthodox FTGFOP1'),
    ).toBeVisible();
    await page.screenshot({ path: shot('studio-catalog'), fullPage: true });
    // Editor with a live private preview; nothing is saved.
    await page.getByLabel('Tea name').fill('Preview Autumn Flush Orthodox');
    await page
      .locator('select[name="teaTypeId"]')
      .selectOption({ label: 'Black tea' });
    await page
      .locator('select[name="originId"]')
      .selectOption({ label: 'Dibrugarh' });
    await page.locator('#tea-editor').scrollIntoViewIfNeeded();
    await expect(page.getByText('Unsaved changes')).toBeVisible();
    await page
      .locator('#tea-editor')
      .screenshot({ path: shot('studio-editor') });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  } finally {
    await new Promise((done) => server.close(done));
  }
});
