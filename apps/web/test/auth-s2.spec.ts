import { expect, test } from '@playwright/test';

test('Better Auth email links use the existing forms and keep tokens out of request URLs', async ({
  page,
}) => {
  const token = 'synthetic-link-token-never-issued-by-a-provider';
  const status = {
    emailLinks: true,
    authenticationAvailable: true,
    sessionAvailable: true,
    phoneVerificationAvailable: true,
  };
  await page.route('**/api/account/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/status')) await route.fulfill({ json: status });
    else if (path.endsWith('/context')) await route.fulfill({ json: {} });
    else if (path.endsWith('/csrf'))
      await route.fulfill({ json: { ...status, csrfToken: 'fixture' } });
    else {
      expect(route.request().url()).not.toContain(token);
      expect(route.request().method()).toBe('POST');
      expect(route.request().headers()['x-csrf-token']).toBe('fixture');
      expect(route.request().postDataJSON()).toMatchObject({ token });
      await route.fulfill({ json: { ok: true, message: 'Fixture accepted.' } });
    }
  });
  await page.goto(`/account/verify-email#token=${token}`);
  const confirmation = page.waitForRequest('**/auth/email/confirm-link');
  await page
    .getByRole('button', { name: 'Confirm email', exact: true })
    .click();
  await confirmation;
  await expect(page).toHaveURL(/\/login$/);

  await page.goto(`/account/reset-password#token=${token}`);
  await expect(page).toHaveURL(/\/account\/reset-password$/);
  await expect(page.getByLabel(/six-digit/i)).toHaveCount(0);
  await page
    .getByLabel('Password · at least 12 characters')
    .fill('Synthetic password for browser test');
  const recovery = page.waitForRequest('**/auth/recovery/confirm-link');
  await page.getByRole('button', { name: 'Set new password' }).click();
  expect((await recovery).postDataJSON()).toMatchObject({
    password: 'Synthetic password for browser test',
  });
  await expect(page).toHaveURL(/\/login$/);
});
