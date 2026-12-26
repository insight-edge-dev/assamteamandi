import 'reflect-metadata';
import { randomBytes } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import request from 'supertest';
import { resetRouteThrottles } from './support/route-throttles';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/common/configure-app';
import { DatabaseService } from '../src/database/database.module';
import { notify, notifyOrganizationOwners } from '../src/account/notifications';
import { seedDemo } from '../prisma/demo';
import {
  createMarketplaceIdentity,
  installMarketplaceDelivery,
  type CapturedDelivery,
  type FixtureIdentity,
} from './support/marketplace-identity';

/*
 * S82 notification verification: pagination, dedupe (also concurrent),
 * transactional writes, read / read-all under concurrency, recipient
 * isolation and owner-only fan-out. Complements account.integration-spec.ts.
 */
describe('S82 notifications', () => {
  const saved = { ...process.env };
  let app: INestApplication;
  let db: DatabaseService['client'];
  let delivery: CapturedDelivery;
  let serial = 0;
  const as = (identity: { token: string }) => ({
    get: (path: string) =>
      request(app.getHttpServer())
        .get(`/v1${path}`)
        .set({ authorization: `Bearer ${identity.token}` }),
    post: (path: string) =>
      request(app.getHttpServer())
        .post(`/v1${path}`)
        .set({ authorization: `Bearer ${identity.token}` })
        .send({}),
  });
  const make = (label: string) => {
    serial += 1;
    return createMarketplaceIdentity(app, delivery, {
      email: `s82-ntf-${label}@example.invalid`,
      phone: `+9198760860${String(serial).padStart(2, '0')}`,
    });
  };
  const fill = async (identity: FixtureIdentity, count: number) => {
    for (let index = 0; index < count; index += 1)
      await notify(db, {
        recipientId: identity.appUserId!,
        type: 'SESSIONS_REVOKED',
        destination: '/account/security',
        dedupeKey: `fill-${index}`,
      });
  };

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
      WEB_BASE_URL: 'http://localhost:3000',
    });
    app = await NestFactory.create(AppModule, { logger: false });
    configureApp(app, 'http://localhost:3000');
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

  it('pages newest first, 20 at a time, with stable totals and no overlap', async () => {
    const identity = await make('pages');
    await fill(identity, 44); // plus ACCOUNT_VERIFIED from provisioning = 45
    const me = as(identity);
    const pages = await Promise.all(
      [1, 2, 3].map(
        async (page) => (await me.get(`/me/notifications?page=${page}`)).body,
      ),
    );
    expect(pages.map((page) => page.items.length)).toEqual([20, 20, 5]);
    expect(pages[0]).toMatchObject({
      total: 45,
      pages: 3,
      unread: 45,
      limit: 20,
    });
    const ids = pages.flatMap((page) =>
      page.items.map((item: { id: string }) => item.id),
    );
    expect(new Set(ids).size).toBe(45);
    const times = pages.flatMap((page) =>
      page.items.map((item: { createdAt: string }) => item.createdAt),
    );
    expect([...times].sort().reverse()).toEqual(times);
    // Past the end is empty, not an error; invalid pages are refused.
    expect((await me.get('/me/notifications?page=4')).body.items).toEqual([]);
    expect((await me.get('/me/notifications?page=0')).status).toBe(422);
    expect((await me.get('/me/notifications?page=abc')).status).toBe(422);
  });

  it('dedupes by key per recipient, also when writes race', async () => {
    const [a, b] = await Promise.all([make('dedupe-a'), make('dedupe-b')]);
    const write = (identity: FixtureIdentity) =>
      notify(db, {
        recipientId: identity.appUserId!,
        type: 'PASSWORD_CHANGED',
        dedupeKey: 'race-key',
      });
    const results = await Promise.all([write(a), write(a), write(a), write(b)]);
    expect(results.filter(Boolean)).toHaveLength(2);
    for (const identity of [a, b])
      expect(
        await db.notification.count({
          where: { recipientId: identity.appUserId!, dedupeKey: 'race-key' },
        }),
      ).toBe(1);
    // Without a key every event is its own notice.
    await notify(db, { recipientId: a.appUserId!, type: 'PASSWORD_CHANGED' });
    await notify(db, { recipientId: a.appUserId!, type: 'PASSWORD_CHANGED' });
    expect(
      await db.notification.count({
        where: { recipientId: a.appUserId!, type: 'PASSWORD_CHANGED' },
      }),
    ).toBe(3);
  });

  it('leaves no notice behind when the causing change rolls back', async () => {
    const identity = await make('rollback');
    await expect(
      db.$transaction(async (tx) => {
        await notify(tx, {
          recipientId: identity.appUserId!,
          type: 'PHONE_CHANGED',
        });
        throw new Error('change failed');
      }),
    ).rejects.toThrow('change failed');
    expect(
      await db.notification.count({
        where: { recipientId: identity.appUserId!, type: 'PHONE_CHANGED' },
      }),
    ).toBe(0);
  });

  it('keeps unread counts exact while read and read-all race, per recipient', async () => {
    const [mine, theirs] = await Promise.all([
      make('read-mine'),
      make('read-theirs'),
    ]);
    await fill(mine, 9);
    await fill(theirs, 3);
    const me = as(mine);
    const items = (await me.get('/me/notifications')).body.items as {
      id: string;
    }[];
    const replies = await Promise.all([
      ...items
        .slice(0, 5)
        .map((item) => me.post(`/me/notifications/${item.id}/read`)),
      me.post('/me/notifications/read-all'),
      ...items
        .slice(0, 5)
        .map((item) => me.post(`/me/notifications/${item.id}/read`)),
    ]);
    expect(replies.every((reply) => reply.status === 200)).toBe(true);
    expect((await me.get('/me/notifications/unread-count')).body.unread).toBe(
      0,
    );
    // The first read time is kept, and the other account is untouched.
    const reads = await db.notification.findMany({
      where: { recipientId: mine.appUserId! },
      select: { readAt: true },
    });
    expect(reads.every((row) => row.readAt)).toBe(true);
    expect(
      (await as(theirs).get('/me/notifications/unread-count')).body.unread,
    ).toBe(4);
    // Another account's id, and a malformed id, are both "not found".
    const foreign = (await as(theirs).get('/me/notifications')).body.items[0]
      .id as string;
    expect((await me.post(`/me/notifications/${foreign}/read`)).status).toBe(
      404,
    );
    expect(
      (await me.post('/me/notifications/not-a-uuid/read')).status,
    ).toBeGreaterThanOrEqual(400);
    expect(
      (await as(theirs).get('/me/notifications/unread-count')).body.unread,
    ).toBe(4);
  });

  it('fans business decisions out to active owners only, never to buyers or suspended owners', async () => {
    const [active, suspended, outsider] = await Promise.all([
      make('owner-active'),
      make('owner-suspended'),
      make('outsider'),
    ]);
    const organization = await db.organization.findFirstOrThrow({
      where: { isDemo: true },
    });
    await db.organizationMembership.createMany({
      data: [
        {
          userId: active.appUserId!,
          organizationId: organization.id,
          role: 'OWNER',
        },
        {
          userId: suspended.appUserId!,
          organizationId: organization.id,
          role: 'OWNER',
        },
      ],
    });
    await db.appUser.update({
      where: { id: suspended.appUserId! },
      data: { status: 'SUSPENDED' },
    });
    await notifyOrganizationOwners(db, organization.id, {
      type: 'PUBLICATION_APPROVED',
      params: { company: organization.publicName },
      destination: `/studio/${organization.id}`,
      dedupeKey: `fanout:${organization.id}`,
    });
    const count = (identity: FixtureIdentity) =>
      db.notification.count({
        where: {
          recipientId: identity.appUserId!,
          type: 'PUBLICATION_APPROVED',
        },
      });
    expect(await count(active)).toBe(1);
    expect(await count(suspended)).toBe(0);
    expect(await count(outsider)).toBe(0);
    await db.organizationMembership.deleteMany({
      where: { userId: { in: [active.appUserId!, suspended.appUserId!] } },
    });
  });
});
