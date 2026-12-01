import 'reflect-metadata';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/common/configure-app';
import { AdminAuthService } from '../src/admin/admin-auth.service';
import { AuthProvider } from '../src/auth/provider';
import { JwtVerifier } from '../src/auth/jwt-verifier';
import { createSelfHostedAuth } from '../src/auth/self-hosted/self-hosted-auth';
import type { SelfHostedDelivery } from '../src/auth/self-hosted/live-delivery';
import { TokenVault } from '../src/auth/token-vault';
import { DatabaseService } from '../src/database/database.module';
import { MediaStorageRouter } from '../src/studio/media.storage';

describe('company lifecycle', () => {
  const environment = { ...process.env };
  const origin = 'http://localhost:3001';
  const bridge = randomBytes(32).toString('base64');
  const headers = { origin, 'x-admin-api-key': bridge };
  const issuer = 'https://company-fixture.example.invalid/auth/v1';
  const ownerSubject = randomUUID();
  const ownerEmail = 'owner@company-fixture.example.invalid';
  const ownerPhone = '+919876000084';
  const buyer = 'Bearer fixture.owner';
  const root = '/v1/admin/companies';
  let app: INestApplication;
  let db: DatabaseService['client'];
  let auth: string;
  let adminId: string;
  let ownerId: string;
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
      MARKETPLACE_AUTH_PROVIDER: 'supabase',
      SUPABASE_URL: issuer.replace('/auth/v1', ''),
      SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_fixture',
      AUTH_SESSION_SECRET: randomBytes(32).toString('hex'),
      AUTH_TOKEN_ENCRYPTION_KEY: randomBytes(32).toString('base64'),
      WEB_BASE_URL: 'http://localhost:3000',
    });
    app = await NestFactory.create(AppModule, { logger: false });
    configureApp(app, 'http://localhost:3000');
    jest
      .spyOn(app.get(JwtVerifier), 'verify')
      .mockResolvedValue({ issuer, subject: ownerSubject });
    jest.spyOn(app.get(AuthProvider), 'getUser').mockResolvedValue({
      id: ownerSubject,
      email: ownerEmail,
      phone: ownerPhone,
      email_confirmed_at: '2025-01-01T00:00:00Z',
      phone_confirmed_at: '2025-01-01T00:00:00Z',
    });
    jest
      .spyOn(app.get(AuthProvider), 'signIn')
      .mockImplementation(async () => ({
        subject: ownerSubject,
        accessToken: 'fixture.owner',
        refreshToken: 'fixture-refresh',
        expiresAt: Math.floor(Date.now() / 1000) + 900,
      }));
    await app.init();
    db = app.get(DatabaseService).client;
    const owner = await db.appUser.create({
      data: {
        issuer,
        providerSubject: ownerSubject,
        fullName: 'Fixture Owner',
        emailNormalized: ownerEmail,
        phoneE164: ownerPhone,
        emailVerifiedAt: new Date(),
        phoneVerifiedAt: new Date(),
        professionalProfile: { create: { purpose: 'SOURCING' } },
      },
    });
    ownerId = owner.id;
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
    const email = 'admin@company-fixture.example.invalid';
    const phoneE164 = '+919876000085';
    const password = 'Synthetic company administrator credential';
    const account = await db.appUser.create({
      data: {
        issuer,
        providerSubject: randomUUID(),
        fullName: 'Lifecycle Reviewer',
        emailNormalized: email,
        phoneE164,
        emailVerifiedAt: new Date(),
        phoneVerifiedAt: new Date(),
        adminAccess: {
          create: {
            grantedBy: 'fixture',
            reason: 'Company lifecycle integration',
          },
        },
      },
    });
    adminId = account.id;
    const signed = await identity.api.signUpEmail({
      body: { name: account.fullName, email, password },
    });
    await identity.api.verifyEmail({
      query: { token: new URL(confirmation).searchParams.get('token')! },
    });
    await db.selfHostedUser.update({
      where: { id: signed.user.id },
      data: { appUserId: adminId, phoneE164, phoneVerifiedAt: new Date() },
    });
    const login = await api()
      .post('/v1/admin/auth/login')
      .set(headers)
      .send({ email, password })
      .expect(200);
    auth = `Bearer ${login.body.accessToken}`;
  });
  afterAll(async () => {
    try {
      if (db) {
        const slugs = ['guarded-lifecycle', 'demo-lifecycle'];
        await db.organization.updateMany({
          where: { slug: { in: slugs } },
          data: { status: 'DRAFT', publishedAt: null },
        });
        await db.region.updateMany({
          where: {
            slug: {
              in: [
                ...slugs,
                'company-lifecycle-main',
                'company-lifecycle-unaffected',
              ],
            },
          },
          data: { isActive: false },
        });
      }
    } finally {
      await app?.close();
      process.env = environment;
    }
  });
  const api = () => request(app.getHttpServer());
  const adminGet = (path: string) =>
    api()
      .get(path)
      .set({ ...headers, authorization: auth });
  const adminPost = (path: string, data: object, authorization = auth) =>
    api()
      .post(path)
      .set({ ...headers, authorization })
      .send(data);
  const company = async (slug: string, isDemo = false) => {
    const region = await db.region.create({
      data: { slug, name: 'Fixture region', countryCode: 'IN' },
    });
    return db.organization.create({
      data: {
        slug,
        publicName: slug,
        description: 'Disposable lifecycle fixture.',
        city: 'Assam',
        regionId: region.id,
        isDemo,
        status: 'APPROVED',
        publishedAt: new Date(),
        ...(isDemo
          ? {}
          : { memberships: { create: { userId: ownerId, role: 'OWNER' } } }),
      },
    });
  };
  const action = (
    data: { status: string; version: string },
    reason = 'Fixture publication safety decision',
  ) => ({
    expectedStatus: data.status,
    version: data.version,
    reason,
    confirmed: true,
  });
  const mobile = (slug: string, choice: object = {}) =>
    api()
      .post('/v1/contact/mobile-intents')
      .set('authorization', buyer)
      .send({ companySlug: slug, channel: 'PHONE', ...choice });
  const resolve = (id: string) =>
    api()
      .post(`/v1/contact/mobile-intents/${id}/resolve`)
      .set('authorization', buyer);
  const contact = async (organizationId: string) => {
    const id = randomUUID();
    return db.contactChannel.create({
      data: {
        id,
        organizationId,
        kind: 'PHONE',
        isActive: true,
        status: 'APPROVED',
        encryptedDestination: new TokenVault(
          Buffer.from(process.env.AUTH_TOKEN_ENCRYPTION_KEY!, 'base64'),
        ).seal('+919876000087', `contact:${id}`),
      },
    });
  };

  it('requires current admin authorization, confirmation, reason and version, and excludes demos', async () => {
    const org = await company('guarded-lifecycle');
    const demo = await company('demo-lifecycle', true);
    const path = `${root}/${org.id}`;
    await api().get(root).set(headers).expect(401);
    const row = (
      await adminGet(path)
        .expect(200)
        .expect('Cache-Control', 'private, no-store')
    ).body;
    await adminPost(`${path}/suspend`, action(row), buyer).expect(401);
    await api()
      .patch(`/v1/studio/organizations/${org.id}`)
      .set('authorization', buyer)
      .send({ status: 'SUSPENDED' })
      .expect(422);
    await adminGet(`${root}/${demo.id}`).expect(404);
    await adminPost(`${root}/${demo.id}/suspend`, action(row)).expect(404);
    await adminGet(root)
      .query({ q: 'lifecycle' })
      .expect(200)
      .expect(({ body }) =>
        expect(body.items.map((item: { id: string }) => item.id)).toEqual([
          org.id,
        ]),
      );
    await adminPost(`${path}/suspend`, action(row, '  ')).expect(422);
    await adminPost(`${path}/suspend`, {
      ...action(row),
      confirmed: false,
    }).expect(422);
    await adminPost(`${path}/suspend`, {
      ...action(row),
      version: '2020-01-01T00:00:00.000Z',
    }).expect(409);
    await db.adminAccess.update({
      where: { userId: adminId },
      data: { revokedAt: new Date() },
    });
    try {
      await adminGet(path).expect(403);
      await adminPost(`${path}/suspend`, action(row)).expect(403);
    } finally {
      await db.adminAccess.update({
        where: { userId: adminId },
        data: { revokedAt: null },
      });
    }
    await adminGet(path)
      .expect(200)
      .expect(({ body }) => expect(body.history).toEqual([]));
  });

  it('withdraws public surfaces, blocks review and burns only the target company intents across reactivation', async () => {
    const org = await company('company-lifecycle-main');
    const other = await company('company-lifecycle-unaffected');
    const supplier = `/v1/companies/${org.slug}`;
    const path = `${root}/${org.id}`;
    const teaType = await db.teaType.create({
      data: { slug: 'lifecycle-black', name: 'Lifecycle black' },
    });
    const product = await db.teaProduct.create({
      data: {
        organizationId: org.id,
        slug: 'published-tea',
        title: 'Published fixture tea',
        description: 'Fixture leaf.',
        teaTypeId: teaType.id,
        originId: org.regionId,
        status: 'APPROVED',
        publishedAt: new Date(),
      },
    });
    const rejected = await db.teaProduct.create({
      data: {
        organizationId: org.id,
        slug: 'rejected-tea',
        title: 'Rejected fixture tea',
        description: 'Fixture leaf.',
        teaTypeId: teaType.id,
        originId: org.regionId,
        status: 'REJECTED',
      },
    });
    const pendingProduct = await db.productReview.create({
      data: {
        organizationId: org.id,
        productId: product.id,
        version: 1,
        action: 'PUBLISH',
        status: 'IN_REVIEW',
        productUpdatedAt: product.updatedAt,
        title: 'Pending replacement',
        submittedById: ownerId,
        submittedAt: new Date(),
        proposed: {
          title: 'Pending replacement',
          description: product.description,
          teaTypeId: teaType.id,
          gradeId: null,
          originId: org.regionId,
          processingMethodId: null,
          specifications: {},
        },
        previous: {
          title: product.title,
          description: product.description,
          teaTypeId: teaType.id,
          gradeId: null,
          originId: org.regionId,
          processingMethodId: null,
          specifications: {},
        },
      },
    });
    const rate = (validUntil: string, status: 'APPROVED' | 'ARCHIVED') =>
      db.wholesaleRate.create({
        data: {
          organizationId: org.id,
          productId: product.id,
          teaTypeId: teaType.id,
          minimumQuantity: '10.000',
          minimumUnit: 'KG',
          validFrom: new Date('2020-01-01'),
          validUntil: new Date(validUntil),
          status,
          lastConfirmedAt: new Date(),
        },
      });
    const currentRate = await rate('2035-04-01', 'APPROVED');
    const expiredRate = await rate('2021-04-01', 'APPROVED');
    const archivedRate = await rate('2035-04-01', 'ARCHIVED');
    const rateTerms = {
      productId: product.id,
      teaTypeId: teaType.id,
      gradeId: null,
      sku: null,
      notes: null,
      minimumUnit: 'KG',
      priceInrPerKg: null,
      minimumQuantity: '10.000',
      validFrom: '2020-01-01',
      validUntil: '2035-04-01',
      productTitle: product.title,
      teaType: teaType.name,
      grade: null,
    };
    const pendingRate = await db.rateReview.create({
      data: {
        organizationId: org.id,
        rateId: currentRate.id,
        version: 1,
        status: 'IN_REVIEW',
        rateUpdatedAt: currentRate.updatedAt,
        previous: rateTerms,
        proposed: { ...rateTerms, minimumQuantity: '20.000' },
        productTitle: product.title,
        submittedById: ownerId,
        submittedAt: new Date(),
      },
    });
    const submittedAt = new Date(Date.now() - 120000);
    const reviewedAt = new Date(Date.now() - 60000);
    const badge = await db.businessVerification.create({
      data: {
        organizationId: org.id,
        version: 2,
        status: 'APPROVED',
        submittedAt,
        submittedById: ownerId,
        reviewerId: adminId,
        reviewedAt,
        expiresAt: new Date(Date.now() + 86400000),
      },
    });
    await db.businessVerification.create({
      data: {
        organizationId: org.id,
        version: 1,
        status: 'APPROVED',
        submittedById: ownerId,
        submittedAt: new Date('2020-01-01'),
        reviewerId: adminId,
        reviewedAt: new Date('2020-01-02'),
        expiresAt: new Date('2020-01-03'),
      },
    });
    const pendingBadge = await db.businessVerification.create({
      data: { organizationId: org.id, version: 3, submittedById: ownerId },
    });
    const pendingProfile = await db.organizationRevision.create({
      data: {
        organizationId: org.id,
        version: 1,
        status: 'IN_REVIEW',
        publicName: 'Unapproved company name',
        legalName: 'Fixture legal name',
        description: 'This profile must remain private.',
        city: org.city,
        regionId: org.regionId,
        countryCode: org.countryCode,
        createdByUserId: ownerId,
        submittedAt: new Date(),
      },
    });
    const png = Buffer.alloc(24);
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(png);
    png.write('IHDR', 12);
    png.writeUInt32BE(128, 16);
    png.writeUInt32BE(128, 20);
    const pdf = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n');
    const media = async (
      category: 'PRODUCT' | 'BROCHURE' | 'GALLERY',
      state: 'APPROVED' | 'REJECTED' | 'IN_REVIEW',
    ) => {
      const id = randomUUID();
      const document = category === 'BROCHURE';
      const bytes = document ? pdf : png;
      const key = `${org.id}/${id}.enc`;
      const asset = await db.mediaAsset.create({
        data: {
          id,
          organizationId: org.id,
          status: state,
          visibility: state === 'APPROVED' ? 'PUBLIC' : 'PRIVATE',
          provider: 'LOCAL',
          storageKey: key,
          providerAssetId: key,
          resourceType: document ? 'raw' : 'image',
          deliveryType: 'authenticated',
          category,
          mimeType: document ? 'application/pdf' : 'image/png',
          byteSize: bytes.length,
          width: document ? null : 128,
          height: document ? null : 128,
          altText: 'Synthetic media',
          license: 'Fixture only',
          originalFileName: document ? 'fixture.pdf' : 'fixture.png',
          sha256: createHash('sha256').update(bytes).digest('hex'),
          uploadedByUserId: ownerId,
        },
      });
      if (category === 'PRODUCT')
        await db.teaProductMedia.create({
          data: {
            organizationId: org.id,
            productId: product.id,
            mediaAssetId: id,
          },
        });
      else
        await db.organizationMedia.create({
          data: { organizationId: org.id, mediaAssetId: id, purpose: category },
        });
      if (document)
        await db.mediaReview.create({
          data: {
            organizationId: org.id,
            assetId: id,
            action: 'PUBLISH',
            status: 'APPROVED',
            assetUpdatedAt: asset.updatedAt,
            reviewedAt: new Date(),
            reviewerId: adminId,
            scanAccepted: true,
          },
        });
      return asset;
    };
    const image = await media('PRODUCT', 'APPROVED');
    const brochure = await media('BROCHURE', 'APPROVED');
    const removed = await media('GALLERY', 'REJECTED');
    const pendingAsset = await media('GALLERY', 'IN_REVIEW');
    const pendingMedia = await db.mediaReview.create({
      data: {
        organizationId: org.id,
        assetId: pendingAsset.id,
        action: 'PUBLISH',
        assetUpdatedAt: pendingAsset.updatedAt,
      },
    });
    const storage = jest
      .spyOn(app.get(MediaStorageRouter), 'read')
      .mockImplementation(async (_provider, _key, mime) =>
        mime === 'application/pdf' ? pdf : png,
      );
    await contact(org.id);
    await contact(other.id);
    const native = (
      await mobile(org.slug, { rateId: currentRate.id }).expect(200)
    ).body;
    const unrelated = (await mobile(other.slug).expect(200)).body;
    const browser = request.agent(app.getHttpServer());
    const web = async (route: string, data: object = {}) => {
      const csrf = (await browser.get('/v1/auth/csrf').expect(200)).body
        .csrfToken;
      return browser
        .post(`/v1${route}`)
        .set('origin', 'http://localhost:3000')
        .set('x-csrf-token', csrf)
        .send(data);
    };
    const browserIntent = (
      await await web('/contact/intents', {
        companySlug: org.slug,
        productId: product.id,
        channel: 'PHONE',
      })
    ).body;
    expect(browserIntent.productSlug).toBe(product.slug);
    expect(
      (
        await web('/auth/login', {
          email: ownerEmail,
          password: 'Synthetic login credential',
        })
      ).status,
    ).toBe(200);
    const publicItem = [
      `${supplier}/teas/${product.slug}`,
      `/v1/media/${image.id}`,
      `/v1/media/${brochure.id}`,
      `/v1/rates/${currentRate.id}`,
    ];
    try {
      await api()
        .get(supplier)
        .expect(200)
        .expect(({ body }) => expect(body.verified).toBe(true));
      for (const url of publicItem) await api().get(url).expect(200);
      const state = (await adminGet(path).expect(200)).body;
      const attempts = await Promise.all([
        adminPost(`${path}/suspend`, action(state)),
        adminPost(`${path}/suspend`, action(state)),
      ]);
      expect(attempts.map((item) => item.status).sort()).toEqual([204, 409]);
      await api().get(supplier).expect(404);
      for (const url of publicItem) await api().get(url).expect(404);
      expect(
        (await api().get('/v1/companies').query({ q: org.slug }).expect(200))
          .body.items,
      ).toEqual([]);
      expect(
        (await api().get('/v1/teas').query({ company: org.slug }).expect(200))
          .body.items,
      ).toEqual([]);
      expect(
        (await api().get('/v1/rates').query({ company: org.slug }).expect(200))
          .body.items,
      ).toEqual([]);
      await mobile(org.slug).expect(409);
      await resolve(native.id)
        .expect(410)
        .expect(({ body }) => expect(body.destination).toBeUndefined());
      expect(
        (await web(`/contact/intents/${browserIntent.id}/resolve`)).status,
      ).toBe(410);
      const source = (
        await api()
          .get(`/v1/studio/organizations/${org.id}`)
          .set('authorization', buyer)
          .expect(200)
      ).body;
      expect(source.status).toBe('SUSPENDED');
      expect(JSON.stringify(source)).not.toContain(
        'Fixture publication safety decision',
      );
      await adminPost(
        `/v1/admin/product-reviews/${pendingProduct.id}/decision`,
        { decision: 'APPROVED', version: 1, confirmed: true },
      ).expect(409);
      await adminPost(`/v1/admin/media-reviews/${pendingMedia.id}/decision`, {
        decision: 'APPROVED',
        version: pendingAsset.updatedAt.toISOString(),
        confirmed: true,
      }).expect(409);
      await adminPost(`/v1/admin/verifications/${pendingBadge.id}/decision`, {
        decision: 'APPROVED',
        version: 3,
        confirmed: true,
      }).expect(409);
      await adminPost(
        `/v1/admin/changes/revisions/${pendingProfile.id}/decision`,
        {
          decision: 'APPROVED',
          version: String(pendingProfile.version),
          confirmed: true,
        },
      ).expect(409);
      await adminPost(`/v1/admin/rate-reviews/${pendingRate.id}/decision`, {
        decision: 'APPROVED',
        version: 1,
        confirmed: true,
      }).expect(409);
      await adminPost(`/v1/admin/verifications/${badge.id}/decision`, {
        decision: 'REVOKED',
        version: 2,
        confirmed: true,
        reason: 'Fixture badge withdrawn',
      }).expect(204);
      await adminPost(`${path}/reactivate`, action(state)).expect(409);
      const suspended = (await adminGet(path).expect(200)).body;
      await adminPost(
        `${path}/reactivate`,
        action(suspended, 'Fixture clearance decision'),
      ).expect(204);
      await api()
        .get(supplier)
        .expect(200)
        .expect(({ body }) =>
          expect(body).toMatchObject({
            verified: false,
            publicName: org.publicName,
          }),
        );
      for (const url of publicItem) await api().get(url).expect(200);
      await api().get(`${supplier}/teas/${rejected.slug}`).expect(404);
      await api().get(`/v1/media/${removed.id}`).expect(404);
      await api().get(`/v1/rates/${expiredRate.id}`).expect(404);
      await api().get(`/v1/rates/${archivedRate.id}`).expect(404);
      await resolve(native.id).expect(410);
      expect(
        (await web(`/contact/intents/${browserIntent.id}/resolve`)).status,
      ).toBe(410);
      await resolve(unrelated.id).expect(200);
      const fresh = (
        await mobile(org.slug, { rateId: currentRate.id }).expect(200)
      ).body;
      expect(fresh.id).not.toBe(native.id);
      await resolve(fresh.id).expect(200);
      expect(
        await db.teaProduct.findUnique({ where: { id: product.id } }),
      ).toEqual(product);
      expect(
        await db.productReview.findUnique({ where: { id: pendingProduct.id } }),
      ).toEqual(pendingProduct);
      expect(
        await db.mediaReview.findUnique({ where: { id: pendingMedia.id } }),
      ).toEqual(pendingMedia);
      expect(
        await db.businessVerification.findUnique({
          where: { id: pendingBadge.id },
        }),
      ).toEqual(pendingBadge);
      expect(
        await db.organizationRevision.findUnique({
          where: { id: pendingProfile.id },
        }),
      ).toEqual(pendingProfile);
      expect(
        await db.rateReview.findUnique({ where: { id: pendingRate.id } }),
      ).toEqual(pendingRate);
      await adminGet(path)
        .expect(200)
        .expect(({ body }) => {
          expect(body.publishedAt).toBe(org.publishedAt!.toISOString());
          expect(body.history).toMatchObject([
            {
              previousStatus: 'SUSPENDED',
              resultingStatus: 'APPROVED',
              actorId: adminId,
              reason: 'Fixture clearance decision',
              createdAt: expect.any(String),
            },
            {
              previousStatus: 'APPROVED',
              resultingStatus: 'SUSPENDED',
              actorId: adminId,
              reason: 'Fixture publication safety decision',
              createdAt: expect.any(String),
            },
          ]);
        });
      await adminGet(`${root}/${other.id}`)
        .expect(200)
        .expect(({ body }) => expect(body.history).toEqual([]));
    } finally {
      storage.mockRestore();
      await db.organization.updateMany({
        where: { id: { in: [org.id, other.id] } },
        data: { status: 'DRAFT', publishedAt: null },
      });
      await db.teaType.update({
        where: { id: teaType.id },
        data: { isActive: false },
      });
    }
  }, 60000);
});
