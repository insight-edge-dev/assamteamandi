import { expect, test } from '@playwright/test';
import { createServer } from 'node:http';
import { adminApiKey, adminApiPort, adminOrigin } from './admin-fixture';
import { capture } from './capture';

test('administrator reviews protected verification evidence and records a revocation', async ({
  page,
}) => {
  const id = '03bcbd2a-87e3-42cd-9cae-8a08aa908ff2';
  const path = `/v1/admin/verifications/${id}`;
  const token = 'verification-fixture-session';
  const evidence = [
    {
      id: 'd6bf46ab-acc2-4d64-a6c3-fd299a093d33',
      originalFileName: 'identity.pdf',
      kind: 'BUSINESS_IDENTITY',
    },
    {
      id: 'e7bb66ab-acc2-4d64-a6c3-fd299a093d33',
      originalFileName: 'authority.pdf',
      kind: 'REPRESENTATIVE_AUTHORITY',
    },
  ].map((item) => ({
    ...item,
    mimeType: 'application/pdf',
    byteSize: 100,
    scanStatus: 'ACCEPTED',
  }));
  let status = 'IN_REVIEW';
  let revocationReason = '';
  const server = createServer((req, res) => {
    function json(code: number, body: object) {
      res.writeHead(code, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
    }
    if (
      req.headers.origin !== adminOrigin ||
      req.headers['x-admin-api-key'] !== adminApiKey
    )
      return json(403, {});
    if (req.url === '/v1/admin/auth/status') return json(200, { ready: true });
    if (req.url === '/v1/admin/auth/login')
      return json(200, {
        accessToken: token,
        expiresAt: new Date(Date.now() + 60000).toISOString(),
      });
    if (req.headers.authorization !== `Bearer ${token}`) return json(401, {});
    if (req.url === '/v1/admin/me')
      return json(200, {
        id: 'fixture',
        fullName: 'Fixture Reviewer',
        email: 'fixture@example.invalid',
        permissions: ['dashboard:read'],
      });
    const row = {
      id,
      status,
      revocationReason,
      company: 'Fixture Tea Estate',
      version: 2,
      submittedAt: '2026-11-28T12:00:00.000Z',
      publicationStatus: 'APPROVED',
    };
    if (req.url?.startsWith('/v1/admin/verifications?'))
      return json(200, { page: 1, total: 21, items: [row] });
    if (req.url === path)
      return json(200, {
        ...row,
        evidence,
        ownerName: 'Fixture Owner',
        ownerEmail: 'owner@example.invalid',
        approvalAvailable: status === 'IN_REVIEW',
        canRevoke: status === 'VERIFIED',
        history: [row],
      });
    if (req.url === `${path}/evidence/${evidence[0]?.id}`) {
      res
        .writeHead(200, { 'content-type': 'application/octet-stream' })
        .end('fixture');
      return;
    }
    if (req.url === `${path}/decision`) {
      let input = '';
      req.setEncoding('utf8').on('data', (chunk: string) => {
        input += chunk;
      });
      req.on('end', () => {
        const body = JSON.parse(input) as {
          version: number;
          confirmed: boolean;
          decision: string;
          reviewedEvidenceIds: string[];
          reason: string;
        };
        if (!body.confirmed || body.version !== 2) return json(409, {});
        if (
          body.decision === 'APPROVED' &&
          evidence.every((item) => body.reviewedEvidenceIds.includes(item.id))
        )
          status = 'VERIFIED';
        else if (body.decision === 'REVOKED' && body.reason) {
          status = 'REVOKED';
          revocationReason = body.reason;
        } else return json(422, { error_code: 'REVIEW_REASON_REQUIRED' });
        res.writeHead(204).end();
      });
      return;
    }
    return json(404, {});
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject).listen(adminApiPort, '127.0.0.1', resolve);
  });
  try {
    await page.goto('/verifications');
    await expect(page).toHaveURL(/\/login$/);
    await page.getByLabel('Email address').fill('fixture@example.invalid');
    await page.getByLabel('Password').fill('Synthetic reviewer credential');
    await page.getByRole('button', { name: 'Sign in to operations' }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    // Wait for the dashboard to render before probing the mobile menu.
    await expect(
      page.getByRole('heading', { name: /^Good to see you/ }),
    ).toBeVisible();
    const sections = page.getByText('Sections', { exact: true });
    if (await sections.isVisible()) await sections.click();
    await page.getByRole('link', { name: 'Business verification' }).click();
    await page
      .getByLabel('Company', { exact: true })
      .fill('Fixture Tea Estate');
    await page.getByRole('button', { name: 'Apply filters' }).click();
    await expect(page).toHaveURL(/company=Fixture\+Tea\+Estate/);
    await expect(page.getByRole('link', { name: 'Next' })).toHaveAttribute(
      'href',
      /page=2/,
    );
    await page.getByRole('link', { name: 'Fixture Tea Estate' }).click();
    await expect(page.getByText(/Fixture Owner/)).toBeVisible();
    await capture(page, 'verification-detail');
    const preview = await page.request.get(
      `/verifications/${id}/evidence/${evidence[0]?.id}`,
    );
    expect(preview.status()).toBe(200);
    expect(preview.headers()['content-disposition']).toContain('attachment');
    await page.getByLabel(/I reviewed identity.pdf/).check();
    await page.getByLabel(/I reviewed authority.pdf/).check();
    await page.getByLabel('I confirm the selected decision').check();
    await page.getByRole('button', { name: 'Approve verification' }).click();
    await expect(
      page.getByRole('button', { name: 'Revoke verification' }),
    ).toBeVisible();
    await page.getByLabel(/Reason for/).fill('Evidence no longer applies.');
    await page.getByLabel('I confirm the selected decision').check();
    await page.getByRole('button', { name: 'Revoke verification' }).click();
    await page
      .getByRole('dialog', { name: 'Revoke business verification?' })
      .getByRole('button', { name: 'Confirm revocation' })
      .click();
    await expect(page.getByText('Evidence no longer applies.')).toBeVisible();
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
