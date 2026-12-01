import { expect, test } from '@playwright/test';
import { createServer } from 'node:http';

test('Studio corrects an approved product and keeps the live-listing status during review', async ({
  page,
}) => {
  const organization = '295fb1e2-2709-44ab-acdd-2c254dd87221';
  const studioPath = `/studio/organizations/${organization}`;
  const type = { id: 'fictional-type', name: 'Black Tea' };
  const region = { id: 'fictional-region', name: 'Assam' };
  const server = createServer((req, res) => {
    if (req.url !== '/v1/taxonomy') return res.writeHead(404).end();
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(
      JSON.stringify({
        teaTypes: [type],
        regions: [region],
        grades: [],
        processingMethods: [],
      }),
    );
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject).listen(4100, '127.0.0.1', resolve);
  });
  const product = {
    id: '3debff44-7d19-44a7-ae4e-e0858d0b49f3',
    status: 'APPROVED',
    reviewAction: 'PUBLISH',
    title: 'Assam whole leaf',
    description: 'Small-batch tea.',
    teaTypeId: type.id,
    originId: region.id,
    specifications: { Packaging: 'Pouch' },
    reviewStatus: 'CHANGES_REQUESTED',
    reviewReason: 'Provide the carton size.',
  };
  try {
    await page.route('**/api/account/**', async (route) => {
      const path = new URL(route.request().url()).pathname.replace(
        '/api/account',
        '',
      );
      if (path === studioPath)
        return route.fulfill({
          json: { publicName: 'Fixture Estate', status: 'APPROVED' },
        });
      if (path === `${studioPath}/products`)
        return route.fulfill({ json: [product] });
      if (path === '/auth/csrf')
        return route.fulfill({ json: { csrfToken: 'fixture-product-csrf' } });
      if (
        path === `${studioPath}/products/${product.id}` &&
        route.request().method() === 'PATCH'
      ) {
        expect(route.request().postDataJSON()).toMatchObject({
          specifications: { Packaging: '12-unit carton' },
        });
        product.specifications.Packaging = '12-unit carton';
        product.reviewStatus = 'DRAFT';
        product.reviewReason = '';
        return route.fulfill({ json: product });
      }
      if (path === `${studioPath}/products/${product.id}/submit`) {
        expect(route.request().method()).toBe('POST');
        expect(route.request().headers()['x-csrf-token']).toBe(
          'fixture-product-csrf',
        );
        product.reviewStatus = 'IN_REVIEW';
        return route.fulfill({ json: product });
      }
      return route.fulfill({ status: 404, json: {} });
    });
    await page.goto(`/studio/${organization}/teas`);
    await expect(
      page.getByText('Provide the carton size.', { exact: false }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Edit listing' }).click();
    await page.getByLabel('Packaging', { exact: true }).fill('12-unit carton');
    await page.getByRole('button', { name: 'Save tea draft' }).click();
    await expect(page.getByText('Tea draft saved.')).toBeVisible();
    await page.getByRole('button', { name: 'Submit for review' }).click();
    await expect(
      page.getByText('Submitted for review', { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText('The approved listing remains live.'),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Edit listing' }),
    ).toHaveCount(0);
    for (const width of [320, 360, 375, 390, 430, 1440]) {
      await page.setViewportSize({ width, height: 850 });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true);
    }
  } finally {
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections();
    });
  }
});
