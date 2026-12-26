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
import { seedDemo } from '../prisma/demo';
import {
  capturedDelivery,
  createMarketplaceIdentity,
  freshToken,
  installMarketplaceDelivery,
  type CapturedDelivery,
  type FixtureIdentity,
} from './support/marketplace-identity';

/*
 * S82 minimal administrator review of account deletion requests. Review
 * only: no endpoint erases data, approval keeps the account closed, and
 * rejection or cancellation reopens it. Every step needs a live grant, the
 * current version, assignment and a reason, and lands in append-only history.
 */
describe('S82 account deletion review', () => {
  const saved = { ...process.env };
  const origin = 'http://localhost:3001';
  const bridge = randomBytes(32).toString('base64');
  const headers = { origin, 'x-admin-api-key': bridge };
  let app: INestApplication;
  let db: DatabaseService['client'];
  let delivery: CapturedDelivery;
  let reviewerA: { identity: FixtureIdentity; auth: string };
  let reviewerB: { identity: FixtureIdentity; auth: string };
  let serial = 0;

  const api = () => request(app.getHttpServer());
  const adminGet = (path: string, authorization = reviewerA.auth) =>
    api()
      .get(`/v1/admin${path}`)
      .set({ ...headers, authorization });
  const adminPost = (
    path: string,
    data: object,
    authorization = reviewerA.auth,
  ) =>
    api()
      .post(`/v1/admin${path}`)
      .set({ ...headers, authorization })
      .send(data);
  const make = (label: string) => {
    serial += 1;
    return createMarketplaceIdentity(app, delivery, {
      email: `s82-del-${label}@example.invalid`,
      phone: `+9198760840${String(serial).padStart(2, '0')}`,
      fullName: `Synthetic ${label}`,
      password: `Synthetic ${label} credential`,
    });
  };
  const reviewer = async (label: string) => {
    const identity = await make(label);
    await db.adminAccess.create({
      data: {
        userId: identity.appUserId!,
        grantedBy: 'integration-test',
        reason: 'Synthetic deletion reviewer.',
      },
    });
    const login = await api()
      .post('/v1/admin/auth/login')
      .set(headers)
      .send({ email: identity.email, password: identity.password })
      .expect(200);
    return { identity, auth: `Bearer ${login.body.accessToken}` };
  };
  /** A buyer with saved items, who then asks for deletion. */
  const requester = async (label: string) => {
    const identity = await make(label);
    const supplier = await db.organization.findFirstOrThrow({
      where: { isDemo: true, status: 'APPROVED' },
    });
    await db.savedSupplier.create({
      data: { userId: identity.appUserId!, organizationId: supplier.id },
    });
    const reply = await api()
      .post('/v1/me/deletion')
      .set({ authorization: `Bearer ${identity.token}` })
      .send({
        currentPassword: identity.password,
        confirmation: 'DELETE MY ACCOUNT',
      });
    expect(reply.status).toBe(200);
    const row = await db.accountDeletionRequest.findUniqueOrThrow({
      where: { userId: identity.appUserId! },
    });
    return { identity, id: row.id };
  };
  const detail = async (id: string, authorization = reviewerA.auth) => {
    const reply = await adminGet(`/account-deletions/${id}`, authorization);
    expect(reply.status).toBe(200);
    return reply.body;
  };
  const assign = async (id: string, authorization = reviewerA.auth) =>
    adminPost(
      `/account-deletions/${id}/assign`,
      { version: (await detail(id, authorization)).version },
      authorization,
    );
  const decide = async (
    id: string,
    decision: 'approve' | 'reject' | 'cancel',
    authorization = reviewerA.auth,
  ) =>
    adminPost(
      `/account-deletions/${id}/decision`,
      {
        decision,
        reason: `Synthetic ${decision} reason.`,
        version: (await detail(id, authorization)).version,
        confirmed: true,
      },
      authorization,
    );
  const settle = () => new Promise((resolve) => setImmediate(resolve));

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
    await seedDemo(db);
    reviewerA = await reviewer('reviewer-a');
    reviewerB = await reviewer('reviewer-b');
  });
  beforeEach(() => resetRouteThrottles(app));
  afterAll(async () => {
    await app?.close();
    process.env = saved;
  });

  it('refuses every caller without a live administrator session', async () => {
    const { identity, id } = await requester('unauthorized');
    const buyer = await make('plain-buyer');
    // No bridge key, a buyer token, and a revoked grant are all refused.
    expect(
      (
        await api()
          .get('/v1/admin/account-deletions')
          .set({ origin, authorization: reviewerA.auth })
      ).status,
    ).toBeGreaterThanOrEqual(401);
    expect(
      (await adminGet('/account-deletions', `Bearer ${buyer.token}`)).status,
    ).toBe(401);
    const revoked = await reviewer('revoked');
    await db.adminAccess.update({
      where: { userId: revoked.identity.appUserId! },
      data: { revokedAt: new Date() },
    });
    expect(
      (await adminGet(`/account-deletions/${id}`, revoked.auth)).status,
    ).toBe(403);
    expect(
      (
        await adminPost(
          `/account-deletions/${id}/assign`,
          { version: new Date().toISOString() },
          revoked.auth,
        )
      ).status,
    ).toBe(403);
    // The buyer's own API offers no review route.
    expect(
      (
        await api()
          .get(`/v1/admin/account-deletions/${id}`)
          .set({ ...headers, authorization: `Bearer ${identity.token}` })
      ).status,
    ).toBe(401);
  });

  it('queues the request, shows its impact and history, and needs assignment before any decision', async () => {
    const { identity, id } = await requester('queue');
    const queue = await adminGet('/account-deletions');
    expect(queue.status).toBe(200);
    expect(queue.body.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id,
          status: 'REQUESTED',
          accountEmail: identity.email,
          assignedAdminId: null,
        }),
      ]),
    );
    const view = await detail(id);
    expect(view).toMatchObject({
      status: 'REQUESTED',
      accountStatus: 'DELETION_PENDING',
      blockers: [],
      allowedDecisions: [],
      canAssign: true,
      processingAvailable: false,
    });
    expect(
      view.impact.find((line: { key: string }) => line.key === 'savedItems'),
    ).toMatchObject({ count: 1, handling: 'erase-later' });
    expect(view.history).toEqual([
      expect.objectContaining({
        action: 'REQUESTED',
        resultingStatus: 'REQUESTED',
        byAccountHolder: true,
        reason: null,
      }),
    ]);
    expect((await decide(id, 'reject')).status).toBe(409);
    // A stale version is refused.
    expect(
      (
        await adminPost(`/account-deletions/${id}/assign`, {
          version: new Date(0).toISOString(),
        })
      ).body.error_code,
    ).toBe('ACCOUNT_DELETION_CONFLICT');
    expect((await assign(id)).status).toBe(204);
    expect(await detail(id)).toMatchObject({
      status: 'UNDER_REVIEW',
      assignedAdminId: reviewerA.identity.appUserId,
      allowedDecisions: ['approve', 'reject', 'cancel'],
      canAssign: false,
    });
    // Another administrator cannot decide without taking the review over.
    expect((await decide(id, 'reject', reviewerB.auth)).status).toBe(409);
    expect((await assign(id, reviewerB.auth)).status).toBe(204);
    expect((await decide(id, 'reject')).status).toBe(409);
    // A decision needs a reason and explicit confirmation.
    const version = (await detail(id, reviewerB.auth)).version;
    for (const body of [
      { decision: 'reject', reason: '', version, confirmed: true },
      { decision: 'reject', reason: 'x', version, confirmed: false },
      { decision: 'erase', reason: 'x', version, confirmed: true },
    ])
      expect(
        (
          await adminPost(
            `/account-deletions/${id}/decision`,
            body,
            reviewerB.auth,
          )
        ).status,
      ).toBe(422);
  });

  it('rejects with a reason and reopens the account; a new request reopens the same record', async () => {
    const { identity, id } = await requester('reject');
    await assign(id);
    expect((await decide(id, 'reject')).status).toBe(204);
    await settle();
    expect(
      await db.appUser.findUniqueOrThrow({
        where: { id: identity.appUserId! },
        select: { status: true },
      }),
    ).toEqual({ status: 'ACTIVE' });
    const token = await freshToken(app, identity);
    expect(
      (
        await api()
          .get('/v1/me')
          .set({ authorization: `Bearer ${token}` })
      ).status,
    ).toBe(200);
    expect(delivery.notices.get(identity.email)).toEqual(
      expect.arrayContaining([
        'account-deletion-requested',
        'account-deletion-rejected',
      ]),
    );
    expect(
      await db.notification.count({
        where: {
          recipientId: identity.appUserId!,
          type: 'ACCOUNT_DELETION_UPDATED',
          title: 'Account deletion not approved',
        },
      }),
    ).toBe(1);
    // The internal reason is never shown to the account holder.
    expect(
      await db.notification.count({
        where: {
          recipientId: identity.appUserId!,
          message: { contains: 'Synthetic reject reason' },
        },
      }),
    ).toBe(0);
    expect(
      await db.savedSupplier.count({ where: { userId: identity.appUserId! } }),
    ).toBe(1);
    // Asking again reopens the same record and keeps its history.
    const again = await api()
      .post('/v1/me/deletion')
      .set({ authorization: `Bearer ${token}` })
      .send({
        currentPassword: identity.password,
        confirmation: 'DELETE MY ACCOUNT',
      });
    expect(again.status).toBe(200);
    expect(
      await db.accountDeletionRequest.count({
        where: { userId: identity.appUserId! },
      }),
    ).toBe(1);
    const view = await detail(id);
    expect(view.status).toBe('REQUESTED');
    expect(view.assignedAdminId).toBeNull();
    expect(
      view.history.map((event: { action: string }) => event.action),
    ).toEqual(['REQUESTED', 'ASSIGNED', 'REJECTED', 'REQUESTED']);
    expect(view.history[2]).toMatchObject({
      reason: 'Synthetic reject reason.',
      actorId: reviewerA.identity.appUserId,
      byAccountHolder: false,
    });
  });

  it('approves without erasing anything, keeps the account closed, and can still cancel', async () => {
    const { identity, id } = await requester('approve');
    await assign(id);
    const counts = async () =>
      Promise.all([
        db.savedSupplier.count({ where: { userId: identity.appUserId! } }),
        db.accountSecurityEvent.count({
          where: { userId: identity.appUserId! },
        }),
        db.selfHostedUser.count({ where: { appUserId: identity.appUserId! } }),
      ]);
    const before = await counts();
    expect((await decide(id, 'approve')).status).toBe(204);
    const view = await detail(id);
    expect(view).toMatchObject({
      status: 'APPROVED_PENDING_PROCESSING',
      accountStatus: 'DELETION_PENDING',
      processingAvailable: false,
      allowedDecisions: ['cancel'],
    });
    expect(await counts()).toEqual(before);
    const token = await freshToken(app, identity).catch(() => null);
    if (token)
      expect(
        (
          await api()
            .get('/v1/me')
            .set({ authorization: `Bearer ${token}` })
        ).status,
      ).toBe(403);
    // Nothing can mark it completed.
    expect(
      (
        await adminPost(`/account-deletions/${id}/decision`, {
          decision: 'complete',
          reason: 'x',
          version: view.version,
          confirmed: true,
        })
      ).status,
    ).toBe(422);
    expect((await decide(id, 'approve')).status).toBe(409);
    expect((await decide(id, 'cancel')).status).toBe(204);
    expect(
      (
        await db.appUser.findUniqueOrThrow({
          where: { id: identity.appUserId! },
        })
      ).status,
    ).toBe('ACTIVE');
    expect((await detail(id)).allowedDecisions).toEqual([]);
  });

  it('will not approve while the account owns a business, and nobody reviews their own request', async () => {
    const { identity, id } = await requester('blocked');
    const supplier = await db.organization.findFirstOrThrow({
      where: { isDemo: true, status: 'APPROVED' },
    });
    // Became a business member after asking (for example by invitation).
    await db.organizationMembership.create({
      data: {
        userId: identity.appUserId!,
        organizationId: supplier.id,
        role: 'OWNER',
      },
    });
    await assign(id);
    const view = await detail(id);
    expect(view.blockers).toEqual(['ORGANIZATION_MEMBERSHIP']);
    expect(view.allowedDecisions).toEqual(['reject', 'cancel']);
    const reply = await adminPost(`/account-deletions/${id}/decision`, {
      decision: 'approve',
      reason: 'Synthetic approve reason.',
      version: view.version,
      confirmed: true,
    });
    expect(reply.body.error_code).toBe('ACCOUNT_DELETION_BLOCKED');
    await db.organizationMembership.deleteMany({
      where: { userId: identity.appUserId! },
    });

    // A request recorded for a reviewer's own account (not reachable from
    // the buyer API while admin access is active) cannot be self-reviewed.
    const own = await db.accountDeletionRequest.create({
      data: { userId: reviewerB.identity.appUserId! },
    });
    const ownView = await detail(own.id, reviewerB.auth);
    expect(ownView).toMatchObject({ canAssign: false, allowedDecisions: [] });
    expect(
      (
        await adminPost(
          `/account-deletions/${own.id}/assign`,
          { version: ownView.version },
          reviewerB.auth,
        )
      ).status,
    ).toBe(403);
    await db.accountDeletionRequest.delete({ where: { id: own.id } });
  });
});
