import { expect, test } from '@playwright/test';

test('Studio shows the review reason and returns to pending after resubmission', async ({
  page,
}) => {
  const id = '207ed646-fe22-4280-b6e8-192efd93f391';
  const profile = {
    id,
    publicName: 'Fixture Manufacturer',
    status: 'DRAFT',
    role: 'OWNER',
    initialReview: {
      status: 'CHANGES_REQUESTED',
      reason: 'Please update the representative filing.',
    },
  };
  await page.route('**/api/account/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/auth/csrf'))
      return route.fulfill({ json: { csrfToken: 'fixture' } });
    if (path.endsWith('/submit')) {
      expect(route.request().headers()['x-csrf-token']).toBe('fixture');
      return route.fulfill({ json: { organizationStatus: 'IN_REVIEW' } });
    }
    if (path.endsWith('/evidence')) return route.fulfill({ json: [] });
    return route.fulfill({ json: profile });
  });
  await page.goto(`/studio/${id}/evidence`);
  await expect(
    page.getByText('Changes requested', { exact: true }),
  ).toBeVisible();
  await expect(page.getByText(profile.initialReview.reason)).toBeVisible();
  await page.getByRole('button', { name: 'Submit company for review' }).click();
  await expect(page.getByText('Pending review', { exact: true })).toBeVisible();
  await expect(page.getByText(profile.initialReview.reason)).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Submit company for review' }),
  ).toHaveCount(0);
});
