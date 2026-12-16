import 'reflect-metadata';
import { randomBytes, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import request from 'supertest';
import { resetRouteThrottles } from './support/route-throttles';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/common/configure-app';
import { DatabaseService } from '../src/database/database.module';
import {
  createMarketplaceIdentity,
  installMarketplaceDelivery,
} from './support/marketplace-identity';
import { TokenVault } from '../src/auth/token-vault';
import { publicRateWhere } from '../src/rates/rate-policy';
import type { Prisma } from '../src/generated/prisma/client';
import { AdminAuthService } from '../src/admin/admin-auth.service';
import { createSelfHostedAuth } from '../src/auth/self-hosted/self-hosted-auth';
import type { SelfHostedDelivery } from '../src/auth/self-hosted/live-delivery';

describe('Studio wholesale rates', () => {
  let app: INestApplication;
  let db: DatabaseService['client'];
  const environment = { ...process.env };
  const issuer = 'https://rates-fixture.example.invalid/auth/v1';
  const fixturePassword = 'Synthetic fixture credential';
  const tokens: Record<string, string> = {};
  let companyId: string;
  let otherId: string;
  let draftCompanyId: string;
  let productId: string;
  let draftProductId: string;
  let otherProductId: string;
  let typeId: string;
  let otherTypeId: string;
  let gradeId: string;
  let regionId: string;
  const origin = 'http://localhost:3000';
  const base = (id: string) => `/v1/studio/organizations/${id}/rates`;
  const auth = (identity = 'owner') => `Bearer ${tokens[identity]}`;
  const api = () => request(app.getHttpServer());
  const quote = () => ({
    teaTypeId: typeId,
    gradeId,
    productId,
    sku: 'FIXTURE-FT1',
    priceInrPerKg: '1234567890.0123',
    minimumQuantity: '125.125',
    minimumUnit: 'KG',
    notes: 'Subject to availability.',
    validFrom: '2026-01-01',
    validUntil: '2035-03-30',
  });
  beforeAll(async () => {
    const url = new URL(process.env.TEST_DATABASE_URL ?? '');
    if (
      process.env.NODE_ENV !== 'test' ||
      process.env.DEPLOYMENT_ENV !== 'test' ||
      process.env.DATABASE_URL !== url.href ||
      url.port !== '5433' ||
      !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
      !/^\/assam_tea_mandi_test_[a-f0-9]{12}$/.test(url.pathname)
    )
      throw new Error('Isolated database required.');
    process.env.AUTH_SESSION_SECRET = randomBytes(32).toString('hex');
    process.env.AUTH_TOKEN_ENCRYPTION_KEY = randomBytes(32).toString('base64');
    process.env.WEB_BASE_URL = origin;
    app = await NestFactory.create(AppModule, { logger: false });
    configureApp(app, origin);
    await app.init();
    db = app.get(DatabaseService).client;
    // Real Better Auth identities with captured email/SMS delivery.
    const { delivery } = installMarketplaceDelivery(app);
    const identity = (email: string, phone: string, verifyPhone = true) =>
      createMarketplaceIdentity(app, delivery, {
        email,
        phone,
        password: fixturePassword,
        fullName: 'Rates test fixture',
        verifyPhone,
      });
    const ownerIdentity = await identity(
      'rate-owner@example.invalid',
      '+12025550126',
    );
    const otherIdentity = await identity(
      'rate-other@example.invalid',
      '+12025550127',
    );
    // A separate account whose phone is not verified yet.
    const unverifiedIdentity = await identity(
      'rate-unverified@example.invalid',
      '+12025550125',
      false,
    );
    tokens.owner = ownerIdentity.token;
    tokens.other = otherIdentity.token;
    tokens.unverified = unverifiedIdentity.token;
    const owner = { id: ownerIdentity.appUserId! };
    const other = { id: otherIdentity.appUserId! };
    const [region, tea, otherType, grade] = await Promise.all([
      db.region.create({
        data: { slug: 'rate-fixture', name: 'Rate fixture', countryCode: 'IN' },
      }),
      db.teaType.create({
        data: { slug: 'rate-tea', name: 'Rate fixture tea' },
      }),
      db.teaType.create({
        data: { slug: 'rate-tea-other', name: 'Other rate fixture tea' },
      }),
      db.grade.create({ data: { slug: 'rate-grade', name: 'Fixture grade' } }),
    ]);
    typeId = tea.id;
    otherTypeId = otherType.id;
    gradeId = grade.id;
    regionId = region.id;
    const company = (
      slug: string,
      userId: string,
      publish: boolean,
      editorId?: string,
    ) =>
      db.organization.create({
        data: {
          slug,
          publicName: slug,
          description: 'Disposable rates data.',
          city: 'Guwahati',
          regionId: region.id,
          ...(publish && { status: 'APPROVED', publishedAt: new Date() }),
          memberships: {
            create: [
              { userId, role: 'OWNER' },
              ...(editorId
                ? [{ userId: editorId, role: 'EDITOR' as const }]
                : []),
            ],
          },
        },
      });
    const [ownCompany, otherCompany, draftCompany] = await Promise.all([
      company('rate-owner-fixture', owner!.id, true, other!.id),
      company('rate-other-fixture', other!.id, true),
      company('rate-draft-fixture', owner!.id, false),
    ]);
    companyId = ownCompany.id;
    otherId = otherCompany.id;
    draftCompanyId = draftCompany.id;
    const product = (organizationId: string, slug: string, publish: boolean) =>
      db.teaProduct.create({
        data: {
          organizationId,
          slug,
          title: slug,
          description: 'Disposable product.',
          teaTypeId: typeId,
          gradeId,
          originId: region.id,
          ...(publish && { status: 'APPROVED', publishedAt: new Date() }),
        },
      });
    const [ownTea, draftTea, otherTea] = await Promise.all([
      product(companyId, 'fixture-published-tea', true),
      product(companyId, 'fixture-draft-tea', false),
      product(otherId, 'fixture-cross-tenant-tea', true),
    ]);
    productId = ownTea.id;
    draftProductId = draftTea.id;
    otherProductId = otherTea.id;
    const id = randomUUID();
    await db.contactChannel.create({
      data: {
        id,
        organizationId: companyId,
        kind: 'PHONE',
        status: 'APPROVED',
        isActive: true,
        encryptedDestination: new TokenVault(
          Buffer.from(process.env.AUTH_TOKEN_ENCRYPTION_KEY!, 'base64'),
        ).seal('+12025550128', `contact:${id}`),
      },
    });
  });
  afterAll(async () => {
    try {
      if (db && companyId) {
        await db.organization.updateMany({
          where: {
            slug: {
              in: [
                'rate-owner-fixture',
                'rate-other-fixture',
                'rate-demo-fixture',
              ],
            },
          },
          data: { status: 'DRAFT', publishedAt: null },
        });
        await db.region.update({
          where: { id: regionId },
          data: { isActive: false },
        });
        await db.teaType.updateMany({
          where: { id: { in: [typeId, otherTypeId] } },
          data: { isActive: false },
        });
        await db.grade.update({
          where: { id: gradeId },
          data: { isActive: false },
        });
      }
    } finally {
      await app?.close();
      process.env = environment;
    }
  });

  it('requires a Studio session and returns an empty public collection before approval', async () => {
    await request(app.getHttpServer())
      .get(`/v1/studio/organizations/${randomUUID()}/rates`)
      .expect(401);
    await api()
      .get('/v1/rates')
      .expect(200)
      .expect(({ body }) => expect(body.items).toEqual([]));
  });

  it('protects the administrator rate queue with the admin bridge and session', async () => {
    const bridge = randomBytes(32).toString('base64');
    process.env.ADMIN_API_SHARED_KEY = bridge;
    process.env.ADMIN_BASE_URL = 'http://localhost:3001';
    await api()
      .get('/v1/admin/rate-reviews')
      .set({ origin: process.env.ADMIN_BASE_URL, 'x-admin-api-key': bridge })
      .expect(401);
  });

  it('creates and edits private drafts with exact decimal strings and optional price', async () => {
    const created = await api()
      .post(base(companyId))
      .set('Authorization', auth())
      .send(quote())
      .expect(201);
    expect(created.body).toMatchObject({
      status: 'DRAFT',
      priceInrPerKg: '1234567890.0123',
      minimumQuantity: '125.125',
      minimumUnit: 'KG',
      currency: 'INR',
      productId,
      gradeId,
      lastConfirmedAt: null,
    });
    for (const price of ['', '   ', null, undefined]) {
      const changed = await api()
        .patch(`${base(companyId)}/${created.body.id}`)
        .set('Authorization', auth())
        .send({ ...quote(), priceInrPerKg: price, productId: null })
        .expect(200);
      expect(changed.body).toMatchObject({
        status: 'DRAFT',
        priceInrPerKg: null,
        productId: null,
      });
    }
    const priced = await api()
      .patch(`${base(companyId)}/${created.body.id}`)
      .set('Authorization', auth())
      .send({
        ...quote(),
        priceInrPerKg: '0',
        minimumQuantity: '0.001',
        minimumUnit: 'TONNE',
      })
      .expect(200);
    expect(priced.body).toMatchObject({
      priceInrPerKg: '0.0000',
      minimumQuantity: '0.001',
      minimumUnit: 'TONNE',
    });
    const list = await api()
      .get(base(companyId))
      .set('Authorization', auth())
      .expect(200)
      .expect('Cache-Control', 'private, no-store');
    expect(list.body).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: created.body.id,
          priceInrPerKg: '0.0000',
        }),
      ]),
    );
  });

  it('rejects invalid money, MOQ, currency and calendar input', async () => {
    for (const changes of [
      { priceInrPerKg: '-1' },
      { priceInrPerKg: '12.12345' },
      { priceInrPerKg: 10 },
      { priceInrPerKg: '1e3' },
      { minimumQuantity: '-0.001' },
      { minimumQuantity: '0.000' },
      { minimumQuantity: '1.0001' },
      { minimumUnit: 'BAG' },
      { currency: 'USD' },
      { status: 'APPROVED' },
      { validFrom: '2026-02-29' },
      { validFrom: '2035-03-31' },
      { validUntil: '2035-03-30T12:00:00Z' },
    ]) {
      await api()
        .post(base(companyId))
        .set('Authorization', auth())
        .send({ ...quote(), ...changes })
        .expect(422);
    }
  });

  it('isolates owners, products and tea classifications', async () => {
    await api()
      .get(base(companyId))
      .set('Authorization', auth('other'))
      .expect(404);
    await api()
      .get(base(companyId))
      .set('Authorization', auth('unverified'))
      .expect(403);
    await api()
      .post(base(companyId))
      .set('Authorization', auth())
      .send({ ...quote(), productId: otherProductId })
      .expect(422);
    await api()
      .post(base(companyId))
      .set('Authorization', auth())
      .send({ ...quote(), teaTypeId: otherTypeId })
      .expect(422);
    const id = (
      await api()
        .post(base(companyId))
        .set('Authorization', auth())
        .send(quote())
        .expect(201)
    ).body.id;
    await api()
      .patch(`${base(otherId)}/${id}`)
      .set('Authorization', auth('other'))
      .send(quote())
      .expect(404);
    await api()
      .delete(`${base(otherId)}/${id}`)
      .set('Authorization', auth('other'))
      .expect(404);
    await api()
      .post(`${base(companyId)}/${id}/submit`)
      .set('Authorization', auth('other'))
      .expect(404);
  });

  it('keeps expired drafts private and lets owners renew the validity range', async () => {
    const { body } = await api()
      .post(base(companyId))
      .set('Authorization', auth())
      .send({ ...quote(), validFrom: '2020-01-01', validUntil: '2020-01-01' })
      .expect(201);
    expect(body).toMatchObject({
      status: 'EXPIRED',
      canEdit: true,
      canSubmit: false,
    });
    await api()
      .post(`${base(companyId)}/${body.id}/submit`)
      .set('Authorization', auth())
      .send({})
      .expect(409)
      .expect(({ body: error }) =>
        expect(error.error_code).toBe('RATE_EXPIRED'),
      );
    await api()
      .patch(`${base(companyId)}/${body.id}`)
      .set('Authorization', auth())
      .send(quote())
      .expect(200)
      .expect(({ body: updated }) => expect(updated.status).toBe('DRAFT'));
  });

  it('requires publication eligibility and supports submit, withdraw and archive without public exposure', async () => {
    for (const [org, product] of [
      [draftCompanyId, null],
      [companyId, draftProductId],
    ] as const) {
      const { body } = await api()
        .post(base(org))
        .set('Authorization', auth())
        .send({ ...quote(), productId: product })
        .expect(201);
      await api()
        .post(`${base(org)}/${body.id}/submit`)
        .set('Authorization', auth())
        .send({})
        .expect(409)
        .expect(({ body: error }) =>
          expect(error.error_code).toBe('RATE_PUBLICATION_LOCKED'),
        );
    }
    const { body } = await api()
      .post(base(companyId))
      .set('Authorization', auth())
      .send(quote())
      .expect(201);
    const rate = `${base(companyId)}/${body.id}`;
    const submitted = await api()
      .post(`${rate}/submit`)
      .set('Authorization', auth())
      .send({})
      .expect(200);
    expect(submitted.body).toMatchObject({
      status: 'IN_REVIEW',
      lastConfirmedAt: expect.any(String),
      canEdit: false,
      canWithdraw: true,
    });
    await api()
      .patch(rate)
      .set('Authorization', auth())
      .send(quote())
      .expect(409);
    await api().delete(rate).set('Authorization', auth()).expect(409);
    await api()
      .post(`${rate}/submit`)
      .set('Authorization', auth())
      .send({})
      .expect(409);
    await api()
      .get('/v1/companies/rate-owner-fixture')
      .expect(200)
      .expect(({ body: publicProfile }) =>
        expect(publicProfile).not.toHaveProperty('rates'),
      );
    await api()
      .get('/v1/rates')
      .expect(200)
      .expect(({ body }) => expect(body.items).toEqual([]));
    await api()
      .post(`${rate}/withdraw`)
      .set('Authorization', auth())
      .send({})
      .expect(200)
      .expect(({ body: withdrawn }) => expect(withdrawn.status).toBe('DRAFT'));
    await api()
      .delete(rate)
      .set('Authorization', auth())
      .expect(200)
      .expect(({ body: archived }) => expect(archived.status).toBe('ARCHIVED'));
    await api()
      .post(`${rate}/submit`)
      .set('Authorization', auth())
      .send({})
      .expect(409);
  });
  describe('public wholesale rates and protected enquiries', () => {
    let pricedId: string;
    let unpricedId: string;
    let privateIds: string[];
    const bothDates = {
      validFrom: new Date('2025-01-01'),
      validUntil: new Date('2035-03-30'),
    };
    const createRate = (
      override: Partial<Prisma.WholesaleRateUncheckedCreateInput> = {},
    ) =>
      db.wholesaleRate.create({
        data: {
          ...quote(),
          organizationId: companyId,
          ...bothDates,
          minimumUnit: 'KG',
          lastConfirmedAt: new Date('2025-01-01'),
          status: 'APPROVED',
          ...override,
        },
      });
    beforeAll(async () => {
      const demo = await db.organization.create({
        data: {
          slug: 'rate-demo-fixture',
          publicName: 'Rate demo fixture',
          description: 'Synthetic',
          city: 'Assam',
          regionId,
          status: 'APPROVED',
          isDemo: true,
          publishedAt: new Date(),
        },
      });
      const [priced, unpriced, ...hidden] = await Promise.all([
        createRate({ sku: 'Public-priced-lot' }),
        createRate({
          sku: 'Public-unpriced-lot',
          priceInrPerKg: null,
          productId: null,
        }),
        createRate({ status: 'DRAFT' }),
        createRate({ status: 'IN_REVIEW' }),
        createRate({ status: 'ARCHIVED' }),
        createRate({
          validFrom: new Date('2019-01-01'),
          validUntil: new Date('2020-01-01'),
        }),
        createRate({
          validFrom: new Date('2099-01-01'),
          validUntil: new Date('2099-02-01'),
        }),
        createRate({ organizationId: draftCompanyId, productId: null }),
        createRate({ organizationId: demo.id, productId: null }),
        createRate({ productId: draftProductId }),
      ]);
      pricedId = priced!.id;
      unpricedId = unpriced!.id;
      privateIds = hidden.map(({ id }) => id);
    });

    it('lists only eligible rates with safe projections, filters and stable pagination', async () => {
      const all = await api()
        .get('/v1/rates')
        .expect(200)
        .expect('Cache-Control', 'no-store');
      expect(
        all.body.items.map((item: { id: string }) => item.id).sort(),
      ).toEqual([pricedId, unpricedId].sort());
      for (const id of privateIds)
        await api().get(`/v1/rates/${id}`).expect(404);
      const priced = await api().get(`/v1/rates/${pricedId}`).expect(200);
      expect(priced.body).toMatchObject({
        priceInrPerKg: '1234567890.0123',
        minimumQuantity: '125.125',
        currency: 'INR',
        supplier: {
          slug: 'rate-owner-fixture',
          region: { slug: 'rate-fixture' },
        },
        product: { id: productId, origin: { slug: 'rate-fixture' } },
        grade: { slug: 'rate-grade' },
        teaType: { slug: 'rate-tea' },
      });
      expect(JSON.stringify(priced.body)).not.toMatch(
        /encryptedDestination|lastConfirmedBy|reviewer|12025550128/,
      );
      await api()
        .get(`/v1/rates/${unpricedId}`)
        .expect(200)
        .expect(({ body }) => expect(body.priceInrPerKg).toBeNull());
      const filtered = await api()
        .get('/v1/rates')
        .query({
          q: 'unpriced',
          type: 'rate-tea',
          grade: 'rate-grade',
          region: 'rate-fixture',
          priced: 'false',
        })
        .expect(200);
      expect(
        filtered.body.items.map((item: { id: string }) => item.id),
      ).toEqual([unpricedId]);
      await api()
        .get('/v1/rates')
        .query({ origin: 'rate-fixture', company: 'rate-owner-fixture' })
        .expect(200)
        .expect(({ body }) =>
          expect(body.items.map((item: { id: string }) => item.id)).toEqual([
            pricedId,
          ]),
        );
      for (const [page, id] of [
        [1, pricedId],
        [2, unpricedId],
      ] as const) {
        await api()
          .get('/v1/rates')
          .query({ sort: 'price', limit: 1, page })
          .expect(200)
          .expect(({ body }) =>
            expect(body).toMatchObject({
              total: 2,
              pages: 2,
              page,
              items: [{ id }],
            }),
          );
      }
      process.env.DEPLOYMENT_ENV = 'production';
      try {
        await api()
          .get('/v1/rates')
          .expect(200)
          .expect(({ body }) => expect(body.total).toBe(0));
        await api().get(`/v1/rates/${pricedId}`).expect(404);
      } finally {
        process.env.DEPLOYMENT_ENV = 'test';
      }
    });

    it('opens only for explicit staging opt-in and serves only eligible offers', async () => {
      const previousRelease = process.env.STAGING_WHOLESALE_RATES;
      const previousRuntime = process.env.NODE_ENV;
      try {
        process.env.NODE_ENV = 'production';
        for (const [deployment, release] of [
          ['staging', undefined],
          ['staging', 'true'],
          ['staging', 'enabled '],
          ['production', 'enabled'],
          ['development', 'enabled'],
          ['invalid', 'enabled'],
        ] as const) {
          process.env.DEPLOYMENT_ENV = deployment;
          if (release === undefined) delete process.env.STAGING_WHOLESALE_RATES;
          else process.env.STAGING_WHOLESALE_RATES = release;
          await api()
            .get('/v1/rates')
            .set('x-staging-wholesale-rates', 'enabled')
            .set('cookie', 'STAGING_WHOLESALE_RATES=enabled')
            .expect(200)
            .expect(({ body }) => expect(body.items).toEqual([]));
          await api().get(`/v1/rates/${pricedId}`).expect(404);
        }
        process.env.DEPLOYMENT_ENV = 'staging';
        process.env.STAGING_WHOLESALE_RATES = 'enabled';
        await api()
          .get('/v1/rates')
          .expect('Cache-Control', 'no-store')
          .expect(200)
          .expect(({ body }) =>
            expect(
              body.items.map(({ id }: { id: string }) => id).sort(),
            ).toEqual([pricedId, unpricedId].sort()),
          );
        for (const id of privateIds)
          await api().get(`/v1/rates/${id}`).expect(404);
        await api().get(`/v1/rates/${pricedId}`).expect(200);
      } finally {
        process.env.DEPLOYMENT_ENV = 'test';
        process.env.NODE_ENV = previousRuntime!;
        if (previousRelease === undefined)
          delete process.env.STAGING_WHOLESALE_RATES;
        else process.env.STAGING_WHOLESALE_RATES = previousRelease;
      }
    });

    it('keeps the expiry date inclusive until midnight in India', async () => {
      const day = new Date('2035-03-30');
      const fixture = await createRate({ validFrom: day, validUntil: day });
      try {
        const count = (at: string) =>
          db.wholesaleRate.count({
            where: { AND: [{ id: fixture.id }, publicRateWhere(new Date(at))] },
          });
        await expect(count('2035-03-29T18:29:59.999Z')).resolves.toBe(0);
        await expect(count('2035-03-29T18:30:00.000Z')).resolves.toBe(1);
        await expect(count('2035-03-30T18:29:59.999Z')).resolves.toBe(1);
        await expect(count('2035-03-30T18:30:00.000Z')).resolves.toBe(0);
      } finally {
        await db.wholesaleRate.delete({ where: { id: fixture.id } });
      }
    });

    it('preserves the exact rate across login and enforces purpose, buyer isolation and final eligibility', async () => {
      const buyer = request.agent(app.getHttpServer());
      const stranger = request.agent(app.getHttpServer());
      const token = async (agent: typeof buyer) =>
        (await agent.get('/v1/auth/csrf').expect(200)).body.csrfToken as string;
      const write = async (
        agent: typeof buyer,
        path: string,
        body: object = {},
        method: 'post' | 'put' = 'post',
      ) => {
        const csrf = await token(agent);
        return agent[method](`/v1${path}`)
          .set('origin', origin)
          .set('x-csrf-token', csrf)
          .send(body);
      };
      const input = {
        companySlug: 'rate-owner-fixture',
        rateId: pricedId,
        channel: 'PHONE',
      };
      expect(
        (
          await write(buyer, '/contact/intents', {
            ...input,
            rateId: privateIds[0],
          })
        ).status,
      ).toBe(409);
      expect(
        (
          await write(buyer, '/contact/intents', {
            ...input,
            productId: otherProductId,
          })
        ).status,
      ).toBe(409);
      const intent = await write(buyer, '/contact/intents', input);
      expect(intent.status).toBe(200);
      expect(intent.body).toMatchObject({
        rateId: pricedId,
        productSlug: 'fixture-published-tea',
        channel: 'PHONE',
      });
      expect(JSON.stringify(intent.body)).not.toMatch(
        /destination|12025550128/,
      );
      const endpoint = `/contact/intents/${intent.body.id}`;
      await stranger.get(`/v1${endpoint}`).expect(404);
      expect((await write(buyer, `${endpoint}/resolve`)).status).toBe(401);
      expect(
        (
          await write(buyer, '/auth/login', {
            email: 'rate-owner@example.invalid',
            password: 'Synthetic fixture credential',
          })
        ).status,
      ).toBe(200);
      await buyer
        .get('/v1/auth/context')
        .expect(200)
        .expect(({ body }) => expect(body.intentId).toBe(intent.body.id));
      await buyer
        .get(`/v1${endpoint}`)
        .expect(200)
        .expect(({ body }) => expect(body.rateId).toBe(pricedId));
      expect((await write(buyer, `${endpoint}/claim`)).status).toBe(200);
      expect((await write(buyer, `${endpoint}/resolve`)).body.error_code).toBe(
        'PROFESSIONAL_PROFILE_REQUIRED',
      );
      expect(
        (
          await write(
            buyer,
            '/me/professional-profile',
            { purpose: 'SOURCING' },
            'put',
          )
        ).status,
      ).toBe(200);
      expect(
        (
          await write(stranger, '/auth/login', {
            email: 'rate-other@example.invalid',
            password: 'Synthetic fixture credential',
          })
        ).status,
      ).toBe(200);
      expect((await write(stranger, `${endpoint}/claim`)).status).toBe(404);
      const authorized = await write(buyer, `${endpoint}/resolve`);
      expect(authorized.body).toMatchObject({
        destination: 'tel:+12025550128',
        eventId: expect.any(String),
      });
      const unverified = await api()
        .post('/v1/contact/mobile-intents')
        .set('Authorization', auth('unverified'))
        .send(input)
        .expect(200);
      await api()
        .post(`/v1/contact/mobile-intents/${unverified.body.id}/resolve`)
        .set('Authorization', auth('unverified'))
        .send({})
        .expect(403)
        .expect(({ body }) =>
          expect(body.error_code).toBe('PHONE_VERIFICATION_REQUIRED'),
        );

      const reset = () =>
        db.wholesaleRate.update({
          where: { id: pricedId },
          data: { status: 'APPROVED', ...bothDates },
        });
      for (const change of [
        { status: 'DRAFT' as const },
        {
          validFrom: new Date('2019-01-01'),
          validUntil: new Date('2020-01-01'),
        },
        { priceInrPerKg: '81.1234' },
      ]) {
        const pending = await write(buyer, '/contact/intents', input);
        const context = `/contact/intents/${pending.body.id}`;
        expect((await write(buyer, `${context}/claim`)).status).toBe(200);
        const prior = await db.wholesaleRate.findUniqueOrThrow({
          where: { id: pricedId },
          select: { updatedAt: true },
        });
        await db.wholesaleRate.update({
          where: { id: pricedId },
          data: {
            ...change,
            updatedAt:
              'priceInrPerKg' in change
                ? new Date(prior.updatedAt.getTime() + 1000)
                : prior.updatedAt,
          },
        });
        expect((await write(buyer, `${context}/resolve`)).body).toMatchObject({
          error_code: 'CONTACT_UNAVAILABLE',
        });
        await reset();
      }
    }, 30000);
  });

  describe('administrator rate moderation', () => {
    const adminOrigin = 'http://localhost:3001';
    const bridge = randomBytes(32).toString('base64');
    const bridgeHeaders = { origin: adminOrigin, 'x-admin-api-key': bridge };
    const queue = '/v1/admin/rate-reviews';
    const password = 'Synthetic rate reviewer credential';
    let reviewer: string;
    let reviewerId: string;
    let conflictedReviewer: string;

    const admin = (token = reviewer) => ({
      ...bridgeHeaders,
      authorization: `Bearer ${token}`,
    });
    const post = (path: string, body: object = {}) =>
      api().post(path).set('Authorization', auth()).send(body);
    const publicRate = (id: string) => api().get(`/v1/rates/${id}`);
    const findReview = async (id: string) => {
      const { body } = await api()
        .get(queue)
        .set(admin())
        .query({ company: 'OWNER-FIXTURE', product: 'Published-TEA' })
        .expect(200);
      const item = body.items.find(
        (row: { rateId: string }) => row.rateId === id,
      );
      expect(item).toBeDefined();
      return item as { id: string; version: number };
    };
    const decide = (
      review: { id: string; version: number },
      decision: string,
      reason?: string,
      token = reviewer,
    ) =>
      api()
        .post(`${queue}/${review.id}/decision`)
        .set(admin(token))
        .send({ decision, version: review.version, confirmed: true, reason });
    const submitNew = async (input = quote()) => {
      const { body } = await post(base(companyId), input).expect(201);
      const id = body.id as string;
      await post(`${base(companyId)}/${id}/submit`).expect(200);
      return {
        id,
        path: `${base(companyId)}/${id}`,
        review: await findReview(id),
      };
    };
    const enquiry = (id: string) =>
      api()
        .post('/v1/contact/mobile-intents')
        .set('Authorization', auth('other'))
        .send({
          companySlug: 'rate-owner-fixture',
          rateId: id,
          channel: 'PHONE',
        });
    const resolve = (id: string) =>
      api()
        .post(`/v1/contact/mobile-intents/${id}/resolve`)
        .set('Authorization', auth('other'))
        .send({});

    beforeAll(async () => {
      Object.assign(process.env, {
        ADMIN_BASE_URL: adminOrigin,
        ADMIN_API_SHARED_KEY: bridge,
        ADMIN_AUTH_SECRET: randomBytes(32).toString('hex'),
      });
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
      const supplier = await db.appUser.findUniqueOrThrow({
        where: { emailNormalized: 'rate-owner@example.invalid' },
      });
      const independent = await db.appUser.create({
        data: {
          issuer,
          providerSubject: randomUUID(),
          fullName: 'Independent rate reviewer',
          emailNormalized: 'rate-reviewer@example.invalid',
          phoneE164: '+12025550121',
          emailVerifiedAt: new Date(),
          phoneVerifiedAt: new Date(),
        },
      });
      for (const account of [supplier, independent]) {
        // The supplier already signed up through the marketplace; only the
        // independent reviewer needs a new Better Auth identity here.
        if (account.id === independent.id) {
          const signed = await identity.api.signUpEmail({
            body: {
              name: account.fullName,
              email: account.emailNormalized,
              password,
            },
          });
          await identity.api.verifyEmail({
            query: {
              token: new URL(confirmation).searchParams.get('token')!,
            },
          });
          await db.selfHostedUser.update({
            where: { id: signed.user.id },
            data: {
              appUserId: account.id,
              phoneE164: account.phoneE164,
              phoneVerifiedAt: new Date(),
            },
          });
        }
        await db.adminAccess.create({
          data: {
            userId: account.id,
            grantedBy: 'isolated fixture',
            reason: 'Rate moderation integration',
          },
        });
        const login = await api()
          .post('/v1/admin/auth/login')
          .set(bridgeHeaders)
          .send({
            email: account.emailNormalized,
            password:
              account.id === independent.id ? password : fixturePassword,
          })
          .expect(200);
        if (account.id === independent.id) {
          reviewer = login.body.accessToken;
          reviewerId = account.id;
        } else {
          conflictedReviewer = login.body.accessToken;
        }
      }
      const buyer = await db.appUser.findUniqueOrThrow({
        where: { emailNormalized: 'rate-other@example.invalid' },
      });
      await db.professionalProfile.upsert({
        where: { userId: buyer.id },
        create: { userId: buyer.id, purpose: 'SOURCING' },
        update: { purpose: 'SOURCING' },
      });
    });

    it('publishes the exact reviewed terms once, records the actor, and serves a protected approved enquiry', async () => {
      const { id, path, review } = await submitNew();
      await publicRate(id).expect(404);
      await api().get(queue).set(admin('fixture.owner')).expect(401);
      await api()
        .get(queue)
        .set(admin())
        .query({ company: 'no matches' })
        .expect(200)
        .expect(({ body }) => expect(body.items).toEqual([]));
      await api()
        .get(queue)
        .set(admin())
        .query({ page: 2 })
        .expect(200)
        .expect(({ body }) =>
          expect(body).toMatchObject({ page: 2, items: [] }),
        );
      await api()
        .get(`${queue}/${review.id}`)
        .set(admin())
        .expect(200)
        .expect(({ body }) =>
          expect(body).toMatchObject({
            current: null,
            approvalAvailable: true,
            proposed: {
              sku: quote().sku,
              priceInrPerKg: '1234567890.0123',
              minimumQuantity: '125.125',
            },
          }),
        );
      await decide(review, 'APPROVED', undefined, conflictedReviewer)
        .expect(403)
        .expect(({ body }) =>
          expect(body.error_code).toBe('REVIEW_CONFLICT_OF_INTEREST'),
        );
      await decide(
        { ...review, version: review.version + 1 },
        'APPROVED',
      ).expect(409);
      const results = await Promise.all([
        decide(review, 'APPROVED'),
        decide(review, 'APPROVED'),
      ]);
      expect(results.map(({ status }) => status).sort()).toEqual([204, 409]);
      await api()
        .get(queue)
        .set(admin())
        .query({ status: 'APPROVED', product: 'published' })
        .expect(200)
        .expect(({ body }) =>
          expect(body.items[0]).toMatchObject({ rateId: id, reviewerId }),
        );
      await api()
        .get(`${queue}/${review.id}`)
        .set(admin())
        .expect(200)
        .expect(({ body }) =>
          expect(body.history).toEqual([
            expect.objectContaining({
              reviewerId,
              status: 'APPROVED',
              reviewedAt: expect.any(String),
            }),
          ]),
        );
      await api()
        .get('/v1/rates')
        .query({ q: quote().sku })
        .expect(200)
        .expect(({ body }) =>
          expect(body.items).toEqual(
            expect.arrayContaining([expect.objectContaining({ id })]),
          ),
        );
      await publicRate(id)
        .expect(200)
        .expect(({ body }) => {
          expect(body).toMatchObject({
            priceInrPerKg: '1234567890.0123',
            minimumQuantity: '125.125',
          });
          expect(body).not.toHaveProperty('reviewerId');
        });
      await api()
        .get('/v1/companies/rate-owner-fixture')
        .expect(200)
        .expect(({ body }) => expect(body.verified).toBe(false));
      const contact = await enquiry(id).expect(200);
      expect(contact.body).toMatchObject({ rateId: id, channel: 'PHONE' });
      expect(contact.body).not.toHaveProperty('destination');
      await resolve(contact.body.id)
        .expect(200)
        .expect(({ body }) =>
          expect(body.destination).toBe('tel:+12025550128'),
        );
      await post(`${path}/unpublish`).expect(200);
    });

    it('lets an administrator take down a published quote with an audited reason', async () => {
      // The suite's earlier approvals use up the decision route's per-minute
      // allowance; start this test with a clean in-memory throttle window.
      resetRouteThrottles(app);
      const { id, path, review } = await submitNew();
      await decide(review, 'APPROVED').expect(204);
      await publicRate(id).expect(200);
      const takedown = (body: object, token = reviewer) =>
        api()
          .post(`${queue}/rates/${id}/takedown`)
          .set(admin(token))
          .send(body);
      // Authorization: no admin session, a marketplace bearer or no bridge key.
      await api()
        .post(`${queue}/rates/${id}/takedown`)
        .set(bridgeHeaders)
        .send({ reason: 'Misleading price', confirmed: true })
        .expect(401);
      await api()
        .post(`${queue}/rates/${id}/takedown`)
        .set('Authorization', auth())
        .send({ reason: 'Misleading price', confirmed: true })
        .expect((response) => expect([401, 403]).toContain(response.status));
      // A reason and explicit confirmation are required.
      for (const body of [
        { confirmed: true },
        { reason: '  ', confirmed: true },
        { reason: 'Misleading price' },
        { reason: 'Misleading price', confirmed: true, status: 'DRAFT' },
      ])
        await takedown(body).expect(422);
      await publicRate(id).expect(200);
      // A correction awaiting review must not linger in the queue afterwards.
      await api()
        .patch(path)
        .set('Authorization', auth())
        .send({ ...quote(), priceInrPerKg: '91.5000' })
        .expect(200);
      await post(`${path}/submit`).expect(200);
      const pending = await findReview(id);
      await takedown({
        reason: '  Price does not match the supplier catalogue.  ',
        confirmed: true,
      }).expect(204);
      expect(
        (await db.rateReview.findUniqueOrThrow({ where: { id: pending.id } }))
          .status,
      ).toBe('WITHDRAWN');
      await decide(pending, 'APPROVED').expect(409);
      await publicRate(id).expect(404);
      const stored = await db.wholesaleRate.findUniqueOrThrow({
        where: { id },
      });
      expect(stored.status).toBe('ARCHIVED');
      expect(stored.priceInrPerKg).not.toBeNull();
      const audit = await db.wholesaleRateTakedown.findMany({
        where: { rateId: id },
      });
      expect(audit).toEqual([
        expect.objectContaining({
          actorId: reviewerId,
          organizationId: companyId,
          reason: 'Price does not match the supplier catalogue.',
        }),
      ]);
      // Only a published quote can be taken down; repeats change nothing.
      await takedown({ reason: 'Again', confirmed: true })
        .expect(409)
        .expect(({ body }) =>
          expect(body.error_code).toBe('RATE_NOT_PUBLISHED'),
        );
      await api()
        .post(`${queue}/rates/${randomUUID()}/takedown`)
        .set(admin())
        .send({ reason: 'Unknown rate', confirmed: true })
        .expect(404);
      expect(
        await db.wholesaleRateTakedown.count({ where: { rateId: id } }),
      ).toBe(1);
    });

    it('keeps rejected offers private and reports reasons in Studio with a new submission version', async () => {
      const { id, path, review } = await submitNew();
      await decide(review, 'REJECTED', '   ').expect(422);
      await decide(review, 'CHANGES_REQUESTED').expect(422);
      await decide(review, 'REJECTED', 'Confirm the actual quantity.').expect(
        204,
      );
      await publicRate(id).expect(404);
      await api()
        .get(base(companyId))
        .set('Authorization', auth())
        .expect(200)
        .expect(({ body }) =>
          expect(
            body.find((rate: { id: string }) => rate.id === id),
          ).toMatchObject({
            status: 'REJECTED',
            reviewerReason: 'Confirm the actual quantity.',
            canEdit: true,
            canSubmit: false,
          }),
        );
      await post(`${path}/submit`).expect(409);
      await api()
        .patch(path)
        .set('Authorization', auth())
        .send({ ...quote(), priceInrPerKg: '' })
        .expect(200)
        .expect(({ body }) =>
          expect(body).toMatchObject({ status: 'DRAFT', priceInrPerKg: null }),
        );
      await post(`${path}/submit`).expect(200);
      const replacement = await findReview(id);
      expect(replacement.version).toBe(review.version + 1);
      await decide(replacement, 'APPROVED').expect(204);
      await publicRate(id)
        .expect(200)
        .expect(({ body }) => expect(body.priceInrPerKg).toBeNull());
      await post(`${path}/unpublish`).expect(200);
    });

    it('keeps an approved quote live through corrections and invalidates stale enquiries on replacement and withdrawal', async () => {
      const { id, path, review } = await submitNew();
      await decide(review, 'APPROVED').expect(204);
      const stale = await enquiry(id).expect(200);
      const edit = (priceInrPerKg: string) =>
        api()
          .patch(path)
          .set('Authorization', auth())
          .send({ ...quote(), priceInrPerKg });
      await edit('81.1234').expect(200);
      await post(`${path}/submit`).expect(200);
      const pending = await findReview(id);
      await api()
        .get(`${queue}/${pending.id}`)
        .set(admin())
        .expect(200)
        .expect(({ body }) =>
          expect(body).toMatchObject({
            current: { priceInrPerKg: '1234567890.0123' },
            proposed: { priceInrPerKg: '81.1234' },
          }),
        );
      await decide(
        pending,
        'CHANGES_REQUESTED',
        'Clarify the revised terms.',
      ).expect(204);
      await publicRate(id)
        .expect(200)
        .expect(({ body }) =>
          expect(body.priceInrPerKg).toBe('1234567890.0123'),
        );
      await api()
        .get(base(companyId))
        .set('Authorization', auth())
        .expect(200)
        .expect(({ body }) =>
          expect(
            body.find((rate: { id: string }) => rate.id === id),
          ).toMatchObject({
            status: 'CHANGES_REQUESTED',
            reviewerReason: 'Clarify the revised terms.',
            priceInrPerKg: '81.1234',
            currentApproved: { priceInrPerKg: '1234567890.0123' },
          }),
        );
      await edit('82.4321').expect(200);
      await post(`${path}/submit`).expect(200);
      const final = await findReview(id);
      await decide(final, 'APPROVED').expect(204);
      await publicRate(id)
        .expect(200)
        .expect(({ body }) => expect(body.priceInrPerKg).toBe('82.4321'));
      await resolve(stale.body.id).expect(409);
      const toWithdraw = await enquiry(id).expect(200);
      await edit('83.0001').expect(200);
      await post(`${path}/submit`).expect(200);
      const withdrawn = await findReview(id);
      await post(`${path}/unpublish`).expect(200);
      await decide(withdrawn, 'APPROVED').expect(409);
      await publicRate(id).expect(404);
      await resolve(toWithdraw.body.id).expect(409);
      await api()
        .get(`${queue}/${final.id}`)
        .set(admin())
        .expect(200)
        .expect(({ body }) =>
          expect(
            body.history.map((event: { status: string }) => event.status),
          ).toEqual(['WITHDRAWN', 'APPROVED', 'CHANGES_REQUESTED', 'APPROVED']),
        );
    });

    it('fails closed for revoked grants, future or expired rates, suspended companies and products, and demos', async () => {
      const current = await submitNew();
      await db.adminAccess.update({
        where: { userId: reviewerId },
        data: { revokedAt: new Date() },
      });
      try {
        await api().get(queue).set(admin()).expect(403);
        await decide(current.review, 'APPROVED').expect(403);
      } finally {
        await db.adminAccess.update({
          where: { userId: reviewerId },
          data: { revokedAt: null },
        });
      }
      const future = await submitNew({
        ...quote(),
        validFrom: '2099-01-01',
        validUntil: '2099-02-01',
      });
      await decide(future.review, 'APPROVED').expect(409);
      await decide(
        future.review,
        'REJECTED',
        'The start date is not current.',
      ).expect(204);
      await db.teaProduct.update({
        where: { id: productId },
        data: { status: 'SUSPENDED' },
      });
      try {
        await decide(current.review, 'APPROVED').expect(409);
      } finally {
        await db.teaProduct.update({
          where: { id: productId },
          data: { status: 'APPROVED' },
        });
      }
      await db.organization.update({
        where: { id: companyId },
        data: { isDemo: true },
      });
      try {
        await decide(current.review, 'APPROVED').expect(404);
        await api()
          .get(queue)
          .set(admin())
          .query({ company: 'rate-owner-fixture' })
          .expect(200)
          .expect(({ body }) => expect(body.items).toEqual([]));
      } finally {
        await db.organization.update({
          where: { id: companyId },
          data: { isDemo: false },
        });
      }
      await decide(current.review, 'APPROVED').expect(204);
      const intent = await enquiry(current.id).expect(200);
      for (const model of ['product', 'company'] as const) {
        const setStatus = async (status: 'SUSPENDED' | 'APPROVED') => {
          if (model === 'product')
            await db.teaProduct.update({
              where: { id: productId },
              data: { status },
            });
          else
            await db.organization.update({
              where: { id: companyId },
              data: { status },
            });
        };
        await setStatus('SUSPENDED');
        try {
          await publicRate(current.id).expect(404);
          await resolve(intent.body.id).expect(409);
        } finally {
          await setStatus('APPROVED');
        }
      }
      const { updatedAt } = await db.wholesaleRate.findUniqueOrThrow({
        where: { id: current.id },
      });
      await db.wholesaleRate.update({
        where: { id: current.id },
        data: {
          validFrom: new Date('2020-01-01'),
          validUntil: new Date('2020-02-01'),
          updatedAt,
        },
      });
      await publicRate(current.id).expect(404);
      await resolve(intent.body.id).expect(409);
      await api()
        .get(base(companyId))
        .set('Authorization', auth())
        .expect(200)
        .expect(({ body }) =>
          expect(
            body.find((rate: { id: string }) => rate.id === current.id),
          ).toMatchObject({ status: 'EXPIRED', canRevise: true }),
        );
      await post(`${current.path}/unpublish`).expect(200);
    });
    it('blocks old staging enquiries after reopening while ordinary enquiries keep working', async () => {
      const current = await submitNew();
      const rejected = await submitNew();
      await decide(
        rejected.review,
        'REJECTED',
        'Fixture offer declined.',
      ).expect(204);
      await decide(current.review, 'APPROVED').expect(204);

      const buyer = request.agent(app.getHttpServer());
      let cookieAlias: string | undefined;
      const write = async (path: string, body = {}) => {
        const csrf = (await buyer.get('/v1/auth/csrf').expect(200)).body
          .csrfToken;
        const mutation = buyer
          .post(`/v1${path}`)
          .set('origin', origin)
          .set('x-csrf-token', csrf);
        if (cookieAlias) mutation.set('Cookie', cookieAlias);
        return mutation.send(body);
      };
      const selection = { companySlug: 'rate-owner-fixture', channel: 'PHONE' };
      const ordinary = await api()
        .post('/v1/contact/mobile-intents')
        .set('Authorization', auth('other'))
        .send({ ...selection, productId })
        .expect(200);
      const previousRelease = process.env.STAGING_WHOLESALE_RATES;
      try {
        process.env.DEPLOYMENT_ENV = 'staging';
        process.env.STAGING_WHOLESALE_RATES = 'enabled';
        await publicRate(rejected.id).expect(404);
        await publicRate(current.id).expect(200);
        const native = await enquiry(current.id).expect(200);
        await resolve(native.body.id).expect(200);

        const web = await write('/contact/intents', {
          ...selection,
          rateId: current.id,
        });
        expect(web.status).toBe(200);
        const login = await write('/auth/login', {
          email: 'rate-other@example.invalid',
          password: 'Synthetic fixture credential',
        });
        expect(login.status).toBe(200);
        // This HTTP fixture started in test mode. After simulating staging at
        // request time, give the guard both names for the same signed session.
        const cookie = (login.headers['set-cookie'] as unknown as string[])
          .find((value) => value.startsWith('atm_sid='))!
          .split(';')[0]!;
        cookieAlias = `${cookie}; __Host-${cookie}`;
        const path = `/contact/intents/${web.body.id}`;
        expect((await write(`${path}/claim`)).status).toBe(200);

        delete process.env.STAGING_WHOLESALE_RATES;
        await publicRate(current.id).expect(404);
        await enquiry(current.id).expect(409);
        await buyer.get(`/v1${path}`).expect(409);
        expect((await write(`${path}/claim`)).status).toBe(409);
        expect((await write(`${path}/resolve`)).status).toBe(409);
        await resolve(native.body.id)
          .expect(409)
          .expect(({ body }) => expect(body).not.toHaveProperty('destination'));
        await resolve(ordinary.body.id).expect(200);

        process.env.STAGING_WHOLESALE_RATES = 'enabled';
        await publicRate(current.id).expect(200);
        await publicRate(rejected.id).expect(404);
        expect((await write(`${path}/claim`)).status).toBe(409);
        expect((await write(`${path}/resolve`)).status).toBe(409);
        await resolve(native.body.id).expect(409);
        await resolve(ordinary.body.id).expect(200);
        const fresh = await enquiry(current.id).expect(200);
        await resolve(fresh.body.id).expect(200);
        await db.organization.update({
          where: { id: companyId },
          data: { status: 'SUSPENDED' },
        });
        try {
          await publicRate(current.id).expect(404);
          await resolve(fresh.body.id).expect(409);
        } finally {
          await db.organization.update({
            where: { id: companyId },
            data: { status: 'APPROVED' },
          });
        }
        await post(`${current.path}/unpublish`).expect(200);
        await publicRate(current.id).expect(404);
        await resolve(fresh.body.id).expect(409);
      } finally {
        process.env.DEPLOYMENT_ENV = 'test';
        if (previousRelease === undefined)
          delete process.env.STAGING_WHOLESALE_RATES;
        else process.env.STAGING_WHOLESALE_RATES = previousRelease;
      }
    }, 30000);
  });
});
