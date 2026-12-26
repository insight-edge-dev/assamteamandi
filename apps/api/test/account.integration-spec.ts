import 'reflect-metadata';
import { randomBytes, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import request from 'supertest';
import { resetRouteThrottles } from './support/route-throttles';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/common/configure-app';
import { DatabaseService } from '../src/database/database.module';
import { TokenVault } from '../src/auth/token-vault';
import { seedDemo } from '../prisma/demo';
import {
  createMarketplaceIdentity,
  freshToken,
  installMarketplaceDelivery,
  type CapturedDelivery,
  type FixtureIdentity,
} from './support/marketplace-identity';

/*
 * S82 buyer accounts: saved items, contact activity, notifications,
 * preferences, password and phone change, sessions, deletion requests, owner
 * contact-channel switches, plus the S81 findings A-D fixed in S82. Every
 * private collection is checked against a second account.
 */
describe('S82 buyer accounts, security and notifications', () => {
  const web = 'http://localhost:3000';
  const saved = { ...process.env };
  let app: INestApplication;
  let db: DatabaseService['client'];
  let delivery: CapturedDelivery;
  let buyerA: FixtureIdentity;
  let buyerB: FixtureIdentity;
  let owner: FixtureIdentity;
  let companySlug: string;
  let companyId: string;
  let teaSlug: string;
  let productId: string;
  let hiddenSlug: string;
  let channelId: string;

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
    put: (path: string, body: object = {}) =>
      request(server())
        .put(`/v1${path}`)
        .set(bearer(identity.token))
        .send(body),
    delete: (path: string) =>
      request(server()).delete(`/v1${path}`).set(bearer(identity.token)),
  });
  const csrf = async (agent: ReturnType<typeof request.agent>) =>
    (await agent.get('/v1/auth/csrf')).body.csrfToken as string;
  const browserPost = async (
    agent: ReturnType<typeof request.agent>,
    path: string,
    body: object,
  ) => {
    const token = await csrf(agent);
    return agent
      .post(`/v1${path}`)
      .set('Origin', web)
      .set('x-csrf-token', token)
      .send(body);
  };
  const browserLogin = async (identity: FixtureIdentity) => {
    const agent = request.agent(server());
    const reply = await browserPost(agent, '/auth/login', {
      email: identity.email,
      password: identity.password,
    });
    expect(reply.status).toBe(200);
    return agent;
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
      WEB_BASE_URL: web,
    });
    app = await NestFactory.create(AppModule, { logger: false });
    configureApp(app, web);
    await app.init();
    db = app.get(DatabaseService).client;
    delivery = installMarketplaceDelivery(app).delivery;
    const make = (email: string, phone: string) =>
      createMarketplaceIdentity(app, delivery, {
        email,
        phone,
        password: `Synthetic ${email} credential`,
      });
    buyerA = await make('s82-buyer-a@example.invalid', '+919876082001');
    buyerB = await make('s82-buyer-b@example.invalid', '+919876082002');
    owner = await make('s82-owner@example.invalid', '+919876082003');
    await seedDemo(db);
    const demo = await db.teaProduct.findFirstOrThrow({
      where: {
        organization: { isDemo: true, region: { isActive: true } },
        teaType: { isActive: true },
        origin: { isActive: true },
      },
      include: { organization: true },
    });
    companySlug = `s82-supplier-${randomUUID().slice(0, 8)}`;
    teaSlug = 's82-fixture-tea';
    const org = await db.organization.create({
      data: {
        slug: companySlug,
        publicName: 'S82 Fixture Supplier',
        description: 'Isolated S82 fixture, never a development supplier.',
        city: 'Test city',
        regionId: demo.organization.regionId,
        status: 'APPROVED',
        publishedAt: new Date(),
        memberships: { create: { userId: owner.appUserId!, role: 'OWNER' } },
      },
    });
    companyId = org.id;
    productId = (
      await db.teaProduct.create({
        data: {
          organizationId: org.id,
          slug: teaSlug,
          title: 'S82 Fixture Tea',
          description: 'Isolated test only.',
          teaTypeId: demo.teaTypeId,
          originId: demo.originId,
          status: 'APPROVED',
          publishedAt: new Date(),
        },
      })
    ).id;
    hiddenSlug = `s82-hidden-${randomUUID().slice(0, 8)}`;
    await db.organization.create({
      data: {
        slug: hiddenSlug,
        publicName: 'S82 Unpublished Supplier',
        description: 'Never public.',
        city: 'Test city',
        regionId: demo.organization.regionId,
        status: 'DRAFT',
      },
    });
    channelId = randomUUID();
    await db.contactChannel.create({
      data: {
        id: channelId,
        organizationId: org.id,
        kind: 'WHATSAPP',
        isActive: true,
        status: 'APPROVED',
        encryptedDestination: new TokenVault(
          Buffer.from(process.env.AUTH_TOKEN_ENCRYPTION_KEY!, 'base64'),
        ).seal('+919876082099', `contact:${channelId}`),
      },
    });
    for (const identity of [buyerA, buyerB])
      expect(
        (
          await as(identity).put('/me/professional-profile', {
            purpose: 'SOURCING',
          })
        ).status,
      ).toBe(200);
  });
  beforeEach(() => resetRouteThrottles(app));
  afterAll(async () => {
    // Suites share one disposable database: leave no public fixture behind
    // (discovery counts every published company and tea).
    if (db && companyId) {
      await db.teaProduct.updateMany({
        where: { organizationId: companyId },
        data: { status: 'ARCHIVED', publishedAt: null },
      });
      await db.organization.updateMany({
        where: { slug: { in: [companySlug, hiddenSlug] } },
        data: { status: 'DRAFT', publishedAt: null },
      });
    }
    await app?.close();
    process.env = saved;
  });

  it('requires a verified signed-in account for every private collection', async () => {
    const paths = [
      '/me/overview',
      '/me/saved/suppliers',
      '/me/saved/teas',
      '/me/contact-activity',
      '/me/notifications',
      '/me/notifications/unread-count',
      '/me/notification-preferences',
      '/me/security',
      '/me/deletion',
    ];
    for (const path of paths) {
      const reply = await request(server()).get(`/v1${path}`);
      expect([path, reply.status]).toEqual([path, 401]);
    }
    // A browser session must also carry the CSRF token for changes.
    const agent = await browserLogin(buyerA);
    expect(
      (
        await agent
          .put(`/v1/me/saved/suppliers/${companySlug}`)
          .set('Origin', web)
          .send({})
      ).status,
    ).toBe(403);
  });

  it('saves and removes suppliers and teas idempotently, per account, without disclosing hidden ones', async () => {
    const a = as(buyerA);
    for (let round = 0; round < 2; round++) {
      expect((await a.put(`/me/saved/suppliers/${companySlug}`)).body).toEqual({
        saved: true,
      });
      expect(
        (await a.put(`/me/saved/teas/${companySlug}/${teaSlug}`)).body,
      ).toEqual({ saved: true });
    }
    expect(
      await db.savedSupplier.count({ where: { userId: buyerA.appUserId! } }),
    ).toBe(1);
    // Unpublished and unknown targets answer the same 404.
    const hidden = await a.put(`/me/saved/suppliers/${hiddenSlug}`);
    const unknown = await a.put('/me/saved/suppliers/no-such-supplier');
    expect([hidden.status, unknown.status]).toEqual([404, 404]);
    expect(hidden.body.error_code).toBe(unknown.body.error_code);
    const suppliers = (await a.get('/me/saved/suppliers')).body;
    expect(suppliers).toMatchObject({ total: 1, unavailable: 0 });
    expect(suppliers.items[0]).toMatchObject({
      slug: companySlug,
      name: 'S82 Fixture Supplier',
    });
    expect((await a.get('/me/saved/teas')).body.items[0]).toMatchObject({
      slug: teaSlug,
      companySlug,
    });
    expect(
      (
        await a.get(
          `/me/saved/state?suppliers=${companySlug},${hiddenSlug}&teas=${companySlug}/${teaSlug}`,
        )
      ).body,
    ).toEqual({
      suppliers: [companySlug],
      teas: [{ company: companySlug, tea: teaSlug }],
    });
    // Another account sees none of it.
    const b = as(buyerB);
    expect((await b.get('/me/saved/suppliers')).body.total).toBe(0);
    expect((await b.get('/me/saved/teas')).body.total).toBe(0);
    expect(
      (await b.get(`/me/saved/state?suppliers=${companySlug}`)).body.suppliers,
    ).toEqual([]);
    // A supplier that stops being public drops out without being named.
    await db.organization.update({
      where: { id: companyId },
      data: { status: 'SUSPENDED' },
    });
    const suspended = (await a.get('/me/saved/suppliers')).body;
    expect(suspended).toMatchObject({ total: 0, unavailable: 1, items: [] });
    expect(JSON.stringify(suspended)).not.toContain('S82 Fixture Supplier');
    await db.organization.update({
      where: { id: companyId },
      data: { status: 'APPROVED' },
    });
    for (let round = 0; round < 2; round++) {
      expect(
        (await a.delete(`/me/saved/suppliers/${companySlug}`)).body,
      ).toEqual({ saved: false });
      expect(
        (await a.delete(`/me/saved/teas/${companySlug}/${teaSlug}`)).body,
      ).toEqual({ saved: false });
    }
    expect((await a.get('/me/saved/suppliers')).body.total).toBe(0);
  });

  it('lists only this account’s contact clicks, without destinations', async () => {
    const a = as(buyerA);
    const intent = await a.post('/contact/mobile-intents', {
      companySlug,
      productId,
      channel: 'WHATSAPP',
    });
    expect(intent.status).toBe(200);
    const resolved = await a.post(
      `/contact/mobile-intents/${intent.body.id}/resolve`,
    );
    expect(resolved.status).toBe(200);
    const activity = (await a.get('/me/contact-activity')).body;
    expect(activity).toMatchObject({ total: 1, purpose: 'SOURCING' });
    expect(activity.items[0]).toMatchObject({
      channel: 'WHATSAPP',
      supplier: { slug: companySlug, name: 'S82 Fixture Supplier' },
      tea: { slug: teaSlug },
    });
    expect(JSON.stringify(activity)).not.toContain('9876082099');
    expect((await as(buyerB).get('/me/contact-activity')).body.total).toBe(0);
  });

  it('keeps notifications private, read state per recipient and safe destinations', async () => {
    const a = as(buyerA);
    const b = as(buyerB);
    // Provisioning wrote exactly one verification notice per account.
    const list = (await a.get('/me/notifications')).body;
    expect(
      list.items.filter(
        (item: { type: string }) => item.type === 'ACCOUNT_VERIFIED',
      ),
    ).toHaveLength(1);
    const notice = list.items[0];
    expect(notice.destination).toBe('/account');
    expect((await a.get('/me/notifications/unread-count')).body.unread).toBe(
      list.unread,
    );
    // Another account can neither read nor mark it.
    expect((await b.post(`/me/notifications/${notice.id}/read`)).status).toBe(
      404,
    );
    expect(
      (await b.get('/me/notifications')).body.items.map(
        (item: { id: string }) => item.id,
      ),
    ).not.toContain(notice.id);
    expect((await a.post(`/me/notifications/${notice.id}/read`)).status).toBe(
      200,
    );
    expect((await a.post(`/me/notifications/${notice.id}/read`)).status).toBe(
      200,
    );
    expect(
      (await db.notification.findUniqueOrThrow({ where: { id: notice.id } }))
        .readAt,
    ).not.toBeNull();
    expect((await a.post('/me/notifications/read-all')).body.unread).toBe(0);
    // A stored destination outside the allow-list is never returned.
    await db.notification.create({
      data: {
        recipientId: buyerA.appUserId!,
        type: 'ACCOUNT_VERIFIED',
        category: 'ACCOUNT',
        title: 'Fixture',
        message: 'Fixture',
        destination: '//evil.example.invalid/account',
      },
    });
    const items = (await a.get('/me/notifications')).body.items;
    expect(
      items.find((item: { title: string }) => item.title === 'Fixture')
        .destination,
    ).toBeNull();
  });

  it('keeps optional updates off by default and security notices always on', async () => {
    const a = as(buyerA);
    expect((await a.get('/me/notification-preferences')).body).toEqual({
      security: true,
      account: true,
      productUpdates: false,
      educationalUpdates: false,
    });
    expect(
      (
        await a.put('/me/notification-preferences', {
          productUpdates: true,
          educationalUpdates: false,
          security: false,
        })
      ).status,
    ).toBe(422);
    expect(
      (
        await a.put('/me/notification-preferences', {
          productUpdates: true,
          educationalUpdates: false,
        })
      ).body,
    ).toMatchObject({ security: true, productUpdates: true });
    expect(
      (await as(buyerB).get('/me/notification-preferences')).body
        .productUpdates,
    ).toBe(false);
  });

  it('changes the password with the current one, signs out other sessions and refuses the old password', async () => {
    const identity = await createMarketplaceIdentity(app, delivery, {
      email: 's82-password@example.invalid',
      phone: '+919876082004',
      password: 'Synthetic original credential',
    });
    const other = await browserLogin(identity);
    const me = as(identity);
    expect(
      (
        await me.post('/me/security/password', {
          currentPassword: 'Wrong synthetic credential',
          newPassword: 'Synthetic replacement credential',
          signOutOtherSessions: true,
        })
      ).body.error_code,
    ).toBe('AUTH_REJECTED');
    expect(
      (
        await me.post('/me/security/password', {
          currentPassword: identity.password,
          newPassword: 'short',
          signOutOtherSessions: true,
        })
      ).status,
    ).toBe(422);
    // Two changes racing with the same current password: exactly one wins.
    const race = await Promise.all(
      [
        'Synthetic replacement credential',
        'Synthetic competing credential',
      ].map((newPassword) =>
        me.post('/me/security/password', {
          currentPassword: identity.password,
          newPassword,
          signOutOtherSessions: true,
        }),
      ),
    );
    expect(race.map((reply) => reply.status).sort()).toEqual([200, 400]);
    const winner = race[0]!.status === 200 ? 0 : 1;
    const newPassword = [
      'Synthetic replacement credential',
      'Synthetic competing credential',
    ][winner]!;
    expect((await other.get('/v1/me')).status).toBe(401);
    expect((await me.get('/me/security')).status).toBe(200);
    await expect(freshToken(app, identity)).rejects.toMatchObject({
      code: 'AUTH_REJECTED',
    });
    await freshToken(app, { email: identity.email, password: newPassword });
    const events = await db.accountSecurityEvent.findMany({
      where: { userId: identity.appUserId! },
    });
    expect(events.map((event) => event.type).sort()).toEqual([
      'OTHER_SESSIONS_REVOKED',
      'PASSWORD_CHANGED',
    ]);
    expect(
      await db.notification.count({
        where: { recipientId: identity.appUserId!, type: 'PASSWORD_CHANGED' },
      }),
    ).toBe(1);
  });

  it('changes the phone only after the new number is confirmed', async () => {
    const identity = await createMarketplaceIdentity(app, delivery, {
      email: 's82-phone@example.invalid',
      phone: '+919876082005',
      password: 'Synthetic phone credential',
    });
    const me = as(identity);
    const next = '+919876082006';
    expect(
      (
        await me.post('/me/security/phone/request', {
          currentPassword: 'Wrong synthetic credential',
          phone: next,
        })
      ).body.error_code,
    ).toBe('AUTH_REJECTED');
    // A number held by another account is refused without saying whose.
    const taken = await me.post('/me/security/phone/request', {
      currentPassword: identity.password,
      phone: buyerB.phone,
    });
    // Accepted, refused or cooling down: never a statement about the owner.
    expect([200, 409, 429]).toContain(taken.status);
    expect(JSON.stringify(taken.body)).not.toContain(buyerB.email);
    await resetRouteThrottles(app);
    await db.selfHostedPhoneQuota.deleteMany({});
    expect(
      (
        await me.post('/me/security/phone/request', {
          currentPassword: identity.password,
          phone: next,
        })
      ).status,
    ).toBe(200);
    // Until confirmed, the old number is still the account's number.
    expect(
      (
        await db.appUser.findUniqueOrThrow({
          where: { id: identity.appUserId! },
        })
      ).phoneE164,
    ).toBe(identity.phone);
    expect(
      (
        await me.post('/me/security/phone/verify', {
          phone: next,
          code: '000000',
        })
      ).status,
    ).toBe(422);
    const code = delivery.codes.get(next)!.at(-1)!;
    expect(
      (await me.post('/me/security/phone/verify', { phone: next, code }))
        .status,
    ).toBe(200);
    // The same code cannot be replayed.
    expect(
      (await me.post('/me/security/phone/verify', { phone: next, code }))
        .status,
    ).not.toBe(200);
    const [account, user] = await Promise.all([
      db.appUser.findUniqueOrThrow({ where: { id: identity.appUserId! } }),
      db.selfHostedUser.findUniqueOrThrow({
        where: { appUserId: identity.appUserId! },
      }),
    ]);
    expect([account.phoneE164, user.phoneE164]).toEqual([next, next]);
    expect((await me.get('/me')).status).toBe(200);
    expect(
      await db.accountSecurityEvent.count({
        where: { userId: identity.appUserId!, type: 'PHONE_CHANGED' },
      }),
    ).toBe(1);
  });

  it('lists sessions without device data and revokes another session', async () => {
    const browser = await browserLogin(buyerB);
    const me = as(buyerB);
    const overview = (await me.get('/me/security')).body;
    expect(overview.emailChange).toBe('available');
    expect(overview.pendingEmailChange).toBeNull();
    const current = overview.sessions.filter(
      (session: { current: boolean }) => session.current,
    );
    expect(current).toHaveLength(1);
    const other = overview.sessions.find(
      (session: { kind: string }) => session.kind === 'browser',
    );
    expect(Object.keys(other).sort()).toEqual([
      'createdAt',
      'current',
      'expiresAt',
      'id',
      'kind',
      'lastActiveAt',
    ]);
    // Another account cannot end it.
    expect(
      (await as(buyerA).post(`/me/security/sessions/${other.id}/revoke`)).body
        .error_code,
    ).toBe('SESSION_NOT_FOUND');
    expect(
      (await me.post(`/me/security/sessions/${current[0].id}/revoke`)).body
        .error_code,
    ).toBe('CURRENT_SESSION');
    expect(
      (await me.post(`/me/security/sessions/${other.id}/revoke`)).status,
    ).toBe(200);
    expect((await browser.get('/v1/me')).status).toBe(401);
    expect((await me.get('/me')).status).toBe(200);
  });

  it('lets only the owner switch an approved channel off and on, with an audit row', async () => {
    const path = `/studio/organizations/${companyId}/contacts/WHATSAPP/availability`;
    const clicks = await db.cTAEvent.count();
    expect((await as(buyerA).put(path, { enabled: false })).status).toBe(404);
    const off = await as(owner).put(path, { enabled: false });
    expect(off.status).toBe(200);
    expect(off.body).toMatchObject({ kind: 'WHATSAPP', isActive: false });
    // Idempotent: a repeated switch writes no second event.
    await as(owner).put(path, { enabled: false });
    expect(
      (
        await request(server()).get(
          `/v1/companies/${companySlug}/contact-options`,
        )
      ).body.channels,
    ).toEqual([]);
    expect(
      (
        await as(buyerA).post('/contact/mobile-intents', {
          companySlug,
          channel: 'WHATSAPP',
        })
      ).status,
    ).toBe(409);
    expect(await db.cTAEvent.count()).toBe(clicks);
    expect((await as(owner).put(path, { enabled: true })).body.isActive).toBe(
      true,
    );
    const events = await db.contactChannelEvent.findMany({
      where: { channelId },
      orderBy: { createdAt: 'asc' },
    });
    expect(events.map((event) => [event.action, event.actorId])).toEqual([
      ['DISABLED', owner.appUserId],
      ['ENABLED', owner.appUserId],
    ]);
  });

  it('records a deletion request, ends access and keeps business owners blocked', async () => {
    // A business owner cannot orphan the business.
    expect((await as(owner).get('/me/deletion')).body).toMatchObject({
      eligible: false,
      blockers: ['ORGANIZATION_MEMBERSHIP'],
    });
    const identity = await createMarketplaceIdentity(app, delivery, {
      email: 's82-delete@example.invalid',
      phone: '+919876082007',
      password: 'Synthetic deletion credential',
    });
    const me = as(identity);
    await me.put(`/me/saved/suppliers/${companySlug}`);
    const browser = await browserLogin(identity);
    expect(
      (
        await me.post('/me/deletion', {
          currentPassword: identity.password,
          confirmation: 'delete',
        })
      ).body.error_code,
    ).toBe('DELETION_CONFIRMATION_REQUIRED');
    expect(
      (
        await me.post('/me/deletion', {
          currentPassword: identity.password,
          confirmation: 'DELETE MY ACCOUNT',
        })
      ).status,
    ).toBe(200);
    expect((await me.get('/me')).status).toBe(401);
    expect((await browser.get('/v1/me')).status).toBe(401);
    const account = await db.appUser.findUniqueOrThrow({
      where: { id: identity.appUserId! },
      include: { deletionRequest: true, savedSuppliers: true },
    });
    expect(account.status).toBe('DELETION_PENDING');
    expect(account.deletionRequest?.status).toBe('REQUESTED');
    // Kept while pending, so a mistaken request can still be cancelled.
    expect(account.savedSuppliers).toHaveLength(1);
    // Signing in again gives no access to the account.
    const again = await freshToken(app, identity).catch(() => null);
    if (again)
      expect((await as({ token: again }).get('/me')).body.error_code).toBe(
        'ACCOUNT_RESTRICTED',
      );
  });

  it('S81 finding A: a link confirmed outside the registering browser cannot activate the registrant password', async () => {
    const email = 's82-prehijack@example.invalid';
    const attacker = request.agent(server());
    expect(
      (
        await browserPost(attacker, '/auth/register', {
          email,
          password: 'Attacker chosen synthetic credential',
          phone: '+919876082008',
          fullName: 'Registrant Fixture',
        })
      ).status,
    ).toBe(200);
    const link = delivery.links.get(email)!.at(-1)!;
    const token = new URL(link).searchParams.get('token')!;
    const inbox = request.agent(server());
    const confirmed = await browserPost(inbox, '/auth/email/confirm-link', {
      token,
    });
    expect(confirmed.body).toMatchObject({
      ok: true,
      nextStep: 'reset-password',
    });
    await expect(
      freshToken(app, {
        email,
        password: 'Attacker chosen synthetic credential',
      }),
    ).rejects.toMatchObject({ code: 'AUTH_REJECTED' });
    // The inbox owner received a reset link and can set the password.
    for (let tries = 0; tries < 100; tries++) {
      if (delivery.links.get(email)!.length > 1) break;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    expect(delivery.links.get(email)!.at(-1)).toMatch(/reset-password/);
  });

  it('checkpoint 1 finding 1: registering an address someone else pre-registered does not trust this browser', async () => {
    const email = 's82-duplicate@example.invalid';
    const attacker = request.agent(server());
    await browserPost(attacker, '/auth/register', {
      email,
      password: 'Attacker chosen synthetic credential',
      phone: '+919876082009',
      fullName: 'Registrant Fixture',
    });
    const original = delivery.links.get(email)!.at(-1)!;
    // The inbox owner registers later with their own password, then opens
    // the original verification email in that same browser.
    const owner = request.agent(server());
    expect(
      (
        await browserPost(owner, '/auth/register', {
          email,
          password: 'Inbox owner synthetic credential',
          phone: '+919876082010',
          fullName: 'Inbox Owner',
        })
      ).status,
    ).toBe(200);
    const confirmed = await browserPost(owner, '/auth/email/confirm-link', {
      token: new URL(original).searchParams.get('token')!,
    });
    expect(confirmed.body.nextStep).toBe('reset-password');
    for (const password of [
      'Attacker chosen synthetic credential',
      'Inbox owner synthetic credential',
    ])
      await expect(freshToken(app, { email, password })).rejects.toMatchObject({
        code: 'AUTH_REJECTED',
      });
  });

  it('checkpoint 1 finding 4: signing in as another account in one browser hides earlier bound selections', async () => {
    const agent = request.agent(server());
    const token = await csrf(agent);
    const selected = await agent
      .post('/v1/contact/intents')
      .set('Origin', web)
      .set('x-csrf-token', token)
      .send({ companySlug, channel: 'WHATSAPP', productId });
    expect(selected.status).toBe(200);
    expect(
      (
        await browserPost(agent, '/auth/login', {
          email: buyerA.email,
          password: buyerA.password,
        })
      ).status,
    ).toBe(200);
    expect(
      (await agent.get('/v1/auth/context')).body.intentIds as string[],
    ).toContain(selected.body.id);
    // Another account signs in in the same browser without signing out.
    expect(
      (
        await browserPost(agent, '/auth/login', {
          email: buyerB.email,
          password: buyerB.password,
        })
      ).status,
    ).toBe(200);
    expect(
      (await agent.get('/v1/auth/context')).body.intentIds as string[],
    ).not.toContain(selected.body.id);
    expect(
      (await agent.get(`/v1/contact/intents/${selected.body.id}`)).status,
    ).toBe(404);
  });

  it('S81 finding B: recovery answers in the same time for known and unknown addresses', async () => {
    const agent = request.agent(server());
    const time = async (email: string) => {
      const token = await csrf(agent);
      const started = process.hrtime.bigint();
      const reply = await agent
        .post('/v1/auth/recovery/request')
        .set('Origin', web)
        .set('x-csrf-token', token)
        .send({ email });
      expect(reply.status).toBe(200);
      return Number(process.hrtime.bigint() - started) / 1e6;
    };
    const median = (values: number[]) =>
      [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]!;
    const known: number[] = [];
    const unknown: number[] = [];
    for (let round = 0; round < 8; round++) {
      await resetRouteThrottles(app);
      known.push(await time(buyerA.email));
      unknown.push(await time(`missing-${round}@example.invalid`));
    }
    const gap = Math.abs(median(known) - median(unknown));
    process.stdout.write(
      `${JSON.stringify({ event: 'recovery_timing', knownMs: median(known), unknownMs: median(unknown), gapMs: gap })}\n`,
    );
    expect(gap).toBeLessThan(25);
  });

  it('S81 finding C: readiness is separate from liveness and coarse', async () => {
    await request(server()).get('/v1/health').expect(200);
    const ready = await request(server()).get('/v1/health/ready');
    expect(ready.status).toBe(200);
    expect(ready.body).toEqual({
      status: 'ready',
      checks: { database: 'ok', email: 'not_configured' },
    });
  });
});
