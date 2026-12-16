import 'reflect-metadata';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/common/configure-app';
import { AdminAuthService } from '../src/admin/admin-auth.service';
import { publicKnowledgeWhere } from '../src/admin/knowledge.service';
import { createSelfHostedAuth } from '../src/auth/self-hosted/self-hosted-auth';
import type { SelfHostedDelivery } from '../src/auth/self-hosted/live-delivery';
import { DatabaseService } from '../src/database/database.module';
import { MediaStorageRouter } from '../src/studio/media.storage';

describe('Knowledge Hub editorial API', () => {
  const environment = { ...process.env };
  const origin = 'http://localhost:3001';
  const bridge = randomBytes(32).toString('base64');
  const headers = { origin, 'x-admin-api-key': bridge };
  const root = '/v1/admin/knowledge';
  let app: INestApplication;
  let db: DatabaseService['client'];
  let author: string;
  let reviewer: string;
  let reviewerId: string;
  let categoryId: string;
  let tagId: string;

  beforeAll(async () => {
    const url = new URL(process.env.TEST_DATABASE_URL ?? '');
    if (
      process.env.NODE_ENV !== 'test' ||
      process.env.DEPLOYMENT_ENV !== 'test' ||
      url.href !== process.env.DATABASE_URL ||
      url.port !== '5433' ||
      !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
      !/^\/assam_tea_mandi_test_[a-f0-9]{12}$/.test(url.pathname)
    )
      throw new Error('Isolated database required.');
    Object.assign(process.env, {
      ADMIN_BASE_URL: origin,
      ADMIN_API_SHARED_KEY: bridge,
      ADMIN_AUTH_SECRET: randomBytes(32).toString('hex'),
      MARKETPLACE_AUTH_PROVIDER: 'better-auth',
      AUTH_SESSION_SECRET: randomBytes(32).toString('hex'),
      AUTH_TOKEN_ENCRYPTION_KEY: randomBytes(32).toString('base64'),
      WEB_BASE_URL: 'http://localhost:3000',
    });
    app = await NestFactory.create(AppModule, { logger: false });
    configureApp(app, 'http://localhost:3000');
    await app.init();
    db = app.get(DatabaseService).client;
    let confirmation = '';
    const delivery: SelfHostedDelivery = {
      baseURL: 'http://localhost:4000',
      secret: randomBytes(32).toString('hex'),
      otpKey: randomBytes(32),
      email: {
        async sendLink({ link }) {
          confirmation = link;
        },
      },
      sms: {
        async sendVerificationCode() {
          throw new Error('Unexpected SMS delivery.');
        },
      },
    };
    Reflect.set(app.get(AdminAuthService), 'delivery', delivery);
    const identity = await createSelfHostedAuth(db, delivery.email, delivery);
    const password = 'Synthetic Knowledge Hub credential';
    for (const [index, role] of ['Author', 'Reviewer'].entries()) {
      const email = `knowledge-${role.toLowerCase()}@fixture.example`;
      const phoneE164 = index === 0 ? '+919876000090' : '+919876000091';
      const account = await db.appUser.create({
        data: {
          issuer: 'https://knowledge.fixture.example/auth/v1',
          providerSubject: randomUUID(),
          fullName: `Knowledge ${role}`,
          emailNormalized: email,
          phoneE164,
          emailVerifiedAt: new Date(),
          phoneVerifiedAt: new Date(),
          adminAccess: {
            create: {
              grantedBy: 'fixture',
              reason: 'Isolated editorial integration',
            },
          },
        },
      });
      const signed = await identity.api.signUpEmail({
        body: { name: account.fullName, email, password },
      });
      await identity.api.verifyEmail({
        query: { token: new URL(confirmation).searchParams.get('token')! },
      });
      await db.selfHostedUser.update({
        where: { id: signed.user.id },
        data: { appUserId: account.id, phoneE164, phoneVerifiedAt: new Date() },
      });
      const response = await api()
        .post('/v1/admin/auth/login')
        .set(headers)
        .send({ email, password })
        .expect(200);
      if (index === 0) author = response.body.accessToken;
      else {
        reviewer = response.body.accessToken;
        reviewerId = account.id;
      }
    }
    categoryId = (
      await post('/taxonomy/categories', {
        name: 'Editorial fixture category',
        slug: 'editorial-fixture-category',
      }).expect(201)
    ).body.id;
    tagId = (
      await post('/taxonomy/tags', {
        name: 'Fixture tag',
        slug: 'fixture-tag',
      }).expect(201)
    ).body.id;
  });

  afterAll(async () => {
    await app?.close();
    process.env = environment;
  });

  const api = () => request(app.getHttpServer());

  it('serves a real empty public Knowledge Hub before any articles are approved', async () => {
    await api()
      .get('/v1/knowledge/articles')
      .expect(200)
      .expect('Cache-Control', 'no-store')
      .expect(({ body }) =>
        expect(body).toMatchObject({
          items: [],
          total: 0,
          categories: [],
          tags: [],
        }),
      );
  });
  const auth = (token = author) => ({
    ...headers,
    authorization: `Bearer ${token}`,
  });
  const get = (path: string, token?: string) =>
    api().get(`${root}${path}`).set(auth(token));
  const post = (path: string, input: object, token?: string) =>
    api().post(`${root}${path}`).set(auth(token)).send(input);
  const draft = (title = 'Synthetic editorial draft') => ({
    title,
    summary: 'Disposable editorial fixture.',
    categoryId,
    tagIds: [tagId],
    blocks: [
      { kind: 'heading', text: 'Fixture heading' },
      { kind: 'paragraph', text: 'Fixture paragraph.' },
    ],
    sources: [
      {
        label: 'Fixture reference',
        url: 'https://source.example.invalid/reference',
      },
    ],
  });
  const create = async (slug: string) => {
    const { body } = await post('/articles', { ...draft(), slug }).expect(201);
    return `/articles/${body.id}`;
  };
  const versions = async (article: string) => {
    const { body } = await get(article).expect(200);
    return {
      lockVersion: body.lockVersion as number,
      version: body.current.version as number,
    };
  };
  const submit = async (article: string) =>
    post(`${article}/submit`, await versions(article)).expect(200);
  const decide = async (
    article: string,
    decision: string,
    status: number,
    reason?: string,
    token = reviewer,
  ) =>
    post(
      `${article}/decision`,
      { ...(await versions(article)), decision, reason },
      token,
    ).expect(status);

  it('requires an admin session and keeps public article routes private', async () => {
    await api().get(`${root}/articles`).set(headers).expect(401);
    await api().get('/v1/learn/editorial-draft').expect(404);
  });

  it('creates and edits a draft with categories, tags and validated sources without exposing it', async () => {
    const article = await create('private-editorial-fixture');
    const data = await versions(article);
    await post(`${article}/edit`, {
      ...draft('Revised fixture article'),
      lockVersion: data.lockVersion,
    }).expect(200);
    await post(`${article}/edit`, {
      ...draft(),
      lockVersion: data.lockVersion,
    }).expect(409);
    await get(article)
      .expect(200)
      .expect('Cache-Control', 'private, no-store')
      .expect(({ body }) =>
        expect(body).toMatchObject({
          status: 'DRAFT',
          published: null,
          current: {
            version: 1,
            title: 'Revised fixture article',
            category: { id: categoryId },
            tags: [{ id: tagId }],
            sources: [{ url: 'https://source.example.invalid/reference' }],
          },
        }),
      );
    await get('/articles')
      .query({ q: 'REVISED', categoryId, status: 'DRAFT' })
      .expect(200)
      .expect(({ body }) => expect(body.total).toBe(1));
    await get('/articles')
      .query({ q: 'REVISED', page: 2 })
      .expect(200)
      .expect(({ body }) => expect(body.items).toEqual([]));
    await api().get(`${root}${article}`).set(headers).expect(401);
    await api().get('/v1/learn/private-editorial-fixture').expect(404);
    await expect(
      db.knowledgeArticle.count({
        where: { slug: 'private-editorial-fixture', ...publicKnowledgeWhere },
      }),
    ).resolves.toBe(0);
  });

  it('rejects duplicates, executable content, credentialed URLs, invalid covers and incomplete submissions', async () => {
    const slug = 'validation-editorial-fixture';
    await create(slug);
    await post('/articles', { ...draft(), slug }).expect(409);
    await post('/taxonomy/categories', {
      name: 'Duplicate',
      slug: 'editorial-fixture-category',
    }).expect(409);
    await post('/taxonomy/tags', {
      name: 'Duplicate',
      slug: 'fixture-tag',
    }).expect(409);
    await post('/articles', {
      ...draft('<script>alert(1)</script>'),
      slug: 'unsafe-editorial-fixture',
    }).expect(422);
    for (const url of [
      'javascript:alert(1)',
      'https://user:password@source.example.invalid',
      '//source.example.invalid',
      'data:text/html,unsafe',
    ]) {
      await post('/articles', {
        ...draft(),
        slug: 'unsafe-editorial-fixture',
        sources: [{ label: 'Unsafe', url }],
      }).expect(422);
    }
    await post('/articles', {
      ...draft(),
      slug: 'unavailable-cover',
      coverId: randomUUID(),
    }).expect(422);
    const incomplete = (
      await post('/articles', {
        ...draft(),
        slug: 'incomplete-editorial-fixture',
        blocks: [],
        sources: [],
      }).expect(201)
    ).body.id;
    await post(
      `/articles/${incomplete}/submit`,
      await versions(`/articles/${incomplete}`),
    ).expect(422);
  });

  it('requires an independent current grant and publishes exactly one reviewed version under concurrency', async () => {
    const article = await create('reviewed-editorial-fixture');
    await submit(article);
    await decide(article, 'APPROVED', 403, undefined, author);
    await db.adminAccess.update({
      where: { userId: reviewerId },
      data: { revokedAt: new Date() },
    });
    try {
      await get(article, reviewer).expect(403);
      await decide(article, 'APPROVED', 403);
    } finally {
      await db.adminAccess.update({
        where: { userId: reviewerId },
        data: { revokedAt: null },
      });
    }
    const version = await versions(article);
    const results = await Promise.all(
      [1, 2].map(() =>
        post(
          `${article}/decision`,
          { ...version, decision: 'APPROVED' },
          reviewer,
        ),
      ),
    );
    expect(results.map(({ status }) => status).sort()).toEqual([200, 409]);
    await get(article)
      .expect(200)
      .expect(({ body }) =>
        expect(body).toMatchObject({
          status: 'PUBLISHED',
          publishedVersion: 1,
          publishedAt: expect.any(String),
          lastReviewedAt: expect.any(String),
          published: { title: draft().title, reviewerId },
          history: [
            {
              status: 'APPROVED',
              version: 1,
              reviewerId,
              submittedById: expect.any(String),
            },
          ],
        }),
      );
  });

  it('keeps the published version through corrections and rejection, then archives with history', async () => {
    const slug = 'archived-editorial-fixture';
    const article = await create(slug);
    await submit(article);
    await decide(article, 'APPROVED', 200);
    const edit = async (title: string) =>
      post(`${article}/edit`, {
        ...draft(title),
        lockVersion: (await versions(article)).lockVersion,
      }).expect(200);
    await edit('Proposed changes');
    await submit(article);
    await decide(article, 'CHANGES_REQUESTED', 422);
    await decide(article, 'CHANGES_REQUESTED', 200, 'Verify the cited source.');
    await get(article)
      .expect(200)
      .expect(({ body }) =>
        expect(body).toMatchObject({
          status: 'CHANGES_REQUESTED',
          current: {
            title: 'Proposed changes',
            reason: 'Verify the cited source.',
          },
          published: { version: 1, title: draft().title },
        }),
      );
    await edit('Another proposed version');
    await submit(article);
    await decide(article, 'REJECTED', 200, 'Source is unsuitable.');
    await get(`${article}/revisions/2`)
      .expect(200)
      .expect(({ body }) =>
        expect(body.current.title).toBe('Proposed changes'),
      );
    await get(article)
      .expect(200)
      .expect(({ body }) => expect(body.published.version).toBe(1));
    await edit('Approved replacement');
    await submit(article);
    await decide(article, 'APPROVED', 200);
    await expect(
      db.knowledgeArticle.count({
        where: { slug, publishedVersion: 4, ...publicKnowledgeWhere },
      }),
    ).resolves.toBe(1);
    await post(`${article}/archive`, await versions(article)).expect(200);
    await expect(
      db.knowledgeArticle.count({ where: { slug, ...publicKnowledgeWhere } }),
    ).resolves.toBe(0);
    await get(article)
      .expect(200)
      .expect(({ body }) =>
        expect(body).toMatchObject({
          status: 'ARCHIVED',
          archivedById: expect.any(String),
          archivedAt: expect.any(String),
          published: { title: 'Approved replacement' },
          history: [
            { status: 'APPROVED' },
            { status: 'REJECTED' },
            { status: 'CHANGES_REQUESTED' },
            { status: 'APPROVED' },
          ],
        }),
      );
  });

  it('exposes only approved content and taxonomy through search, pagination, detail and the sitemap', async () => {
    const slug = 'public-s5-fixture';
    const article = await create(slug);
    const detail = () => api().get(`/v1/knowledge/articles/${slug}`);
    await detail().expect(404);
    const sitemap = () => api().get('/v1/knowledge/sitemap').expect(200);
    expect((await sitemap()).body).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ slug })]),
    );
    await submit(article);
    await detail().expect(404);
    await decide(article, 'APPROVED', 200);
    const companion = await create('public-s5-companion');
    await submit(companion);
    await decide(companion, 'APPROVED', 200);
    await detail()
      .expect(200)
      .expect('Cache-Control', 'no-store')
      .expect(({ body }) => {
        expect(body).toMatchObject({
          slug,
          title: draft().title,
          tags: [{ slug: 'fixture-tag' }],
          blocks: draft().blocks,
          sources: draft().sources,
          publishedAt: expect.any(String),
          lastReviewedAt: expect.any(String),
          // Platform-authored articles carry the editorial team byline;
          // the editor's own name stays internal (owner decision, S81).
          author: {
            name: 'Assam Tea Mandi Editorial Team',
            kind: 'EDITORIAL_TEAM',
          },
        });
        expect(Object.keys(body.author).sort()).toEqual(['kind', 'name']);
        expect(JSON.stringify(body)).not.toContain('Knowledge Author');
        expect(JSON.stringify(body)).not.toContain('@fixture.example');
        expect(Object.keys(body).sort()).toEqual([
          'author',
          'blocks',
          'category',
          'cover',
          'lastReviewedAt',
          'publishedAt',
          'related',
          'slug',
          'sources',
          'summary',
          'tags',
          'title',
        ]);
      });
    // The internal author and reviewer records are preserved unchanged.
    const stored = await db.knowledgeArticle.findUniqueOrThrow({
      where: { slug },
      select: {
        published: {
          select: {
            author: { select: { fullName: true } },
            reviewer: { select: { fullName: true } },
          },
        },
      },
    });
    expect(stored.published).toEqual({
      author: { fullName: 'Knowledge Author' },
      reviewer: { fullName: 'Knowledge Reviewer' },
    });
    const query = {
      q: 'DISPOSABLE',
      category: 'editorial-fixture-category',
      tag: 'fixture-tag',
      limit: 1,
    };
    const list = () => api().get('/v1/knowledge/articles');
    const { body: first } = await list().query(query).expect(200);
    const { body: second } = await list()
      .query({ ...query, page: 2 })
      .expect(200);
    expect(first.pages).toBeGreaterThan(1);
    expect(first.items[0].slug).not.toBe(second.items[0].slug);
    expect(first.categories).toEqual(
      expect.arrayContaining([
        {
          slug: 'editorial-fixture-category',
          name: 'Editorial fixture category',
        },
      ]),
    );
    expect(first.tags).toEqual([{ slug: 'fixture-tag', name: 'Fixture tag' }]);
    await list()
      .query({ ...query, tag: 'unknown' })
      .expect(200)
      .expect(({ body }) => expect(body.items).toEqual([]));
    await list()
      .query({ q: '%' })
      .expect(200)
      .expect(({ body }) => expect(body.items).toEqual([]));
    await post(`${article}/edit`, {
      ...draft('Unreleased alternate headline'),
      lockVersion: (await versions(article)).lockVersion,
    }).expect(200);
    await submit(article);
    await detail()
      .expect(200)
      .expect(({ body }) => expect(body.title).toBe(draft().title));
    await list()
      .query({ q: 'Unreleased alternate' })
      .expect(200)
      .expect(({ body }) => expect(body.total).toBe(0));
    await decide(article, 'REJECTED', 200, 'Private editorial note.');
    await detail()
      .expect(200)
      .expect(({ body }) => {
        expect(body.title).toBe(draft().title);
        expect(JSON.stringify(body)).not.toContain('Private editorial note.');
      });
    await post(`${article}/edit`, {
      ...draft('Reviewed replacement headline'),
      lockVersion: (await versions(article)).lockVersion,
    }).expect(200);
    await submit(article);
    await decide(article, 'APPROVED', 200);
    await detail()
      .expect(200)
      .expect(({ body }) =>
        expect(body).toMatchObject({
          slug,
          title: 'Reviewed replacement headline',
        }),
      );
    expect((await sitemap()).body).toEqual(
      expect.arrayContaining([expect.objectContaining({ slug })]),
    );
    await post(`${article}/archive`, await versions(article)).expect(200);
    await post(`${companion}/archive`, await versions(companion)).expect(200);
    await detail().expect(404);
    expect((await sitemap()).body).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ slug })]),
    );
  });

  it('filters invalid stored source URLs and rechecks approved covers on every delivery', async () => {
    const region = await db.region.create({
      data: {
        slug: 'knowledge-cover-region',
        name: 'Cover region fixture',
        countryCode: 'IN',
      },
    });
    const company = await db.organization.create({
      data: {
        regionId: region.id,
        slug: 'knowledge-cover-company',
        publicName: 'Cover fixture company',
        description: 'Disposable cover fixture.',
        city: 'Assam',
        status: 'APPROVED',
        publishedAt: new Date(),
      },
    });
    const coverId = randomUUID();
    // A cover stored before upload-time stripping: a real PNG still carrying
    // GPS EXIF. Its stored bytes and hash are left as they are.
    const png = readFileSync(join(__dirname, 'fixtures/media/gps-exif.png'));
    const key = `${company.id}/${coverId}.enc`;
    await db.mediaAsset.create({
      data: {
        id: coverId,
        organizationId: company.id,
        storageKey: key,
        providerAssetId: key,
        originalFileName: 'synthetic-cover.png',
        uploadedByUserId: reviewerId,
        deliveryType: 'authenticated',
        resourceType: 'image',
        mimeType: 'image/png',
        provider: 'LOCAL',
        sha256: createHash('sha256').update(png).digest('hex'),
        byteSize: png.length,
        width: 128,
        height: 128,
        altText: 'Synthetic cover',
        license: 'Synthetic test fixture',
        status: 'APPROVED',
        visibility: 'PUBLIC',
        category: 'COVER',
      },
    });
    const slug = 'public-s5-cover-fixture';
    const created = await post('/articles', {
      ...draft(),
      slug,
      coverId,
    }).expect(201);
    const article = `/articles/${created.body.id}`;
    const detail = () => api().get(`/v1/knowledge/articles/${slug}`);
    const image = () => api().get(`/v1/knowledge/articles/${slug}/cover`);
    await image().expect(404);
    await submit(article);
    await decide(article, 'APPROVED', 200);
    await db.knowledgeRevision.update({
      where: { articleId_version: { articleId: created.body.id, version: 1 } },
      data: {
        blocks: [
          { kind: 'paragraph', text: '<b>Legacy plain text</b>' },
          { kind: 'embed', text: 'Discarded block' },
        ],
        sources: [
          ...draft().sources,
          { label: 'Invalid scheme', url: 'javascript:void(0)' },
          {
            label: 'Credentials',
            url: 'https://user:pass@source.example.invalid',
          },
        ],
      },
    });
    const storage = jest
      .spyOn(app.get(MediaStorageRouter), 'read')
      .mockResolvedValue(png);
    try {
      await detail()
        .expect(200)
        .expect(({ body }) => {
          expect(body).toMatchObject({
            cover: { alt: 'Synthetic cover', width: 128, height: 128 },
            sources: draft().sources,
            blocks: [{ kind: 'paragraph', text: '<b>Legacy plain text</b>' }],
          });
          expect(JSON.stringify(body)).not.toMatch(
            /storageKey|providerAssetId|\.enc/,
          );
        });
      const served = await image()
        .buffer(true)
        .parse((res, done) => {
          const chunks: Buffer[] = [];
          res.on('data', (chunk: Buffer) => chunks.push(chunk));
          res.on('end', () => done(null, Buffer.concat(chunks)));
        })
        .expect(200)
        .expect('Content-Type', 'image/png')
        .expect('Cache-Control', 'no-store');
      // Served without its metadata.
      expect((served.body as Buffer).includes('eXIf')).toBe(false);
      expect((served.body as Buffer).length).toBeLessThan(png.length);
      await db.mediaAsset.update({
        where: { id: coverId },
        data: { visibility: 'PRIVATE' },
      });
      await detail()
        .expect(200)
        .expect(({ body }) => expect(body.cover).toBeNull());
      await image().expect(404);
      expect(storage).toHaveBeenCalledTimes(1);
      await post(`${article}/archive`, await versions(article)).expect(200);
    } finally {
      storage.mockRestore();
      await db.organization.update({
        where: { id: company.id },
        data: { status: 'DRAFT', publishedAt: null },
      });
      await db.region.update({
        where: { id: region.id },
        data: { isActive: false },
      });
    }
  });

  it('renames and deactivates taxonomy without breaking references or accepting inactive terms for publication', async () => {
    const article = await create('taxonomy-editorial-fixture');
    await submit(article);
    await post(`/taxonomy/categories/${categoryId}/edit`, {
      name: 'Renamed category',
      active: false,
    }).expect(200);
    await post(`/taxonomy/tags/${tagId}/edit`, {
      name: 'Retired tag',
      active: false,
    }).expect(200);
    await get(article)
      .expect(200)
      .expect(({ body }) =>
        expect(body.current).toMatchObject({
          category: {
            id: categoryId,
            slug: 'editorial-fixture-category',
            name: 'Renamed category',
            active: false,
          },
          tags: [{ id: tagId, active: false }],
        }),
      );
    await decide(article, 'APPROVED', 422);
    await post('/articles', {
      ...draft(),
      slug: 'deactivated-taxonomy',
    }).expect(422);
  });
});
