import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { DatabaseService } from '../src/database/database.module';
import { configureApp, createOpenApi } from '../src/common/configure-app';
import { seedDemo } from '../prisma/demo';

describe('public discovery against PostgreSQL', () => {
  let app: INestApplication;
  let database: DatabaseService;
  const company = 'borpathar-leaf-works';
  const tea = 'breakfast-black-tea';
  const companyPath = `/v1/companies/${company}`;
  beforeAll(async () => {
    if (
      !new URL(process.env.TEST_DATABASE_URL!).pathname.includes(
        '/assam_tea_mandi_test_',
      )
    )
      throw new Error('Isolated database required');
    app = await NestFactory.create(AppModule, { logger: false });
    configureApp(app, 'http://localhost:3000');
    await app.init();
    database = app.get(DatabaseService);
    await seedDemo(database.client);
  });
  afterAll(async () => {
    process.env.DEPLOYMENT_ENV = 'test';
    await app.close();
  });

  it('serves labelled, unverified suppliers with bounded stable pagination', async () => {
    const first = await request(app.getHttpServer()).get(
      '/v1/companies?limit=2',
    );
    expect(first.status).toBe(200);
    expect(first.body.total).toBe(8);
    expect(first.body.items).toHaveLength(2);
    expect(
      first.body.items.every(
        (x: { isDemo: boolean; verified: boolean }) => x.isDemo && !x.verified,
      ),
    ).toBe(true);
    const second = await request(app.getHttpServer()).get(
      '/v1/companies?limit=2&page=2',
    );
    expect(second.body.items.map((x: { id: string }) => x.id)).not.toContain(
      first.body.items[0].id,
    );
    const again = await request(app.getHttpServer()).get(
      '/v1/companies?limit=2',
    );
    expect(again.body).toEqual(first.body);
    expect(first.headers['x-robots-tag']).toBe('noindex, nofollow');
  });
  it.each([
    '/v1/companies?limit=51',
    '/v1/companies?page=0',
    '/v1/companies?verified=1',
    '/v1/companies?status=APPROVED',
    '/v1/teas?sort=price',
  ])('rejects invalid query %s', async (path) => {
    const result = await request(app.getHttpServer()).get(path);
    expect(result.status).toBe(422);
    expect(result.body.error_code).toBe('VALIDATION_FAILED');
    expect(result.body.request_id).toBeTruthy();
  });
  it('combines company name, business role, location and specialization filters', async () => {
    const result = await request(app.getHttpServer()).get(
      '/v1/companies?q=borpathar&role=manufacturer&location=Dibrugarh&specialization=black&processing=ctc&region=assam',
    );
    expect(result.status).toBe(200);
    expect(result.body.items.map((x: { slug: string }) => x.slug)).toEqual([
      company,
    ]);
    expect(
      (await request(app.getHttpServer()).get('/v1/companies?q=%25')).body
        .total,
    ).toBe(0);
    expect(
      (await request(app.getHttpServer()).get('/v1/companies?verified=true'))
        .body.total,
    ).toBe(0);
  });
  it('combines tea type, grade, origin, processing and supplier filters', async () => {
    const result = await request(app.getHttpServer()).get(
      `/v1/teas?company=${company}&type=black&grade=bop&origin=assam&processing=ctc`,
    );
    expect(result.status).toBe(200);
    expect(result.body.total).toBe(1);
    expect(result.body.items[0].supplier.slug).toBe(company);
    expect(result.body.items[0].grade.slug).toBe('bop');
    expect(
      (await request(app.getHttpServer()).get('/v1/teas?origin=unknown')).body
        .total,
    ).toBe(0);
  });
  it('does not expose drafts, rejected, suspended, archived or future listings', async () => {
    const region = await database.client.region.findUniqueOrThrow({
      where: { slug: 'assam' },
    });
    for (const status of [
      'DRAFT',
      'REJECTED',
      'SUSPENDED',
      'ARCHIVED',
      'APPROVED',
    ] as const) {
      const slug = `hidden-${status.toLowerCase()}`;
      await database.client.organization.create({
        data: {
          slug,
          publicName: 'Hidden sentinel',
          description: 'Private listing',
          city: 'Test',
          regionId: region.id,
          status,
          isDemo: true,
          publishedAt: status === 'APPROVED' ? new Date('2999-01-01') : null,
        },
      });
      expect(
        (await request(app.getHttpServer()).get(`/v1/companies/${slug}`))
          .status,
      ).toBe(404);
    }
    expect(
      (await request(app.getHttpServer()).get('/v1/companies?q=Hidden')).body
        .total,
    ).toBe(0);
    const product = await database.client.teaProduct.findFirstOrThrow({
      where: { organization: { slug: company } },
    });
    await database.client.teaProduct.update({
      where: { id: product.id },
      data: { status: 'DRAFT' },
    });
    const detail = await request(app.getHttpServer()).get(companyPath);
    expect(detail.body.productCount).toBe(2);
    expect(detail.body.products.map((x: { id: string }) => x.id)).not.toContain(
      product.id,
    );
    expect(
      (
        await request(app.getHttpServer()).get(
          `${companyPath}/teas/${product.slug}`,
        )
      ).status,
    ).toBe(404);
    await database.client.teaProduct.update({
      where: { id: product.id },
      data: { status: 'APPROVED' },
    });
  });
  it('hides an entire suspended supplier catalog', async () => {
    await database.client.organization.update({
      where: { slug: company },
      data: { status: 'SUSPENDED' },
    });
    expect((await request(app.getHttpServer()).get(companyPath)).status).toBe(
      404,
    );
    expect(
      (await request(app.getHttpServer()).get(`${companyPath}/teas/${tea}`))
        .status,
    ).toBe(404);
    expect(
      (await request(app.getHttpServer()).get(`/v1/teas?company=${company}`))
        .body.total,
    ).toBe(0);
    await database.client.organization.update({
      where: { slug: company },
      data: { status: 'APPROVED' },
    });
  });
  it('resolves supplier-scoped historical slugs directly to current identities', async () => {
    const old = await database.client.organization.findUniqueOrThrow({
      where: { slug: company },
    });
    const product = await database.client.teaProduct.findUniqueOrThrow({
      where: { organizationId_slug: { organizationId: old.id, slug: tea } },
    });
    await database.client.organization.update({
      where: { id: old.id },
      data: { slug: 'borpathar-renamed' },
    });
    await database.client.teaProduct.update({
      where: { id: product.id },
      data: { slug: 'breakfast-renamed' },
    });
    const result = await request(app.getHttpServer()).get(
      `${companyPath}/teas/${tea}`,
    );
    expect(result.status).toBe(200);
    expect(result.body.slug).toBe('breakfast-renamed');
    expect(result.body.supplier.slug).toBe('borpathar-renamed');
    expect(
      (
        await request(app.getHttpServer()).get(
          '/v1/companies/namrup-tea-collective/teas/breakfast-renamed',
        )
      ).status,
    ).toBe(404);
    await database.client.organization.update({
      where: { id: old.id },
      data: { slug: company },
    });
    await database.client.teaProduct.update({
      where: { id: product.id },
      data: { slug: tea },
    });
  });
  it('serves approved public artwork and hides private media/storage metadata', async () => {
    const org = await database.client.organization.findUniqueOrThrow({
      where: { slug: company },
    });
    const asset = await database.client.mediaAsset.create({
      data: {
        organizationId: org.id,
        storageKey: 'private/secret-evidence-sentinel',
        mimeType: 'application/pdf',
        byteSize: 1,
        altText: 'Private evidence',
      },
    });
    await database.client.organizationMedia.create({
      data: {
        organizationId: org.id,
        mediaAssetId: asset.id,
        purpose: 'BROCHURE',
      },
    });
    const detail = await request(app.getHttpServer()).get(companyPath);
    expect(JSON.stringify(detail.body)).not.toMatch(
      /storageKey|sourceUrl|verificationStatus|secret-evidence-sentinel/,
    );
    expect(
      (await request(app.getHttpServer()).get(`/v1/media/${asset.id}`)).status,
    ).toBe(404);
    const publicId = detail.body.media[0].id;
    expect(
      (await request(app.getHttpServer()).get(`/v1/media/${publicId}`)).status,
    ).toBe(200);
    expect(
      (await request(app.getHttpServer()).post('/v1/companies').send({}))
        .status,
    ).toBe(404);
  });
  it('excludes demo companies, products, media and aliases in production', async () => {
    process.env.DEPLOYMENT_ENV = 'production';
    try {
      expect(
        (await request(app.getHttpServer()).get('/v1/companies')).body.total,
      ).toBe(0);
      expect(
        (await request(app.getHttpServer()).get('/v1/teas')).body.total,
      ).toBe(0);
      expect((await request(app.getHttpServer()).get(companyPath)).status).toBe(
        404,
      );
      expect(
        (await request(app.getHttpServer()).get(`${companyPath}/teas/${tea}`))
          .status,
      ).toBe(404);
      const asset = await database.client.mediaAsset.findFirstOrThrow({
        where: { visibility: 'PUBLIC' },
      });
      expect(
        (await request(app.getHttpServer()).get(`/v1/media/${asset.id}`))
          .status,
      ).toBe(404);
    } finally {
      process.env.DEPLOYMENT_ENV = 'test';
    }
  });
  it('exports filters and typed responses for independent mobile consumers', async () => {
    const document = createOpenApi(app);
    const names = document.paths['/v1/companies']?.get?.parameters?.map((x) =>
      'name' in x ? x.name : '',
    );
    expect(names).toEqual(
      expect.arrayContaining([
        'q',
        'role',
        'location',
        'region',
        'specialization',
        'verified',
        'page',
        'limit',
      ]),
    );
    expect(
      document.paths['/v1/companies/{companySlug}/teas/{productSlug}'],
    ).toBeDefined();
    expect(
      (await request(app.getHttpServer()).get('/v1/taxonomy')).body.roles,
    ).toHaveLength(8);
  });
});
