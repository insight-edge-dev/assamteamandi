import { expect, test } from '@playwright/test';
import { createServer } from 'node:http';

test('Studio shows the company suspension without moderator controls or private reasons', async ({
  page,
  context,
}) => {
  const id = '2390d4c6-453c-40f9-9942-210e091392b2';
  const origin = 'http://127.0.0.1:3100';
  const server = createServer((req, res) => {
    const reply = (code: number, data: object) =>
      res
        .writeHead(code, { 'content-type': 'application/json' })
        .end(JSON.stringify(data));
    if (req.url !== `/v1/studio/organizations/${id}`) return reply(404, {});
    if (req.headers.cookie !== 'atm_sid=suspended-fixture')
      return reply(401, {});
    return reply(200, {
      id,
      slug: 'studio-suspension-fixture',
      publicName: 'Fixture manufacturer',
      description: 'Fixture description',
      city: 'Assam',
      status: 'SUSPENDED',
      role: 'OWNER',
      initialReview: { status: 'APPROVED', reason: null },
      capabilities: [],
    });
  });
  await new Promise<void>((resolve, reject) =>
    server.once('error', reject).listen(4100, '127.0.0.1', resolve),
  );
  try {
    await context.addCookies([
      {
        url: origin,
        name: 'atm_sid',
        value: 'suspended-fixture',
        httpOnly: true,
      },
    ]);
    await page.goto(`/studio/${id}`);
    await expect(
      page.getByText('Company suspended.', { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText('Publication approved', { exact: true }),
    ).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: /suspend company|reactivate company/i }),
    ).toHaveCount(0);
    await expect(
      page.getByText(/Administrator|Company status history/),
    ).toHaveCount(0);
  } finally {
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections();
    });
  }
});
