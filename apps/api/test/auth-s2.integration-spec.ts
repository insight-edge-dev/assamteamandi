import 'reflect-metadata';
import { randomBytes, randomUUID } from 'node:crypto';
import { NestFactory } from '@nestjs/core';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/common/configure-app';
import { ApiProblem } from '../src/common/api-problem';
import { DatabaseService } from '../src/database/database.module';
import { JwtVerifier } from '../src/auth/jwt-verifier';
import { AuthProvider } from '../src/auth/provider';
import { TokenVault } from '../src/auth/token-vault';
import { MarketplaceAuth } from '../src/auth/self-hosted/marketplace-auth';
import type { SelfHostedDelivery } from '../src/auth/self-hosted/live-delivery';
import { linkExistingAccount } from '../src/auth/self-hosted/link-existing-account';

const origin = 'http://localhost:3000';
const issuer = 'https://legacy-fixture.example/auth/v1';
const legacySubject = randomUUID();
const password = 'Only a synthetic fixture password';
const legacyBearer = 'Bearer synthetic.legacy.jwt';

describe('Better Auth marketplace cutover through NestJS', () => {
  let app: INestApplication;
  let db: DatabaseService['client'];
  let publishedFixture: { id: string; regionId: string } | undefined;
  let fixtureTeaTypeId: string | undefined;
  const before = { ...process.env };
  const encryptionKey = randomBytes(32);
  const emailLinks = new Map<string, string>();
  const codes = new Map<string, string>();
  const delivery: SelfHostedDelivery = {
    baseURL: 'http://localhost:4000',
    secret: randomBytes(32).toString('hex'),
    otpKey: randomBytes(32),
    email: {
      async sendLink({ to, purpose, link }) {
        emailLinks.set(`${purpose}:${to}`, link);
      },
    },
    sms: {
      async sendVerificationCode({ to, code }) {
        codes.set(to, code);
      },
    },
  };
  beforeAll(async () => {
    const url = new URL(process.env.TEST_DATABASE_URL ?? '');
    if (
      process.env.NODE_ENV !== 'test' ||
      process.env.DEPLOYMENT_ENV !== 'test' ||
      process.env.DATABASE_URL !== url.href ||
      url.port !== '5433' ||
      !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
      !/^\/assam_tea_mandi_test_[a-f0-9]{12}$/.test(url.pathname)
    ) {
      throw new Error('Isolated test database required.');
    }
    Object.assign(process.env, {
      MARKETPLACE_AUTH_PROVIDER: 'better-auth',
      AUTH_SESSION_SECRET: randomBytes(32).toString('hex'),
      AUTH_TOKEN_ENCRYPTION_KEY: encryptionKey.toString('base64'),
      SUPABASE_URL: 'https://legacy-fixture.example',
      SUPABASE_PUBLISHABLE_KEY: 'synthetic-publishable-fixture',
      WEB_BASE_URL: origin,
    });
    app = await NestFactory.create(AppModule, { logger: false });
    configureApp(app, origin);
    db = app.get(DatabaseService).client;
    jest
      .spyOn(app.get(JwtVerifier), 'verify')
      .mockImplementation(async (token) => {
        if (token !== legacyBearer.slice(7))
          throw new ApiProblem('AUTH_REQUIRED', 'Please sign in.', 401);
        return { issuer, subject: legacySubject };
      });
    jest.spyOn(app.get(AuthProvider), 'getUser').mockResolvedValue({
      id: legacySubject,
      email: 'existing-s2@fixture.example',
      phone: '+919876000002',
      email_confirmed_at: new Date().toISOString(),
      phone_confirmed_at: new Date().toISOString(),
    });
    await app.init();
  });
  afterAll(async () => {
    try {
      // Other suites share the disposable database and assert exact public discovery counts.
      if (publishedFixture) {
        await db.organization.update({
          where: { id: publishedFixture.id },
          data: { status: 'DRAFT', publishedAt: null },
        });
        await db.region.update({
          where: { id: publishedFixture.regionId },
          data: { isActive: false },
        });
      }
      if (fixtureTeaTypeId)
        await db.teaType.update({
          where: { id: fixtureTeaTypeId },
          data: { isActive: false },
        });
    } finally {
      await app?.close();
      process.env = before;
    }
  });
  beforeEach(() => {
    Reflect.set(app.get(MarketplaceAuth), 'delivery', delivery);
  });

  function browser() {
    const agent = request.agent(app.getHttpServer());
    return {
      agent,
      async post(path: string, data: object) {
        const { body } = await agent.get('/v1/auth/csrf').expect(200);
        return agent
          .post(`/v1${path}`)
          .set('origin', origin)
          .set('x-csrf-token', body.csrfToken)
          .send(data);
      },
    };
  }
  async function register(
    client: ReturnType<typeof browser>,
    email: string,
    phone: string,
  ) {
    expect(
      (
        await client.post('/auth/register', {
          email,
          phone,
          password,
          fullName: 'Fixture Account',
        })
      ).status,
    ).toBe(200);
    const link = new URL(emailLinks.get(`verify-email:${email}`)!);
    return link.searchParams.get('token')!;
  }
  async function login(
    client: ReturnType<typeof browser>,
    email: string,
    credential = password,
  ) {
    return client.post('/auth/login', { email, password: credential });
  }

  it('fails closed when live providers are unavailable and does not fall back to legacy login', async () => {
    Reflect.set(app.get(MarketplaceAuth), 'delivery', null);
    const client = browser();
    expect((await client.agent.get('/v1/auth/status')).body).toMatchObject({
      authenticationAvailable: false,
      sessionAvailable: true,
      phoneVerificationAvailable: false,
      emailLinks: true,
    });
    expect((await login(client, 'disabled@fixture.example')).status).toBe(503);
    await client.agent.get('/v1/health').expect(200);
  });

  it('enforces CSRF and dual verification, provisions a buyer, and revokes relay and provider sessions', async () => {
    const email = 'new-s2@fixture.example';
    const phone = '+919876000001';
    const client = browser();
    await client.agent
      .post('/v1/AUTH/register')
      .set('origin', 'https://other.example')
      .send({ email, password, phone, fullName: 'Fixture Account' })
      .expect(403);
    const token = await register(client, email, phone);
    expect((await login(client, email)).body.error_code).toBe(
      'EMAIL_VERIFICATION_REQUIRED',
    );
    expect(
      (await client.post('/auth/email/confirm-link', { token })).status,
    ).toBe(200);
    await client.agent.get('/v1/me').expect(401);
    const signedIn = await login(client, email);
    expect(signedIn.status).toBe(200);
    expect(signedIn.body).toMatchObject({
      id: null,
      phone,
      nextStep: 'verify-phone',
    });
    const cookies = signedIn.headers['set-cookie'] as unknown as string[];
    expect(cookies).toHaveLength(1);
    expect(cookies[0]).toMatch(/^atm_sid=.*; Path=\/;.*HttpOnly; SameSite=Lax/);
    expect(signedIn.headers['set-auth-token']).toBeUndefined();
    await client.agent.get('/v1/studio/organizations').expect(403);
    expect((await client.post('/auth/phone/request', { phone })).status).toBe(
      200,
    );
    const confirmed = await client.post('/auth/phone/verify', {
      phone,
      code: codes.get(phone),
    });
    expect(confirmed.status).toBe(200);
    const actor = confirmed.body.id as string;
    expect(confirmed.body).toMatchObject({
      emailVerified: true,
      phoneVerified: true,
      nextStep: 'professional-profile',
    });
    const local = await db.selfHostedUser.findUniqueOrThrow({
      where: { email },
    });
    expect(local).toMatchObject({
      appUserId: actor,
      phoneE164: phone,
      phoneVerifiedAt: expect.any(Date),
    });
    await expect(
      db.appUser.findUniqueOrThrow({ where: { id: actor } }),
    ).resolves.toMatchObject({
      phoneE164: phone,
      phoneVerifiedAt: expect.any(Date),
    });
    expect(
      await db.organizationMembership.count({ where: { userId: actor } }),
    ).toBe(0);
    expect(await db.adminAccess.count({ where: { userId: actor } })).toBe(0);
    const { body: csrf } = await client.agent.get('/v1/auth/csrf').expect(200);
    await client.agent
      .patch('/v1/me')
      .set('origin', origin)
      .set('x-csrf-token', csrf.csrfToken)
      .send({ fullName: 'Updated Fixture Account' })
      .expect(200);
    const profileResponse = await client.agent
      .put('/v1/me/professional-profile')
      .set('origin', origin)
      .set('x-csrf-token', csrf.csrfToken)
      .send({ purpose: 'SOURCING' })
      .expect(200);
    expect(profileResponse.body).toMatchObject({
      id: actor,
      nextStep: 'ready',
      professionalProfile: { purpose: 'SOURCING' },
    });
    const persisted = await client.agent.get('/v1/me').expect(200);
    expect(persisted.body).toMatchObject({
      id: actor,
      fullName: 'Updated Fixture Account',
      nextStep: 'ready',
      professionalProfile: { purpose: 'SOURCING' },
    });
    const relay = await db.authCredential.findFirstOrThrow({
      where: { providerSubject: local.id },
    });
    const credential = JSON.parse(
      new TokenVault(encryptionKey).open(
        relay.encryptedTokens,
        relay.sessionId,
      ),
    ) as { accessToken: string };
    expect(relay.encryptedTokens).not.toContain(credential.accessToken);
    await request(app.getHttpServer())
      .get('/v1/me')
      .set('Authorization', `Bearer ${credential.accessToken}`)
      .expect(401);
    expect((await client.post('/auth/logout', {})).status).toBe(200);
    await client.agent.get('/v1/me').expect(401);
    expect(
      await db.selfHostedSession.count({ where: { userId: local.id } }),
    ).toBe(0);
    expect(
      await db.authCredential.count({ where: { providerSubject: local.id } }),
    ).toBe(0);

    const first = browser();
    const second = browser();
    expect((await login(first, email)).status).toBe(200);
    expect((await login(second, email)).status).toBe(200);
    expect((await first.post('/auth/recovery/request', { email })).status).toBe(
      200,
    );
    const recovery = new URL(
      emailLinks.get(`reset-password:${email}`)!,
    ).pathname
      .split('/')
      .at(-1)!;
    const newPassword = 'Another synthetic fixture password';
    expect(
      (
        await browser().post('/auth/recovery/confirm-link', {
          token: recovery,
          password: newPassword,
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await browser().post('/auth/recovery/confirm-link', {
          token: recovery,
          password,
        })
      ).status,
    ).toBe(400);
    await first.agent.get('/v1/me').expect(401);
    await second.agent.get('/v1/me').expect(401);
    expect((await login(first, email, newPassword)).body.id).toBe(actor);

    process.env.MARKETPLACE_AUTH_PROVIDER = 'supabase';
    try {
      await first.agent.get('/v1/me').expect(401);
    } finally {
      process.env.MARKETPLACE_AUTH_PROVIDER = 'better-auth';
    }
  }, 20_000);

  it('links an explicitly mapped account, preserves manufacturer ownership and exact contact intent', async () => {
    const email = 'existing-s2@fixture.example';
    const phone = '+919876000002';
    const account = await db.appUser.create({
      data: {
        issuer,
        providerSubject: legacySubject,
        fullName: 'Existing Owner',
        emailNormalized: email,
        phoneE164: phone,
        emailVerifiedAt: new Date(),
        phoneVerifiedAt: new Date(),
        professionalProfile: { create: { purpose: 'SOURCING' } },
      },
    });
    const organization = await db.organization.create({
      data: {
        slug: 's2-approved-supplier',
        publicName: 'Synthetic S2 supplier',
        description: 'Isolated auth fixture.',
        city: 'Guwahati',
        status: 'APPROVED',
        publishedAt: new Date(),
        region: {
          create: {
            slug: 's2-region',
            name: 'Fixture Region',
            countryCode: 'IN',
          },
        },
        memberships: { create: { userId: account.id, role: 'OWNER' } },
      },
    });
    publishedFixture = organization;
    const teaType = await db.teaType.create({
      data: { slug: 's2-tea-type', name: 'Fixture Type' },
    });
    fixtureTeaTypeId = teaType.id;
    const product = await db.teaProduct.create({
      data: {
        organizationId: organization.id,
        slug: 's2-supplier-tea',
        title: 'Synthetic tea',
        description: 'Test product.',
        status: 'APPROVED',
        publishedAt: new Date(),
        originId: organization.regionId,
        teaTypeId: teaType.id,
      },
    });
    const channel = await db.contactChannel.create({
      data: {
        organizationId: organization.id,
        kind: 'PHONE',
        status: 'APPROVED',
        isActive: true,
        encryptedDestination: 'fixture',
      },
    });
    await db.contactChannel.update({
      where: { id: channel.id },
      data: {
        encryptedDestination: new TokenVault(encryptionKey).seal(
          '+919876000003',
          `contact:${channel.id}`,
        ),
      },
    });
    const client = browser();
    const selected = await client.post('/contact/intents', {
      companySlug: organization.slug,
      productId: product.id,
      channel: 'PHONE',
    });
    expect(selected.status).toBe(200);
    const intent = selected.body.id as string;
    const token = await register(client, email, phone);
    expect(
      (await client.post('/auth/email/confirm-link', { token })).status,
    ).toBe(200);
    expect((await login(client, email)).status).toBe(200);
    await client.agent.get('/v1/studio/organizations').expect(403);
    expect((await client.post('/auth/phone/request', { phone })).status).toBe(
      409,
    );
    expect(
      (await client.post(`/contact/intents/${intent}/claim`, {})).status,
    ).toBe(403);
    expect(
      (await client.post(`/contact/intents/${intent}/resolve`, {})).status,
    ).toBe(404);
    const local = await db.selfHostedUser.findUniqueOrThrow({
      where: { email },
    });
    const mapping = {
      identityId: local.id,
      appUserId: account.id,
      legacySubject,
      legacyIssuer: issuer,
    };
    await expect(
      linkExistingAccount(db, { ...mapping, legacySubject: randomUUID() }),
    ).rejects.toMatchObject({
      code: 'IDENTITY_RECONCILIATION_REQUIRED',
    });
    await linkExistingAccount(db, mapping);
    expect((await client.post('/auth/phone/request', { phone })).status).toBe(
      200,
    );
    expect(
      (
        await client.post('/auth/phone/verify', {
          phone,
          code: codes.get(phone),
        })
      ).body.id,
    ).toBe(account.id);
    const context = await client.agent.get('/v1/auth/context').expect(200);
    expect(context.body).toMatchObject({ intentId: intent });
    const target = await client.agent
      .get(`/v1/contact/intents/${intent}`)
      .expect(200);
    expect(target.body).toMatchObject({
      companySlug: organization.slug,
      productSlug: product.slug,
      channel: 'PHONE',
    });
    await browser().agent.get(`/v1/contact/intents/${intent}`).expect(404);
    expect(
      await db.contactIntent.findUnique({ where: { id: intent } }),
    ).toMatchObject({
      ownerIssuer: issuer,
      ownerSubject: legacySubject,
      productId: product.id,
      channelId: channel.id,
    });
    const resolution = await client.post(
      `/contact/intents/${intent}/resolve`,
      {},
    );
    expect(resolution.status).toBe(200);
    expect(resolution.body.destination).toBe('tel:+919876000003');
    await client.agent
      .get(`/v1/studio/organizations/${organization.id}`)
      .expect(200);
    expect(await db.appUser.count({ where: { emailNormalized: email } })).toBe(
      1,
    );
    expect(
      (
        await db.organizationMembership.findFirstOrThrow({
          where: { userId: account.id },
        })
      ).role,
    ).toBe('OWNER');
    await request(app.getHttpServer())
      .get('/v1/me')
      .set('Authorization', legacyBearer)
      .expect(401);

    const returningBuyer = browser();
    const expiredSelection = await returningBuyer.post('/contact/intents', {
      companySlug: organization.slug,
      productId: product.id,
      channel: 'PHONE',
    });
    expect(expiredSelection.status).toBe(200);
    const expiredId = expiredSelection.body.id as string;
    await db.contactIntent.update({
      where: { id: expiredId },
      data: {
        createdAt: new Date(Date.now() - 120_000),
        expiresAt: new Date(Date.now() - 60_000),
      },
    });
    expect((await login(returningBuyer, email)).body.nextStep).toBe('ready');
    const restored = await returningBuyer.agent
      .get('/v1/auth/context')
      .expect(200);
    expect(restored.body).not.toHaveProperty('intentId');
    await returningBuyer.agent
      .get(`/v1/contact/intents/${expiredId}`)
      .expect(410);
  }, 20_000);

  it('keeps email-only staging verification and recovery generic and phone verification unavailable', async () => {
    const email = 'email-only@fixture.example';
    const unknown = 'unknown-email-only@fixture.example';
    const phone = '+919876000005';
    const market = app.get(MarketplaceAuth);
    Reflect.set(market, 'runtime', undefined);
    Reflect.set(market, 'delivery', {
      ...delivery,
      emailOnlyRecipient: email,
      sms: null,
    });
    const client = browser();
    try {
      await client.agent
        .get('/v1/auth/status')
        .expect(200)
        .expect(({ body }) =>
          expect(body).toMatchObject({
            authenticationAvailable: true,
            phoneVerificationAvailable: false,
          }),
        );
      const token = await register(client, email, phone);
      expect(
        (
          await client.post('/auth/register', {
            email: unknown,
            phone,
            password,
            fullName: 'Unknown Fixture',
          })
        ).status,
      ).toBe(200);
      expect(
        await db.selfHostedUser.findUnique({ where: { email: unknown } }),
      ).toBeNull();
      const resend = await client.post('/auth/email/resend', { email });
      expect(resend.status).toBe(200);
      expect(
        (await client.post('/auth/email/resend', { email: unknown })).body,
      ).toEqual(resend.body);
      expect(emailLinks.has(`verify-email:${unknown}`)).toBe(false);
      expect(
        (
          await client.post('/auth/email/confirm-link', {
            token: 'invalid.fixture.verification.token',
          })
        ).status,
      ).toBe(400);
      expect(
        (await client.post('/auth/email/confirm-link', { token })).status,
      ).toBe(200);
      expect(
        await db.selfHostedUser.findUnique({ where: { email } }),
      ).toMatchObject({
        emailVerified: true,
        phoneVerifiedAt: null,
        appUserId: null,
      });
      expect((await login(client, email)).body).toMatchObject({
        nextStep: 'verify-phone',
      });
      expect((await client.post('/auth/phone/request', { phone })).status).toBe(
        503,
      );
      await client.agent.get('/v1/studio/organizations').expect(403);
      const recovery = await client.post('/auth/recovery/request', { email });
      expect(recovery.status).toBe(200);
      expect(
        (await client.post('/auth/recovery/request', { email: unknown })).body,
      ).toEqual(recovery.body);
      expect(emailLinks.has(`reset-password:${unknown}`)).toBe(false);
      for (let count = 0; count < 18; count++)
        expect(
          (await client.post('/auth/email/resend', { email: unknown })).status,
        ).toBe(200);
      expect(
        (await client.post('/auth/email/resend', { email: unknown })).status,
      ).toBe(429);
    } finally {
      Reflect.set(market, 'runtime', undefined);
      Reflect.set(market, 'delivery', delivery);
    }
  }, 30_000);
});
