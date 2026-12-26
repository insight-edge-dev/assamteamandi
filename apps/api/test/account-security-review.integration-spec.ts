import 'reflect-metadata';
import { randomBytes } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import request from 'supertest';
import { resetRouteThrottles } from './support/route-throttles';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/common/configure-app';
import { AdminAuthService } from '../src/admin/admin-auth.service';
import { DatabaseService } from '../src/database/database.module';
import {
  capturedDelivery,
  createMarketplaceIdentity,
  installMarketplaceDelivery,
  type CapturedDelivery,
  type FixtureIdentity,
} from './support/marketplace-identity';

/*
 * S82 account-security review (docs/97 section 4). Each test reproduces one
 * reviewed risk; the first failed before its fix in this phase.
 */
describe('S82 account security review', () => {
  const saved = { ...process.env };
  const origin = 'http://localhost:3001';
  const bridge = randomBytes(32).toString('base64');
  const headers = { origin, 'x-admin-api-key': bridge };
  let app: INestApplication;
  let db: DatabaseService['client'];
  let delivery: CapturedDelivery;
  let serial = 0;

  const api = () => request(app.getHttpServer());
  const bearer = (identity: { token: string }) => ({
    authorization: `Bearer ${identity.token}`,
  });
  const make = (label: string) => {
    serial += 1;
    return createMarketplaceIdentity(app, delivery, {
      email: `s82-sec-${label}@example.invalid`,
      phone: `+9198760850${String(serial).padStart(2, '0')}`,
      password: `Synthetic ${label} credential`,
    });
  };
  const administrator = async (label: string) => {
    const identity = await make(label);
    await db.adminAccess.create({
      data: {
        userId: identity.appUserId!,
        grantedBy: 'integration-test',
        reason: 'Synthetic administrator for the security review.',
      },
    });
    return identity;
  };
  const adminLogin = async (email: string, password: string) => {
    const login = await api()
      .post('/v1/admin/auth/login')
      .set(headers)
      .send({ email, password });
    expect(login.status).toBe(200);
    return `Bearer ${login.body.accessToken as string}`;
  };
  /** Lets the 60-second SMS cooldown pass (registration just sent a code). */
  const coolDown = () =>
    db.selfHostedPhoneQuota.updateMany({
      data: { sentAt: new Date(Date.now() - 120_000) },
    });
  const adminMe = (authorization: string) =>
    api()
      .get('/v1/admin/me')
      .set({ ...headers, authorization });

  beforeAll(async () => {
    const url = new URL(process.env.TEST_DATABASE_URL ?? '');
    if (
      process.env.NODE_ENV !== 'test' ||
      !url.pathname.startsWith('/assam_tea_mandi_test_')
    )
      throw new Error('Isolated database required.');
    Object.assign(process.env, {
      ADMIN_BASE_URL: origin,
      ADMIN_API_SHARED_KEY: bridge,
      ADMIN_AUTH_SECRET: randomBytes(32).toString('hex'),
      AUTH_SESSION_SECRET: randomBytes(32).toString('hex'),
      AUTH_TOKEN_ENCRYPTION_KEY: randomBytes(32).toString('base64'),
      WEB_BASE_URL: 'http://localhost:3000',
    });
    app = await NestFactory.create(AppModule, { logger: false });
    configureApp(app, 'http://localhost:3000');
    await app.init();
    db = app.get(DatabaseService).client;
    delivery = installMarketplaceDelivery(app).delivery;
    Reflect.set(app.get(AdminAuthService), 'delivery', capturedDelivery());
  });
  beforeEach(() => resetRouteThrottles(app));
  afterAll(async () => {
    await app?.close();
    process.env = saved;
  });

  it.each([true, false])(
    'a password change ends the identity’s admin sessions (sign out others: %s)',
    async (signOutOtherSessions) => {
      const identity = await administrator(`pw-admin-${signOutOtherSessions}`);
      const admin = await adminLogin(identity.email, identity.password);
      expect((await adminMe(admin)).status).toBe(200);
      const changed = await api()
        .post('/v1/me/security/password')
        .set(bearer(identity))
        .send({
          currentPassword: identity.password,
          newPassword: 'Synthetic rotated administrator credential',
          signOutOtherSessions,
        });
      expect(changed.status).toBe(200);
      // An admin session opened with the old password must not outlive it.
      expect((await adminMe(admin)).status).toBe(401);
      // The buyer session that made the change stays signed in.
      expect((await api().get('/v1/me').set(bearer(identity))).status).toBe(
        200,
      );
      await adminLogin(
        identity.email,
        'Synthetic rotated administrator credential',
      );
    },
  );

  it('an email change ends admin sessions, and admin sign-in follows the new address', async () => {
    const identity = await administrator('email-admin');
    const admin = await adminLogin(identity.email, identity.password);
    const newEmail = 's82-sec-email-admin-new@example.invalid';
    expect(
      (
        await api()
          .post('/v1/me/security/email/request')
          .set(bearer(identity))
          .send({ currentPassword: identity.password, newEmail })
      ).status,
    ).toBe(200);
    await new Promise((resolve) => setImmediate(resolve));
    const link = delivery.links.get(newEmail)!.at(-1)!;
    const agent = request.agent(app.getHttpServer());
    const csrf = (await agent.get('/v1/auth/csrf')).body.csrfToken as string;
    expect(
      (
        await agent
          .post('/v1/auth/email-change/confirm-link')
          .set('Origin', 'http://localhost:3000')
          .set('x-csrf-token', csrf)
          .send({ token: new URL(link).searchParams.get('token') })
      ).status,
    ).toBe(200);
    expect((await adminMe(admin)).status).toBe(401);
    const renewed = await adminLogin(newEmail, identity.password);
    expect((await adminMe(renewed)).body.email).toBe(newEmail);
    expect(
      (
        await api()
          .post('/v1/admin/auth/login')
          .set(headers)
          .send({ email: identity.email, password: identity.password })
      ).status,
    ).toBe(401);
  });

  it('two accounts confirming the same new phone at once: one wins, the other is refused', async () => {
    const [first, second] = await Promise.all([
      make('phone-race-a'),
      make('phone-race-b'),
    ]);
    const contested = '+919876085099';
    const requestChange = (identity: FixtureIdentity) =>
      api()
        .post('/v1/me/security/phone/request')
        .set(bearer(identity))
        .send({ currentPassword: identity.password, phone: contested });
    await coolDown();
    expect((await requestChange(first)).status).toBe(200);
    // Quotas are per destination too; let the cooldown pass for the second.
    await coolDown();
    expect((await requestChange(second)).status).toBe(200);
    const [codeA, codeB] = delivery.codes.get(contested)!.slice(-2);
    const verify = (identity: FixtureIdentity, code: string) =>
      api()
        .post('/v1/me/security/phone/verify')
        .set(bearer(identity))
        .send({ phone: contested, code });
    const results = await Promise.all([
      verify(first, codeA!),
      verify(second, codeB!),
    ]);
    expect(results.map((reply) => reply.status).sort()).toEqual([200, 409]);
    expect(await db.appUser.count({ where: { phoneE164: contested } })).toBe(1);
    expect(
      await db.selfHostedUser.count({ where: { phoneE164: contested } }),
    ).toBe(1);
    // The loser keeps the number it had.
    const loser = results[0]!.status === 409 ? first : second;
    expect(
      (
        await db.appUser.findUniqueOrThrow({
          where: { id: loser.appUserId! },
        })
      ).phoneE164,
    ).toBe(loser.phone);
  });

  it('the same phone code cannot be used twice, even concurrently', async () => {
    const identity = await make('phone-replay');
    const next = '+919876085098';
    await coolDown();
    expect(
      (
        await api()
          .post('/v1/me/security/phone/request')
          .set(bearer(identity))
          .send({ currentPassword: identity.password, phone: next })
      ).status,
    ).toBe(200);
    const code = delivery.codes.get(next)!.at(-1)!;
    const send = () =>
      api()
        .post('/v1/me/security/phone/verify')
        .set(bearer(identity))
        .send({ phone: next, code });
    const replies = await Promise.all([send(), send()]);
    expect(replies.map((reply) => reply.status).sort()).toEqual([200, 422]);
    expect(
      await db.accountSecurityEvent.count({
        where: { userId: identity.appUserId!, type: 'PHONE_CHANGED' },
      }),
    ).toBe(1);
  });
});
