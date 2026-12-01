import { expect, test } from '@playwright/test';

test('Studio keeps live media visible and submits a corrected upload for review', async ({
  page,
}) => {
  const organization = '295fb1e2-2709-44ab-acdd-2c254dd87221';
  const studioPath = `/studio/organizations/${organization}`;
  const gallery = {
    category: 'GALLERY',
    byteSize: 2048,
    mimeType: 'image/png',
    altText: 'Tea packing area',
    sortOrder: 0,
    isPrimary: false,
    reviewReason: null,
  };
  const corrected = {
    ...gallery,
    id: 'new-file',
    originalFileName: 'corrected.png',
    status: 'DRAFT',
  };
  const assets = [
    {
      ...gallery,
      id: 'live-file',
      originalFileName: 'live.png',
      status: 'APPROVED',
      removalRequested: true,
    },
    {
      ...gallery,
      id: 'old-file',
      originalFileName: 'previous.png',
      status: 'CHANGES_REQUESTED',
      reviewReason: 'Improve the lighting.',
    },
    corrected,
    {
      ...gallery,
      id: 'rejected-file',
      originalFileName: 'rejected.png',
      status: 'REJECTED',
      reviewStatus: 'REJECTED',
      reviewReason: 'Use a photo you have rights to publish.',
    },
  ];
  await page.route('**/api/account/**', async (route) => {
    const path = new URL(route.request().url()).pathname.replace(
      '/api/account',
      '',
    );
    if (path === studioPath)
      return route.fulfill({ json: { status: 'APPROVED' } });
    if (path === `${studioPath}/products`) return route.fulfill({ json: [] });
    if (path === `${studioPath}/media`) return route.fulfill({ json: assets });
    if (path === '/auth/csrf')
      return route.fulfill({ json: { csrfToken: 'fixture-csrf' } });
    if (path === `${studioPath}/media/new-file/submit`) {
      expect(route.request().method()).toBe('POST');
      expect(route.request().headers()['x-csrf-token']).toBe('fixture-csrf');
      corrected.status = 'IN_REVIEW';
      return route.fulfill({ json: corrected });
    }
    return route.fulfill({ status: 404, json: {} });
  });

  await page.goto(`/studio/${organization}/media`);
  await expect(page.getByText(/approved.*removal requested/i)).toBeVisible();
  await expect(page.getByText('Improve the lighting.')).toBeVisible();
  await expect(
    page.getByText('Use a photo you have rights to publish.'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Submit media for review' }).click();
  await expect(page.getByText('Media submitted for review.')).toBeVisible();
  await expect(page.getByText('IN REVIEW', { exact: false })).toBeVisible();
  await expect(page.getByText(/approved.*removal requested/i)).toBeVisible();
});
