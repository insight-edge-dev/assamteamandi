import { expect, test } from '@playwright/test';

test('Studio keeps active contact status visible alongside a replacement decision', async ({
  page,
}) => {
  const id = '207ed646-fe22-4280-b6e8-192efd93f391';
  await page.route('**/api/account/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    const body = path.endsWith('/contacts')
      ? [
          {
            id: 'phone',
            kind: 'PHONE',
            isActive: true,
            status: 'APPROVED',
            pendingStatus: 'IN_REVIEW',
          },
          {
            id: 'email',
            kind: 'EMAIL',
            isActive: true,
            status: 'APPROVED',
            reviewStatus: 'REJECTED',
            reviewReason: 'Provide the supplier address.',
          },
        ]
      : {
          id,
          publicName: 'Fixture Supplier',
          status: 'APPROVED',
          role: 'OWNER',
        };
    return route.fulfill({ json: body });
  });
  await page.goto(`/studio/${id}/contacts`);
  await expect(page.getByText('Replacement in review')).toBeVisible();
  await expect(page.getByText('Available to buyers')).toHaveCount(2);
  await expect(page.getByText('Replacement rejected')).toBeVisible();
  await expect(page.getByText('Provide the supplier address.')).toBeVisible();
  await expect(page.getByLabel('Replace Phone destination')).toHaveCount(0);
});
