import { expect, test } from '@playwright/test';
import { createServer } from 'node:http';
import type { components } from '@assam/contracts';
import { adminApiKey, adminApiPort, adminOrigin } from './admin-fixture';
import { capture } from './capture';

type Draft = components['schemas']['KnowledgeCreateDto'];

test('Admin creates an editorial draft, previews its content and submits it for review', async ({
  page,
}) => {
  const token = 'knowledge-browser-fixture';
  const id = 'f42bdca4-b13e-4fa3-9bed-12d8bf5918af';
  const category = {
    id: 'ca3f31a1-6718-4200-a5f2-739a947ed03e',
    slug: 'fixtures',
    name: 'Fixture category',
    active: true,
  };
  const tag = {
    ...category,
    id: '37574fe7-8a2b-437c-96ae-4ee694817894',
    slug: 'test-tag',
    name: 'Fixture tag',
  };
  const articles = '/v1/admin/knowledge/articles';
  let saved: Draft | undefined;
  let state = 'DRAFT';
  let reason: string | null = null;
  let lockVersion = 1;
  let filtered = false;
  const now = new Date().toISOString();
  const server = createServer(async (req, res) => {
    const json = (status: number, data: object) => {
      res
        .writeHead(status, { 'content-type': 'application/json' })
        .end(JSON.stringify(data));
    };
    if (
      req.headers.origin !== adminOrigin ||
      req.headers['x-admin-api-key'] !== adminApiKey
    )
      return json(403, {});
    const url = new URL(req.url ?? '/', adminOrigin);
    if (url.pathname === '/v1/admin/auth/status')
      return json(200, { ready: true });
    if (url.pathname === '/v1/admin/auth/login')
      return json(200, {
        accessToken: token,
        expiresAt: new Date(Date.now() + 60000).toISOString(),
      });
    if (req.headers.authorization !== `Bearer ${token}`) return json(401, {});
    if (url.pathname === '/v1/admin/me')
      return json(200, {
        id: 'fixture-editor',
        fullName: 'Fixture Editor',
        email: 'fixture@example.invalid',
        permissions: ['dashboard:read'],
      });
    if (url.pathname === '/v1/admin/knowledge/taxonomy/categories')
      return json(200, [category]);
    if (url.pathname === '/v1/admin/knowledge/taxonomy/tags')
      return json(200, [tag]);
    const input = async () => {
      let body = '';
      for await (const part of req) body += String(part);
      return JSON.parse(body) as Record<string, unknown>;
    };
    if (url.pathname === articles && req.method === 'POST') {
      saved = (await input()) as Draft;
      return json(201, { id });
    }
    const item = {
      id,
      slug: saved?.slug,
      title: saved?.title,
      category,
      status: state,
      publishedVersion: null,
      publishedAt: null,
      lastReviewedAt: null,
    };
    if (url.pathname === articles) {
      filtered =
        url.searchParams.get('q') === 'Fixture' &&
        url.searchParams.get('categoryId') === category.id &&
        url.searchParams.get('status') === 'IN_REVIEW';
      return json(200, {
        items: saved ? [item] : [],
        page: 1,
        total: saved ? 1 : 0,
      });
    }
    if (!saved) return json(404, {});
    const event = {
      version: 1,
      status: state,
      authorId: 'fixture-author',
      submittedAt: state === 'DRAFT' ? null : now,
      submittedById: state === 'DRAFT' ? null : 'fixture-author',
      reviewedAt: reason ? now : null,
      reviewerId: reason ? 'fixture-reviewer' : null,
      reason,
    };
    if (url.pathname === `${articles}/${id}`)
      return json(200, {
        ...item,
        lockVersion,
        current: {
          ...saved,
          ...event,
          category,
          tags: saved.tagIds.length ? [tag] : [],
        },
        published: null,
        history: [event],
        canApprove: true,
        archivedAt: null,
      });
    if (url.pathname === `${articles}/${id}/submit` && req.method === 'POST') {
      const body = await input();
      if (body.lockVersion !== lockVersion || body.version !== 1)
        return json(409, { error_code: 'KNOWLEDGE_CONFLICT' });
      state = 'IN_REVIEW';
      lockVersion++;
      return json(200, { id });
    }
    if (
      url.pathname === `${articles}/${id}/decision` &&
      req.method === 'POST'
    ) {
      const body = await input();
      if (
        body.lockVersion !== lockVersion ||
        body.version !== 1 ||
        body.decision !== 'CHANGES_REQUESTED'
      )
        return json(409, { error_code: 'KNOWLEDGE_CONFLICT' });
      if (!body.reason)
        return json(422, { error_code: 'KNOWLEDGE_REASON_REQUIRED' });
      reason = String(body.reason);
      state = 'CHANGES_REQUESTED';
      lockVersion++;
      return json(200, { id });
    }
    return json(404, {});
  });
  await new Promise<void>((resolve, reject) =>
    server.once('error', reject).listen(adminApiPort, '127.0.0.1', resolve),
  );
  try {
    await page.goto('/knowledge');
    await expect(page).toHaveURL(/\/login$/);
    await page.getByLabel('Email address').fill('fixture@example.invalid');
    await page.getByLabel('Password').fill('Synthetic editorial credential');
    await page.getByRole('button', { name: 'Sign in to operations' }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    // Wait for the dashboard to render before probing the mobile menu.
    await expect(
      page.getByRole('heading', { name: /^Good to see you/ }),
    ).toBeVisible();
    const sections = page.getByText('Sections', { exact: true });
    if (await sections.isVisible()) await sections.click();
    await page
      .getByRole('link', { name: 'Knowledge Hub', exact: true })
      .click();
    await expect(
      page.getByText('No articles match these filters.'),
    ).toBeVisible();
    await page.getByRole('link', { name: 'New article' }).click();
    await page.getByLabel('URL slug').fill('fixture-editorial-draft');
    await page
      .getByLabel('Title', { exact: true })
      .fill('Fixture editorial draft');
    await page
      .getByLabel('Summary', { exact: true })
      .fill('Synthetic CMS preview.');
    await page
      .getByRole('combobox', { name: 'Category', exact: true })
      .selectOption(category.id);
    await page.getByRole('checkbox', { name: tag.name }).check();
    await page
      .getByRole('combobox', { name: 'Block 1 type' })
      .selectOption('heading');
    await page.getByLabel('Block 1 text').fill('Synthetic heading');
    await page.getByRole('button', { name: 'Add content block' }).click();
    await page.getByLabel('Block 2 text').fill('Synthetic text.');
    await page.getByLabel('Source 1 label').fill('Fixture source');
    await page
      .getByLabel('Source 1 URL')
      .fill('https://fixture.example.invalid/reference');
    await page.getByRole('button', { name: 'Save draft' }).click();
    await expect(page).toHaveURL(new RegExp(id));
    expect(saved?.tagIds).toEqual([tag.id]);
    expect(saved?.blocks).toEqual([
      { kind: 'heading', text: 'Synthetic heading' },
      { kind: 'paragraph', text: 'Synthetic text.' },
    ]);
    await page.getByText('Private preview', { exact: true }).click();
    await expect(
      page.getByRole('heading', { name: 'Synthetic heading' }),
    ).toBeVisible();
    await expect(
      page.getByRole('link', { name: 'Fixture source' }),
    ).toHaveAttribute('href', 'https://fixture.example.invalid/reference');
    await page.getByRole('button', { name: 'Submit for review' }).click();
    await expect(page.getByText('In review · Version 1')).toBeVisible();
    await capture(page, 'knowledge-article');
    await page.getByRole('link', { name: 'Back to Knowledge Hub' }).click();
    await page.getByLabel('Search articles').fill('Fixture');
    await page
      .getByRole('combobox', { name: 'Category', exact: true })
      .selectOption(category.id);
    await page
      .getByRole('combobox', { name: 'Status', exact: true })
      .selectOption('IN_REVIEW');
    await page.getByRole('button', { name: 'Apply filters' }).click();
    await expect(page).toHaveURL(/status=IN_REVIEW/);
    await capture(page, 'knowledge-list');
    expect(filtered).toBe(true);
    await page.getByRole('link', { name: 'Fixture editorial draft' }).click();
    const correct = async (feedback?: string) => {
      await page
        .getByRole('combobox', { name: 'Decision', exact: true })
        .selectOption('CHANGES_REQUESTED');
      if (feedback) await page.getByLabel(/Reason \(required/).fill(feedback);
      await page.getByRole('checkbox', { name: 'Confirm decision' }).check();
      await page.getByRole('button', { name: 'Save decision' }).click();
    };
    await correct();
    await expect(
      page.getByText('Enter a reason for corrections or rejection.', {
        exact: true,
      }),
    ).toBeVisible();
    await correct('Check the reference.');
    await expect(
      page.getByText('Review reason: Check the reference.'),
    ).toBeVisible();
    await expect(
      page.getByText(/Reviewed .* by fixture-reviewer/),
    ).toBeVisible();
    for (const width of [320, 360, 375, 390, 430, 1440]) {
      await page.setViewportSize({ width, height: 850 });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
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
