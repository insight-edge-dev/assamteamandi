import 'reflect-metadata';
import { randomBytes, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import request from 'supertest';
import { resetRouteThrottles } from './support/route-throttles';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/common/configure-app';
import { DatabaseService } from '../src/database/database.module';
import { MarketplaceAuth } from '../src/auth/self-hosted/marketplace-auth';
import { emailChangeDailyLimit } from '../src/account/account-security.service';
import { seedDemo } from '../prisma/demo';
import {
  createMarketplaceIdentity,
  freshToken,
  installMarketplaceDelivery,
  type CapturedDelivery,
  type FixtureIdentity,
} from './support/marketplace-identity';

/*
 * S82 secure email-address change. The current address keeps working until
 * the link sent to the new one is confirmed; both identity records move
 * together; the account id and everything keyed by it stay put. Covers
 * supersession, expiry, replay, races, enumeration, CSRF and the
 * cancellation paths (password change, reset, deletion).
 */
describe('S82 email address change', () => {
  const web = 'http://localhost:3000';
  const saved = { ...process.env };
  let app: INestApplication;
  let db: DatabaseService['client'];
  let delivery: CapturedDelivery;
  let serial = 0;

  const server = () => app.getHttpServer();
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  const as = (identity: { token: string }) => ({
    get: (path: string) =>
      request(server()).get(`/v1${path}`).set(bearer(identity.token)),
    post: (path: string, body: object = {}) =>
      request(server())
        .post(`/v1${path}`)
        .set(bearer(identity.token))
        .send(body),
  });
  /** A browser with no session: what opening the emailed link looks like. */
  const openLink = async (token: string, agent = request.agent(server())) => {
    const csrf = (await agent.get('/v1/auth/csrf')).body.csrfToken as string;
    return agent
      .post('/v1/auth/email-change/confirm-link')
      .set('Origin', web)
      .set('x-csrf-token', csrf)
      .send({ token });
  };
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  /** The token from the newest change-email link sent to `address`. */
  const changeToken = async (address: string) => {
    await settle();
    const link = delivery.links
      .get(address)
      ?.filter((value) => value.includes('/v1/auth/email-change/confirm'))
      .at(-1);
    return link ? new URL(link).searchParams.get('token') : null;
  };
  const make = (label: string) => {
    serial += 1;
    return createMarketplaceIdentity(app, delivery, {
      email: `s82-ec-${label}@example.invalid`,
      phone: `+9198760830${String(serial).padStart(2, '0')}`,
      password: `Synthetic ${label} credential`,
    });
  };
  const requestChange = (identity: FixtureIdentity, newEmail: string) =>
    as(identity).post('/me/security/email/request', {
      currentPassword: identity.password,
      newEmail,
    });

  beforeAll(async () => {
    const url = new URL(process.env.TEST_DATABASE_URL ?? '');
    if (
      process.env.NODE_ENV !== 'test' ||
      !url.pathname.startsWith('/assam_tea_mandi_test_')
    )
      throw new Error('Isolated database required.');
    Object.assign(process.env, {
      AUTH_SESSION_SECRET: randomBytes(32).toString('hex'),
      AUTH_TOKEN_ENCRYPTION_KEY: randomBytes(32).toString('base64'),
      WEB_BASE_URL: web,
    });
    app = await NestFactory.create(AppModule, { logger: false });
    configureApp(app, web);
    await app.init();
    db = app.get(DatabaseService).client;
    delivery = installMarketplaceDelivery(app).delivery;
    await seedDemo(db);
  });
  beforeEach(() => resetRouteThrottles(app));
  afterAll(async () => {
    await app?.close();
    process.env = saved;
  });

  it('validates the request and re-confirms the current password', async () => {
    const identity = await make('validate');
    const me = as(identity);
    expect(
      (
        await me.post('/me/security/email/request', {
          currentPassword: identity.password,
          newEmail: 'not-an-address',
        })
      ).status,
    ).toBe(422);
    expect(
      (await requestChange(identity, identity.email.toUpperCase())).body
        .error_code,
    ).toBe('EMAIL_UNCHANGED');
    expect(
      (
        await me.post('/me/security/email/request', {
          currentPassword: 'Wrong synthetic credential',
          newEmail: 's82-ec-validate-new@example.invalid',
        })
      ).body.error_code,
    ).toBe('AUTH_REJECTED');
    // Unauthenticated callers are refused before anything is checked.
    expect(
      (
        await request(server())
          .post('/v1/me/security/email/request')
          .send({ currentPassword: 'x', newEmail: 'a@example.invalid' })
      ).status,
    ).toBe(401);
    expect(
      await db.emailChangeRequest.count({
        where: { userId: identity.appUserId! },
      }),
    ).toBe(0);
  });

  it('keeps the old address until the new one is confirmed, then moves both records and preserves the account', async () => {
    const identity = await make('happy');
    const accountId = identity.appUserId!;
    const newEmail = 's82-ec-happy-new@example.invalid';
    // Things keyed by the account id that must survive the change.
    const demo = await db.organization.findFirstOrThrow({
      where: { isDemo: true, status: 'APPROVED' },
    });
    await db.savedSupplier.create({
      data: { userId: accountId, organizationId: demo.id },
    });
    await db.organizationMembership.create({
      data: { userId: accountId, organizationId: demo.id, role: 'OWNER' },
    });
    await db.adminAccess.create({
      data: {
        userId: accountId,
        grantedBy: 'integration-test',
        reason: 'Synthetic grant for preservation check.',
      },
    });
    const other = request.agent(server());
    const csrf = (await other.get('/v1/auth/csrf')).body.csrfToken as string;
    expect(
      (
        await other
          .post('/v1/auth/login')
          .set('Origin', web)
          .set('x-csrf-token', csrf)
          .send({ email: identity.email, password: identity.password })
      ).status,
    ).toBe(200);
    // A reset link sent to the old inbox before the change.
    await app.get(MarketplaceAuth).requestRecovery(identity.email);
    const resetLink = delivery.links.get(identity.email)!.at(-1)!;
    const resetToken = /reset-password\/([^/?]+)/.exec(resetLink)![1]!;

    const started = await requestChange(identity, newEmail);
    expect(started.status).toBe(200);
    expect(started.body.message).toContain(newEmail);
    const token = await changeToken(newEmail);
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(delivery.notices.get(identity.email)).toContain(
      'email-change-requested',
    );
    // Only the digest is stored.
    const stored = await db.emailChangeRequest.findFirstOrThrow({
      where: { userId: accountId },
    });
    expect(stored.tokenHash).not.toBe(token);
    expect(stored.status).toBe('PENDING');
    const pending = await as(identity).get('/me/security');
    expect(pending.body).toMatchObject({
      emailChange: 'available',
      pendingEmailChange: { email: newEmail },
    });
    // Still the old address until confirmation.
    await freshToken(app, identity);
    await expect(
      freshToken(app, { email: newEmail, password: identity.password }),
    ).rejects.toBeTruthy();

    const confirmed = await openLink(token!);
    expect(confirmed.status).toBe(200);
    const [person, self] = await Promise.all([
      db.appUser.findUniqueOrThrow({ where: { id: accountId } }),
      db.selfHostedUser.findUniqueOrThrow({
        where: { id: identity.identityId },
      }),
    ]);
    expect(person.emailNormalized).toBe(newEmail);
    expect(self).toMatchObject({
      email: newEmail,
      emailVerified: true,
      appUserId: accountId,
    });
    expect(person.id).toBe(accountId);
    // The requesting session stays signed in; the other browser does not.
    expect((await as(identity).get('/me')).body.email).toBe(newEmail);
    expect((await other.get('/v1/me')).status).toBe(401);
    // Old address no longer signs in; the new one does with the same password.
    await expect(freshToken(app, identity)).rejects.toBeTruthy();
    await freshToken(app, { email: newEmail, password: identity.password });
    // A reset link sent to the old inbox is dead.
    await expect(
      app
        .get(MarketplaceAuth)
        .resetPassword(resetToken, 'Synthetic hijack credential'),
    ).rejects.toBeTruthy();
    // Replay is refused.
    expect((await openLink(token!)).body.error_code).toBe(
      'EMAIL_CHANGE_LINK_INVALID',
    );
    // Everything keyed by the account id is still there.
    expect(await db.savedSupplier.count({ where: { userId: accountId } })).toBe(
      1,
    );
    expect(
      await db.organizationMembership.count({ where: { userId: accountId } }),
    ).toBe(1);
    expect(
      await db.adminAccess.count({
        where: { userId: accountId, revokedAt: null },
      }),
    ).toBe(1);
    const events = await db.accountSecurityEvent.findMany({
      where: { userId: accountId },
      orderBy: { createdAt: 'asc' },
    });
    expect(events.map((event) => event.type)).toEqual([
      'EMAIL_CHANGE_REQUESTED',
      'EMAIL_CHANGED',
      'OTHER_SESSIONS_REVOKED',
    ]);
    expect(
      await db.notification.count({
        where: { recipientId: accountId, type: 'EMAIL_CHANGED' },
      }),
    ).toBe(1);
    expect(delivery.notices.get(identity.email)).toContain('email-changed');
    // The old address is free for a new registration afterwards.
    expect(
      await db.selfHostedUser.count({ where: { email: identity.email } }),
    ).toBe(0);
    await db.adminAccess.delete({ where: { userId: accountId } });
    await db.organizationMembership.deleteMany({
      where: { userId: accountId },
    });
  });

  it('lets only the newest request confirm, and refuses expired links', async () => {
    const identity = await make('supersede');
    await requestChange(identity, 's82-ec-supersede-1@example.invalid');
    const first = await changeToken('s82-ec-supersede-1@example.invalid');
    await requestChange(identity, 's82-ec-supersede-2@example.invalid');
    const second = await changeToken('s82-ec-supersede-2@example.invalid');
    expect((await openLink(first!)).body.error_code).toBe(
      'EMAIL_CHANGE_LINK_INVALID',
    );
    expect(
      await db.emailChangeRequest.count({
        where: { userId: identity.appUserId!, status: 'PENDING' },
      }),
    ).toBe(1);
    await db.emailChangeRequest.updateMany({
      where: { userId: identity.appUserId!, status: 'PENDING' },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    expect((await openLink(second!)).body.error_code).toBe(
      'EMAIL_CHANGE_LINK_INVALID',
    );
    expect(
      (
        await db.appUser.findUniqueOrThrow({
          where: { id: identity.appUserId! },
        })
      ).emailNormalized,
    ).toBe(identity.email);
    // Unknown and malformed tokens get the same refusal.
    expect(
      (await openLink(randomBytes(32).toString('base64url'))).body.error_code,
    ).toBe('EMAIL_CHANGE_LINK_INVALID');
    expect((await openLink('short')).status).toBe(422);
  });

  it('answers the same for an address that already has an account, and sends it nothing', async () => {
    const identity = await make('enum');
    const taken = await make('enum-taken');
    const free = 's82-ec-enum-free@example.invalid';
    const before = delivery.links.get(taken.email)?.length ?? 0;
    const forTaken = await requestChange(identity, taken.email);
    const forFree = await requestChange(identity, free);
    expect(forTaken.status).toBe(200);
    expect(forFree.status).toBe(200);
    expect(forTaken.body.message.replace(taken.email, '<address>')).toBe(
      forFree.body.message.replace(free, '<address>'),
    );
    await settle();
    expect(delivery.links.get(taken.email)?.length ?? 0).toBe(before);
    // The taken address's owner is unaffected.
    await freshToken(app, taken);
  });

  it('settles races: one confirmation per link, one account per address', async () => {
    const identity = await make('race');
    await requestChange(identity, 's82-ec-race-new@example.invalid');
    const token = await changeToken('s82-ec-race-new@example.invalid');
    const replies = await Promise.all([openLink(token!), openLink(token!)]);
    expect(replies.map((reply) => reply.status).sort()).toEqual([200, 400]);

    const first = await make('race-a');
    const second = await make('race-b');
    const contested = 's82-ec-contested@example.invalid';
    await requestChange(first, contested);
    const a = await changeToken(contested);
    await requestChange(second, contested);
    const b = await changeToken(contested);
    const results = await Promise.all([openLink(a!), openLink(b!)]);
    expect(results.map((reply) => reply.status).sort()).toEqual([200, 409]);
    expect(results.find((reply) => reply.status === 409)!.body.error_code).toBe(
      'EMAIL_CHANGE_UNAVAILABLE',
    );
    expect(
      await db.appUser.count({ where: { emailNormalized: contested } }),
    ).toBe(1);
    expect(await db.selfHostedUser.count({ where: { email: contested } })).toBe(
      1,
    );
  });

  it('refuses a confirmation without a CSRF token', async () => {
    const identity = await make('csrf');
    await requestChange(identity, 's82-ec-csrf-new@example.invalid');
    const token = await changeToken('s82-ec-csrf-new@example.invalid');
    const reply = await request(server())
      .post('/v1/auth/email-change/confirm-link')
      .set('Origin', web)
      .send({ token });
    expect(reply.status).toBe(403);
    expect(
      await db.emailChangeRequest.count({
        where: { userId: identity.appUserId!, status: 'PENDING' },
      }),
    ).toBe(1);
  });

  it('cancels a pending change on password change, password reset, deletion request or by the owner', async () => {
    const byPassword = await make('cancel-password');
    await requestChange(byPassword, 's82-ec-cp-new@example.invalid');
    const passwordToken = await changeToken('s82-ec-cp-new@example.invalid');
    expect(
      (
        await as(byPassword).post('/me/security/password', {
          currentPassword: byPassword.password,
          newPassword: 'Synthetic rotated credential',
          signOutOtherSessions: false,
        })
      ).status,
    ).toBe(200);
    expect((await openLink(passwordToken!)).body.error_code).toBe(
      'EMAIL_CHANGE_LINK_INVALID',
    );

    const byReset = await make('cancel-reset');
    await requestChange(byReset, 's82-ec-cr-new@example.invalid');
    const resetChange = await changeToken('s82-ec-cr-new@example.invalid');
    const marketplace = app.get(MarketplaceAuth);
    await marketplace.requestRecovery(byReset.email);
    const link = delivery.links.get(byReset.email)!.at(-1)!;
    await marketplace.resetPassword(
      /reset-password\/([^/?]+)/.exec(link)![1]!,
      'Synthetic recovered credential',
    );
    expect((await openLink(resetChange!)).body.error_code).toBe(
      'EMAIL_CHANGE_LINK_INVALID',
    );

    const byDeletion = await make('cancel-deletion');
    await requestChange(byDeletion, 's82-ec-cd-new@example.invalid');
    const deletionChange = await changeToken('s82-ec-cd-new@example.invalid');
    expect(
      (
        await as(byDeletion).post('/me/deletion', {
          currentPassword: byDeletion.password,
          confirmation: 'DELETE MY ACCOUNT',
        })
      ).status,
    ).toBe(200);
    expect((await openLink(deletionChange!)).body.error_code).toBe(
      'EMAIL_CHANGE_LINK_INVALID',
    );

    const byOwner = await make('cancel-owner');
    await requestChange(byOwner, 's82-ec-co-new@example.invalid');
    const ownerChange = await changeToken('s82-ec-co-new@example.invalid');
    expect((await as(byOwner).post('/me/security/email/cancel')).status).toBe(
      200,
    );
    expect(
      (await as(byOwner).get('/me/security')).body.pendingEmailChange,
    ).toBe(null);
    expect((await openLink(ownerChange!)).body.error_code).toBe(
      'EMAIL_CHANGE_LINK_INVALID',
    );
  });

  it(`limits an account to ${emailChangeDailyLimit} requests a day`, async () => {
    const identity = await make('limit');
    for (let index = 0; index < emailChangeDailyLimit; index += 1) {
      resetRouteThrottles(app);
      expect(
        (
          await requestChange(
            identity,
            `s82-ec-limit-${index}-${randomUUID().slice(0, 6)}@example.invalid`,
          )
        ).status,
      ).toBe(200);
    }
    resetRouteThrottles(app);
    expect(
      (await requestChange(identity, 's82-ec-limit-over@example.invalid')).body
        .error_code,
    ).toBe('EMAIL_CHANGE_RATE_LIMITED');
  });
});
