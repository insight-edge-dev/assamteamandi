import { expect, test } from '@playwright/test';
import { createServer } from 'node:http';

test('Knowledge Hub supports public discovery and drops archived articles, metadata and covers', async ({
  page,
  request,
}) => {
  const revision = {
    slug: 'fixture-tea-guide',
    title: 'Fixture tea guide',
    summary: 'A synthetic article summary.',
    category: { slug: 'fixture-category', name: 'Fixture category' },
    cover: { alt: 'Synthetic tea cover', width: 128, height: 128 },
    publishedAt: '2026-11-20T10:30:00.000Z',
    lastReviewedAt: '2026-11-28T11:30:00.000Z',
    author: { name: 'Assam Tea Mandi Editorial Team', kind: 'EDITORIAL_TEAM' },
    tags: [{ slug: 'fixture-tag', name: 'Fixture tag' }],
    blocks: [
      { kind: 'heading', text: 'Fixture section' },
      { kind: 'paragraph', text: '<b>Stored text only</b>' },
    ],
    sources: [
      {
        label: 'Fixture source',
        url: 'https://source.example.invalid/reference',
      },
    ],
    related: [{ slug: 'fixture-related', title: 'Related fixture article' }],
  };
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aTlsAAAAASUVORK5CYII=',
    'base64',
  );
  let state: 'empty' | 'published' | 'archived' = 'empty';
  let cover = true;
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1:4100');
    const json = (code: number, data: object) => {
      res
        .writeHead(code, {
          'content-type': 'application/json',
          'cache-control': 'no-store',
        })
        .end(JSON.stringify(data));
    };
    const published = state === 'published';
    const article = { ...revision, cover: cover ? revision.cover : null };
    const base = '/v1/knowledge/articles';
    if (url.pathname === '/v1/knowledge/sitemap')
      return json(
        200,
        published
          ? [{ slug: article.slug, lastReviewedAt: article.lastReviewedAt }]
          : [],
      );
    if (url.pathname === base) {
      const page = Number(url.searchParams.get('page') ?? 1);
      const allowedQuery =
        !url.searchParams.has('q') || url.searchParams.get('q') === 'Fixture';
      const total = published && allowedQuery ? 2 : 0;
      const { blocks, sources, tags, related, ...card } = article;
      void blocks;
      void sources;
      void tags;
      void related;
      return json(200, {
        items: total
          ? [
              page === 1
                ? card
                : {
                    ...card,
                    slug: 'fixture-page-two',
                    title: 'Fixture page two',
                    cover: null,
                  },
            ]
          : [],
        categories: published ? [article.category] : [],
        tags: published ? article.tags : [],
        page,
        limit: 1,
        total,
        pages: total || 1,
      });
    }
    if (url.pathname === `${base}/${article.slug}` && published)
      return json(200, article);
    if (
      url.pathname === `${base}/${article.slug}/cover` &&
      published &&
      cover
    ) {
      res.writeHead(200, { 'content-type': 'image/png' }).end(png);
      return;
    }
    return json(404, {});
  });
  await new Promise<void>((resolve, reject) =>
    server.once('error', reject).listen(4100, '127.0.0.1', resolve),
  );
  try {
    await page.goto('/learn');
    await expect(
      page.getByRole('heading', { name: 'Tea Knowledge Hub' }),
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'No articles published yet' }),
    ).toBeVisible();
    // Narrow viewports keep the main navigation inside the collapsed Menu.
    const menu = page.getByRole('banner').locator('summary', {
      hasText: 'Menu',
    });
    if (await menu.isVisible()) await menu.click();
    const navigation = page.getByRole('navigation', {
      name: 'Main navigation',
    });
    await expect(
      navigation.getByRole('link', { name: 'Knowledge Hub' }),
    ).toHaveAttribute('href', '/learn');
    expect((await request.get('/learn/private-fixture')).status()).toBe(404);
    expect(await (await request.get('/sitemap.xml')).text()).not.toContain(
      revision.slug,
    );
    state = 'published';
    await page.reload();
    await expect(
      page.getByRole('link', { name: 'Read article: Fixture tea guide' }),
    ).toBeVisible();
    await page.getByLabel('Search articles').fill('Fixture');
    await page
      .getByRole('combobox', { name: 'Category' })
      .selectOption('fixture-category');
    await page
      .getByRole('combobox', { name: 'Tag' })
      .selectOption('fixture-tag');
    await page.getByRole('button', { name: 'Apply filters' }).click();
    await page.getByRole('link', { name: 'Next', exact: true }).click();
    await expect(
      page.getByRole('heading', { name: 'Fixture page two' }),
    ).toBeVisible();
    expect(Object.fromEntries(new URL(page.url()).searchParams)).toMatchObject({
      q: 'Fixture',
      category: 'fixture-category',
      tag: 'fixture-tag',
      page: '2',
    });
    await page.getByRole('link', { name: 'Previous', exact: true }).click();
    await page
      .getByRole('link', { name: 'Read article: Fixture tea guide' })
      .click();
    await expect(
      page.getByRole('heading', { name: revision.title, level: 1 }),
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Fixture section', level: 2 }),
    ).toBeVisible();
    await expect(
      page.getByText('<b>Stored text only</b>', { exact: true }),
    ).toBeVisible();
    await expect(page.locator('article b')).toHaveCount(0);
    await expect(
      page.getByRole('link', { name: 'Fixture source' }),
    ).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(
      page.getByRole('link', { name: 'Related fixture article' }),
    ).toHaveAttribute('href', '/learn/fixture-related');
    await expect(page).toHaveTitle('Fixture tea guide | Assam Tea Mandi');
    const canonical = page.locator('link[rel="canonical"]');
    await expect(canonical).toHaveCount(1);
    await expect(canonical).toHaveAttribute(
      'href',
      /\/learn\/fixture-tea-guide$/,
    );
    await expect(page.locator('meta[property="og:type"]')).toHaveAttribute(
      'content',
      'article',
    );
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      'content',
      revision.summary,
    );
    const jsonLd = await page
      .locator('script[type="application/ld+json"]')
      .textContent();
    expect(JSON.parse(jsonLd ?? '')).toMatchObject({
      '@type': 'Article',
      datePublished: revision.publishedAt,
      author: { '@type': 'Organization', name: revision.author.name },
    });
    // Platform articles carry the editorial team byline (owner decision, S81).
    await expect(
      page
        .locator('article header')
        .getByText('By Assam Tea Mandi Editorial Team'),
    ).toBeVisible();
    await expect(
      page.getByRole('img', { name: revision.cover.alt }),
    ).toBeVisible();
    const coverUrl = `/learn/${revision.slug}/cover`;
    expect((await request.get(coverUrl)).headers()['cache-control']).toBe(
      'no-store',
    );
    for (const width of [320, 360, 375, 390, 430, 1440]) {
      await page.setViewportSize({ width, height: 850 });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
    const sitemap = await request.get('/sitemap.xml');
    expect(sitemap.status()).toBe(200);
    expect(await sitemap.text()).toContain(`/learn/${revision.slug}`);
    cover = false;
    await page.reload();
    await expect(
      page.getByRole('img', { name: revision.cover.alt }),
    ).toHaveCount(0);
    expect((await request.get(coverUrl)).status()).toBe(404);
    state = 'archived';
    expect((await request.get(`/learn/${revision.slug}`)).status()).toBe(404);
    expect(await (await request.get('/sitemap.xml')).text()).not.toContain(
      revision.slug,
    );
  } finally {
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections();
    });
  }
});
