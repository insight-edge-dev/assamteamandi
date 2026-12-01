import { expect, test } from '@playwright/test';
import { createServer } from 'node:http';

test.use({ actionTimeout: 10_000 });

test('Studio saves a rate, shows reviewer corrections and resubmits beside approved terms', async ({
  page,
  context,
}) => {
  const id = '295fb1e2-2709-44ab-acdd-2c254dd87221';
  const rateId = 'a32a1de0-c690-4a39-99ff-5946822ac576';
  const type = {
    id: '8291ad4f-f8d7-48a2-b76e-46015ee055e7',
    name: 'Assam black tea',
  };
  const productId = 'dfbb5125-18e6-4ba6-8b0c-73a9f43c60d6';
  const studio = `/v1/studio/organizations/${id}`;
  const rates = `${studio}/rates`;
  const origin = 'http://127.0.0.1:3100';
  const csrf = 'rates-fixture-csrf';
  let rate: Record<string, unknown> | null = null;
  let priceSeen: unknown;
  const server = createServer((req, res) => {
    const json = (status: number, body: unknown) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    if (req.url === '/v1/taxonomy')
      return json(200, { teaTypes: [type], grades: [] });
    if (req.headers.cookie !== 'atm_sid=rate-fixture')
      return json(401, { error_code: 'AUTH_REQUIRED' });
    if (req.url === '/v1/auth/csrf') return json(200, { csrfToken: csrf });
    if (req.url === studio)
      return json(200, {
        id,
        status: 'APPROVED',
        role: 'OWNER',
        publicName: 'Fixture Tea Estate',
      });
    if (req.url === `${studio}/products`)
      return json(200, [
        { id: productId, title: 'Fixture orthodox tea', status: 'APPROVED' },
      ]);
    if (req.url === rates && req.method === 'GET')
      return json(200, rate ? [rate] : []);
    if (req.headers.origin !== origin || req.headers['x-csrf-token'] !== csrf)
      return json(403, { error_code: 'CSRF_REJECTED' });
    if (req.url === rates || req.url === `${rates}/${rateId}`) {
      if (req.method === 'DELETE' && rate) {
        rate = {
          ...rate,
          status: 'ARCHIVED',
          canEdit: false,
          canSubmit: false,
          canArchive: false,
        };
        return json(200, rate);
      }
      let input = '';
      req.setEncoding('utf8').on('data', (chunk: string) => {
        input += chunk;
      });
      req.on('end', () => {
        const value = JSON.parse(input) as Record<string, unknown>;
        if (value.minimumQuantity === '0')
          return json(422, { error_code: 'RATE_INVALID_MINIMUM' });
        priceSeen = value.priceInrPerKg;
        rate = {
          ...value,
          id: rateId,
          status: 'DRAFT',
          canEdit: true,
          canSubmit: true,
          canArchive: true,
          canWithdraw: false,
          canUnpublish: Boolean(rate?.currentApproved),
          reviewerReason: null,
          currentApproved: rate?.currentApproved ?? null,
          priceInrPerKg: value.priceInrPerKg || null,
          lastConfirmedAt: null,
        };
        json(req.method === 'POST' ? 201 : 200, rate);
      });
      return;
    }
    if (req.url === `${rates}/${rateId}/submit` && rate) {
      rate = {
        ...rate,
        status: 'IN_REVIEW',
        lastConfirmedAt: '2026-11-28T10:00:00Z',
        canEdit: false,
        canSubmit: false,
        canArchive: false,
        canWithdraw: true,
      };
      return json(200, rate);
    }
    if (req.url === `${rates}/${rateId}/withdraw` && rate) {
      rate = {
        ...rate,
        status: 'DRAFT',
        canEdit: true,
        canSubmit: true,
        canArchive: true,
        canWithdraw: false,
      };
      return json(200, rate);
    }
    if (
      req.url === `${rates}/${rateId}/unpublish` &&
      req.method === 'POST' &&
      rate?.canUnpublish
    ) {
      rate = {
        ...rate,
        status: 'ARCHIVED',
        currentApproved: null,
        canUnpublish: false,
        canWithdraw: false,
      };
      return json(200, rate);
    }
    return json(404, {});
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject).listen(4100, '127.0.0.1', resolve);
  });
  try {
    await context.addCookies([
      { url: origin, name: 'atm_sid', value: 'rate-fixture', httpOnly: true },
    ]);
    await page.goto(`/studio/${id}/rates`);
    await expect(page.getByText('No rate drafts yet.')).toBeVisible();
    await page.locator('select[name="productId"]').selectOption(productId);
    await page.locator('select[name="teaTypeId"]').selectOption(type.id);
    await page.getByLabel('Minimum quantity').fill('0');
    await page.getByLabel('Valid from').fill('2026-11-28');
    await page.getByLabel('Valid until').fill('2035-12-31');
    await page.getByRole('button', { name: 'Save rate draft' }).click();
    await expect(
      page.getByText('Enter a minimum quantity greater than zero.', {
        exact: true,
      }),
    ).toBeVisible();
    await page.getByLabel('Minimum quantity').fill('25.125');
    await page.getByRole('button', { name: 'Save rate draft' }).click();
    await expect(
      page.getByRole('article').getByText(/Request price/),
    ).toBeVisible();
    expect(priceSeen).toBe('');
    await page.getByRole('button', { name: 'Edit draft' }).click();
    await page.locator('input[name="priceInrPerKg"]').fill('125.0123');
    await page.getByRole('button', { name: 'Save rate draft' }).click();
    await expect(
      page.getByRole('article').getByText(/₹125.0123 per kg/),
    ).toBeVisible();
    expect(priceSeen).toBe('125.0123');
    await page.getByRole('button', { name: 'Submit for review' }).click();
    await expect(
      page.getByText('Submitted for review', { exact: true }),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Edit draft' })).toHaveCount(
      0,
    );
    await page.getByRole('button', { name: 'Withdraw submission' }).click();
    await expect(page.getByText('Rate returned to draft.')).toBeVisible();
    page.once('dialog', (dialog) => dialog.accept());
    await page.getByRole('button', { name: 'Archive draft' }).click();
    await expect(page.getByText('Archived', { exact: true })).toBeVisible();
    rate = {
      id: rateId,
      productId,
      teaTypeId: type.id,
      status: 'CHANGES_REQUESTED',
      reviewerReason: 'Clarify the minimum quantity.',
      priceInrPerKg: '125.0123',
      minimumQuantity: '25.125',
      minimumUnit: 'KG',
      validFrom: '2026-11-28',
      validUntil: '2035-12-31',
      canEdit: true,
      canSubmit: false,
      canUnpublish: true,
      currentApproved: {
        priceInrPerKg: '120.0050',
        minimumQuantity: '20.000',
        minimumUnit: 'KG',
        validFrom: '2026-11-28',
        validUntil: '2035-12-31',
        expired: false,
      },
    };
    await page.reload();
    await expect(
      page.getByText('Changes requested', { exact: true }),
    ).toBeVisible();
    await expect(page.getByText(/Clarify the minimum quantity/)).toBeVisible();
    await expect(page.getByText(/Approved terms:.*120\.0050/)).toBeVisible();
    await page.getByRole('button', { name: 'Edit and resubmit' }).click();
    await expect(page.getByLabel('Minimum quantity')).toHaveValue('25.125');
    await page.getByLabel('Minimum quantity').fill('28.125');
    await page.getByRole('button', { name: 'Save rate draft' }).click();
    await page.getByRole('button', { name: 'Submit for review' }).click();
    await expect(
      page.getByText('Submitted for review', { exact: true }),
    ).toBeVisible();
    await expect(page.getByText(/Approved terms:.*120\.0050/)).toBeVisible();
    for (const width of [320, 360, 375, 390, 430, 1440]) {
      await page.setViewportSize({ width, height: 850 });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true);
    }
    const withdrawPath = `/api/account${rates.slice('/v1'.length)}/${rateId}/unpublish`;
    expect((await page.request.get(withdrawPath)).status()).toBe(404);
    expect(
      (
        await page.request.post(withdrawPath, {
          headers: { origin: 'https://foreign.example.invalid' },
          data: {},
        })
      ).status(),
    ).toBe(403);
    const withdrawal = page.waitForResponse(
      (response) => new URL(response.url()).pathname === withdrawPath,
    );
    page.once('dialog', (dialog) => dialog.accept());
    await page.getByRole('button', { name: 'Withdraw approved rate' }).click();
    expect((await withdrawal).status()).toBe(200);
    await expect(page.getByText('Approved rate withdrawn.')).toBeVisible();
    await expect(page.getByText(/Approved terms:/)).toHaveCount(0);
  } finally {
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections();
    });
  }
});
