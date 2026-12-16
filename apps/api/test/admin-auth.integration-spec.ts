import 'reflect-metadata';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rename, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { NestFactory } from '@nestjs/core';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { syntheticPng } from './support/synthetic-png';
import { resetRouteThrottles } from './support/route-throttles';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/common/configure-app';
import { DatabaseService } from '../src/database/database.module';
import { AdminAuthService } from '../src/admin/admin-auth.service';
import { createSelfHostedAuth } from '../src/auth/self-hosted/self-hosted-auth';
import type { SelfHostedDelivery } from '../src/auth/self-hosted/live-delivery';
import { MarketplaceAuth } from '../src/auth/self-hosted/marketplace-auth';
import { StudioService } from '../src/studio/studio.service';
import { TokenVault } from '../src/auth/token-vault';
import { StudioEvidenceService } from '../src/studio/studio-evidence.service';
import { PrivateEvidenceStore } from '../src/studio/private-evidence.store';
import type { AuthRequest, Principal } from '../src/auth/auth.guards';
import { ContactService } from '../src/contact/contact.service';
import { StudioMediaService } from '../src/studio/studio-media.service';
import { LocalMediaStorage } from '../src/studio/media.storage';
import {
  CloudinaryMediaStorage,
  cloudinaryMediaKey,
} from '../src/studio/cloudinary-media.storage';

describe('isolated Better Auth admin API', () => {
  const env = { ...process.env };
  const origin = 'http://localhost:3001';
  const bridge = randomBytes(32).toString('base64');
  const edgeKey = randomBytes(32).toString('base64');
  const stagingIngress = {
    'x-atm-ingress-key': edgeKey,
    'x-atm-client-ip': '192.0.2.50',
  };
  const password = 'Synthetic administrator password';
  const email = 's3-admin@fixture.example';
  const phone = '+919876000068';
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
        throw new Error('SMS is outside the admin flow.');
      },
    },
  };
  let app: INestApplication;
  let db: DatabaseService['client'];
  let marketplace: Awaited<ReturnType<typeof createSelfHostedAuth>>;
  let identityId: string;
  let accountId: string;
  let reviewAuthorization: string;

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
      INGRESS_MODE: 'trusted',
      INGRESS_EDGE_KEY: edgeKey,
      INGRESS_RELAY_KEY: randomBytes(32).toString('base64'),
    });
    app = await NestFactory.create(AppModule, { logger: false });
    configureApp(app, 'http://localhost:3000');
    await app.init();
    db = app.get(DatabaseService).client;
    marketplace = await createSelfHostedAuth(db, delivery.email, delivery);
    const result = await marketplace.api.signUpEmail({
      body: { name: 'Existing Admin Fixture', email, password },
    });
    identityId = result.user.id;
    await marketplace.api.verifyEmail({
      query: { token: new URL(confirmation).searchParams.get('token')! },
    });
    const account = await db.appUser.create({
      data: {
        issuer: 'https://s3-legacy.fixture.example/auth/v1',
        providerSubject: randomUUID(),
        fullName: 'Existing Admin Fixture',
        emailNormalized: email,
        phoneE164: phone,
        emailVerifiedAt: new Date(),
        phoneVerifiedAt: new Date(),
      },
    });
    accountId = account.id;
    await db.selfHostedUser.update({
      where: { id: identityId },
      data: { appUserId: accountId },
    });
  });
  afterAll(async () => {
    await app?.close();
    process.env = env;
  });
  // The suite makes ~50 review decisions; a fast run can cross the per-minute
  // route limit across tests. Each test starts with fresh throttle windows.
  beforeEach(() => resetRouteThrottles(app));

  const api = () => request(app.getHttpServer());
  const bridgeHeaders = { origin, 'x-admin-api-key': bridge };
  const login = () =>
    api()
      .post('/v1/admin/auth/login')
      .set(bridgeHeaders)
      .send({ email, password });
  const me = (token: string) =>
    api()
      .get('/v1/admin/me')
      .set({ ...bridgeHeaders, authorization: `Bearer ${token}` });
  const logout = (token: string) =>
    api()
      .post('/v1/admin/auth/logout')
      .set({ ...bridgeHeaders, authorization: `Bearer ${token}` });

  it('fails closed without delivery and requires the bridge key, admin origin and absence of ambient cookies', async () => {
    expect(
      (await api().get('/v1/admin/auth/status').set(bridgeHeaders).expect(200))
        .body,
    ).toEqual({ ready: false });
    await login().expect(503);
    await api()
      .post('/v1/admin/auth/login')
      .set('origin', origin)
      .send({ email, password })
      .expect(401);
    await api()
      .post('/v1/admin/auth/login')
      .set('x-admin-api-key', bridge)
      .send({ email, password })
      .expect(403);
    await api()
      .post('/v1/admin/auth/login')
      .set({ ...bridgeHeaders, origin: 'https://assammandi.com' })
      .send({ email, password })
      .expect(403);
    await api()
      .post('/v1/admin/auth/login')
      .set({ ...bridgeHeaders, cookie: 'atm_sid=fixture' })
      .send({ email, password })
      .expect(403);
    await me('legacy.jwt.fixture').expect(503);
  });

  it('enforces dual verification and live explicit grants, isolates audiences, and revokes admin sessions', async () => {
    Reflect.set(app.get(AdminAuthService), 'delivery', delivery);
    expect(
      (await api().get('/v1/admin/auth/status').set(bridgeHeaders).expect(200))
        .body,
    ).toEqual({ ready: true });
    await db.adminAccess.create({
      data: {
        userId: accountId,
        grantedBy: 'fixture-operator',
        reason: 'Isolated explicit S3 grant',
      },
    });
    await login().expect(401);
    await db.selfHostedUser.update({
      where: { id: identityId },
      data: { phoneE164: phone, phoneVerifiedAt: new Date() },
    });
    await db.adminAccess.update({
      where: { userId: accountId },
      data: { revokedAt: new Date() },
    });
    await login().expect(401);
    expect(
      await db.selfHostedSession.count({ where: { userId: identityId } }),
    ).toBe(0);
    await db.adminAccess.update({
      where: { userId: accountId },
      data: { revokedAt: null },
    });
    await me('legacy.jwt.fixture').expect(401);
    const signed = await login().expect(200);
    const token = signed.body.accessToken as string;
    expect(signed.headers['set-cookie']).toBeUndefined();
    expect(signed.headers['cache-control']).toContain('no-store');
    const row = await db.selfHostedSession.findFirstOrThrow({
      where: { userId: identityId },
    });
    expect(row.id).toMatch(/^admin_/);
    expect(
      row.expiresAt.getTime() - row.createdAt.getTime(),
    ).toBeGreaterThanOrEqual(3599_000);
    expect(
      row.expiresAt.getTime() - row.createdAt.getTime(),
    ).toBeLessThanOrEqual(3600_000);
    expect((await me(token).expect(200)).body).toEqual({
      id: accountId,
      fullName: 'Existing Admin Fixture',
      email,
      permissions: ['dashboard:read'],
    });
    expect(
      await marketplace.api.getSession({
        headers: new Headers({ authorization: `Bearer ${token}` }),
      }),
    ).toBeNull();
    // Marketplace delivery is not configured in this suite, so every bearer is
    // refused as unavailable; when configured, admin_ sessions get 401 (S81).
    await api()
      .get('/v1/me')
      .set('authorization', `Bearer ${token}`)
      .expect(503);
    await api()
      .get('/v1/admin/me')
      .set({
        ...bridgeHeaders,
        cookie: 'atm_admin=fixture',
        authorization: `Bearer ${token}`,
      })
      .expect(403);
    await api()
      .post('/v1/admin/auth/logout')
      .set({
        ...bridgeHeaders,
        origin: 'https://assammandi.com',
        authorization: `Bearer ${token}`,
      })
      .expect(403);
    const buyer = await marketplace.api.signInEmail({
      body: { email, password },
      returnHeaders: true,
    });
    const buyerToken = buyer.headers.get('set-auth-token')!;
    await me(buyerToken).expect(401);
    await api()
      .get('/v1/admin/applications')
      .set({ ...bridgeHeaders, authorization: `Bearer ${buyerToken}` })
      .expect(401);
    await logout(buyerToken).expect(401);
    expect(
      await marketplace.api.getSession({
        headers: new Headers({ authorization: `Bearer ${buyerToken}` }),
      }),
    ).not.toBeNull();

    await db.adminAccess.update({
      where: { userId: accountId },
      data: { revokedAt: new Date() },
    });
    await me(token).expect(403);
    const deleteSession = jest
      .spyOn(db.selfHostedSession, 'deleteMany')
      .mockRejectedValueOnce(new Error('Synthetic database write failure'));
    try {
      await logout(token).expect(500);
      expect(
        await db.selfHostedSession.findUnique({ where: { id: row.id } }),
      ).not.toBeNull();
    } finally {
      deleteSession.mockRestore();
    }
    await logout(token).expect(204);
    expect(
      await db.selfHostedSession.findUnique({ where: { id: row.id } }),
    ).toBeNull();
    await me(token).expect(401);
    await db.adminAccess.update({
      where: { userId: accountId },
      data: { revokedAt: null },
    });
    const expiring = await login().expect(200);
    await db.selfHostedSession.updateMany({
      where: { userId: identityId, id: { startsWith: 'admin_' } },
      data: { expiresAt: new Date(0) },
    });
    await me(expiring.body.accessToken).expect(401);
  }, 20_000);

  it('reviews immutable initial submissions and publishes only after safe, recorded evidence review', async () => {
    const headers = {
      ...bridgeHeaders,
      authorization: `Bearer ${(await login().expect(200)).body.accessToken}`,
    };
    reviewAuthorization = headers.authorization;
    await api().get('/v1/admin/applications').set('origin', origin).expect(401);
    await api().get('/v1/admin/applications').set(bridgeHeaders).expect(401);
    const owner = await db.appUser.create({
      data: {
        issuer: 'urn:test:initial-review',
        providerSubject: randomUUID(),
        fullName: 'Application owner',
        emailNormalized: 'review-owner@fixture.example',
        phoneE164: '+919876000069',
        emailVerifiedAt: new Date(),
        phoneVerifiedAt: new Date(),
      },
    });
    const principal: Principal = {
      account: { ...owner, professionalProfile: null },
      issuer: owner.issuer,
      accessToken: 'fixture',
      user: {
        id: owner.providerSubject,
        email: owner.emailNormalized,
        phone: owner.phoneE164,
        email_confirmed_at: new Date().toISOString(),
        phone_confirmed_at: new Date().toISOString(),
      },
    };
    const region = await db.region.create({
      data: {
        slug: 'initial-review-test',
        name: 'Application region',
        countryCode: 'IN',
      },
    });
    const role = await db.businessRole.create({
      data: { slug: 'initial-review-test', name: 'Application category' },
    });
    const tea = await db.teaType.create({
      data: { slug: 'initial-review-test', name: 'Application tea' },
    });
    const org = await db.organization.create({
      data: {
        slug: 'initial-review-test',
        publicName: 'Initial Review Fixture',
        legalName: 'Initial Review Fixture Ltd',
        city: 'Guwahati',
        regionId: region.id,
        description: 'A submitted manufacturer description for isolated tests.',
        roles: { create: { roleId: role.id } },
        teaTypes: { create: { teaTypeId: tea.id } },
        memberships: { create: { userId: owner.id, role: 'OWNER' } },
        contactChannels: {
          create: { kind: 'PHONE', encryptedDestination: 'fixture-secret' },
        },
      },
    });
    const location = await mkdtemp(join(tmpdir(), 'atm-review-'));
    const previousPath = process.env.PRIVATE_EVIDENCE_DIR;
    process.env.PRIVATE_EVIDENCE_DIR = location;
    const evidence = app.get(StudioEvidenceService);
    const studio = app.get(StudioService);
    const store = app.get(PrivateEvidenceStore);
    const scan = jest.spyOn(store, 'scan').mockResolvedValue('PENDING');
    const ready = jest.spyOn(store, 'reviewAvailable').mockResolvedValue(false);
    const upload = async () => {
      const buffer = Buffer.from('%PDF-1.4\nIsolated evidence\n%%EOF');
      return Promise.all(
        ['BUSINESS_IDENTITY', 'REPRESENTATIVE_AUTHORITY'].map((kind) =>
          evidence.upload(principal, org.id, kind, {
            buffer,
            size: buffer.length,
            mimetype: 'application/pdf',
            originalname: `${kind}.pdf`,
          }),
        ),
      );
    };
    const latest = () =>
      db.organizationRevision.findFirstOrThrow({
        where: { organizationId: org.id, isInitial: true },
        orderBy: { version: 'desc' },
      });
    const decision = (id: string, body: object) =>
      api()
        .post(`/v1/admin/applications/${id}/decision`)
        .set(headers)
        .send(body);
    try {
      const documents = await upload();
      await evidence.submit(principal, org.id);
      const first = await latest();
      const queue = await api()
        .get('/v1/admin/applications?search=Initial%20Review&pageSize=1')
        .set(headers)
        .expect(200);
      expect(queue.body).toMatchObject({
        total: 1,
        pageSize: 1,
        items: [
          {
            id: first.id,
            ownerId: owner.id,
            categories: [role.name],
            evidenceStatus: 'PENDING',
          },
        ],
      });
      const detail = await api()
        .get(`/v1/admin/applications/${first.id}`)
        .set(headers)
        .expect(200);
      expect(detail.body).toMatchObject({
        teaTypes: [tea.name],
        reviewAvailable: false,
        channels: [{ kind: 'PHONE', isActive: false }],
      });
      expect(JSON.stringify(detail.body)).not.toMatch(
        /fixture-secret|storageKey|sha256/,
      );
      await db.organizationMembership.create({
        data: { organizationId: org.id, userId: accountId, role: 'EDITOR' },
      });
      await decision(first.id, {
        decision: 'REJECTED',
        version: first.version,
        reason: 'Conflicted reviewer',
      }).expect(403);
      await db.organizationMembership.delete({
        where: {
          organizationId_userId: { organizationId: org.id, userId: accountId },
        },
      });
      await db.organization.update({
        where: { id: org.id },
        data: { isDemo: true },
      });
      await api()
        .get(`/v1/admin/applications/${first.id}`)
        .set(headers)
        .expect(404);
      await db.organization.update({
        where: { id: org.id },
        data: { isDemo: false },
      });
      await api().get(`/v1/companies/${org.slug}`).expect(404);
      await api()
        .get(`/v1/admin/applications/${first.id}/evidence/${documents[0]!.id}`)
        .set(headers)
        .expect(409);
      await decision(first.id, {
        decision: 'APPROVED',
        version: first.version,
        reviewedEvidenceIds: documents.map(({ id }) => id),
      }).expect(409);
      await decision(first.id, {
        decision: 'REJECTED',
        version: first.version,
        reason: '  ',
      }).expect(422);
      await decision(first.id, {
        decision: 'CHANGES_REQUESTED',
        version: first.version,
        reason: 'Update the company filing.',
      }).expect(204);
      expect(await studio.detail(principal, org.id)).toMatchObject({
        status: 'DRAFT',
        initialReview: {
          status: 'CHANGES_REQUESTED',
          reason: 'Update the company filing.',
        },
      });
      await evidence.submit(principal, org.id);
      const second = await latest();
      const history = await api()
        .get(
          '/v1/admin/applications?status=CHANGES_REQUESTED&search=Initial%20Review',
        )
        .set(headers)
        .expect(200);
      expect(history.body.items).toEqual([
        expect.objectContaining({
          id: first.id,
          status: 'CHANGES_REQUESTED',
          reviewerId: accountId,
        }),
      ]);
      await decision(first.id, {
        decision: 'REJECTED',
        version: first.version,
        reason: 'Duplicate',
      }).expect(409);
      await decision(second.id, {
        decision: 'REJECTED',
        version: second.version,
        reason: 'Authority could not be confirmed.',
      }).expect(204);
      expect(await studio.detail(principal, org.id)).toMatchObject({
        status: 'REJECTED',
        initialReview: {
          status: 'REJECTED',
          reason: 'Authority could not be confirmed.',
        },
      });
      await api().get(`/v1/companies/${org.slug}`).expect(404);

      scan.mockResolvedValue('ACCEPTED');
      const updated = await upload();
      await evidence.submit(principal, org.id);
      const third = await latest();
      const approval = {
        decision: 'APPROVED',
        version: third.version,
        reviewedEvidenceIds: updated.map(({ id }) => id),
      };
      await decision(third.id, approval).expect(409);
      ready.mockResolvedValue(true);
      await api()
        .get(`/v1/admin/applications/${third.id}/evidence/${documents[0]!.id}`)
        .set(headers)
        .expect(404);
      const file = await api()
        .get(`/v1/admin/applications/${third.id}/evidence/${updated[0]!.id}`)
        .set(headers)
        .expect(200);
      expect(file.headers['content-disposition']).toContain('attachment');
      expect(file.headers['cache-control']).toContain('no-store');
      await decision(third.id, {
        ...approval,
        reviewedEvidenceIds: [updated[0]!.id],
      }).expect(409);
      await decision(third.id, { ...approval, version: second.version }).expect(
        409,
      );
      const results = await Promise.all([
        decision(third.id, approval),
        decision(third.id, approval),
      ]);
      expect(results.map((response) => response.status).sort()).toEqual([
        204, 409,
      ]);
      const approved = await latest();
      expect(approved).toMatchObject({
        status: 'APPROVED',
        reviewedByUserId: accountId,
        reviewedEvidenceIds: expect.arrayContaining(
          approval.reviewedEvidenceIds,
        ),
      });
      expect(await studio.detail(principal, org.id)).toMatchObject({
        status: 'APPROVED',
        initialReview: { status: 'APPROVED' },
      });
      const company = await api().get(`/v1/companies/${org.slug}`).expect(200);
      expect(company.body).toMatchObject({
        publicName: org.publicName,
        verified: false,
      });
      expect(JSON.stringify(company.body)).not.toMatch(
        /fixture-secret|originalFileName|storageKey/,
      );
      const channel = await db.contactChannel.findFirstOrThrow({
        where: { organizationId: org.id },
      });
      expect(channel.isActive).toBe(false);
      const vault = new TokenVault(
        Buffer.from(process.env.AUTH_TOKEN_ENCRYPTION_KEY!, 'base64'),
      );
      const oldPhone = '+919876000010';
      const newPhone = '+919876000027';
      const active = await db.contactChannel.update({
        where: { id: channel.id },
        data: {
          status: 'APPROVED',
          isActive: true,
          encryptedDestination: vault.seal(oldPhone, `contact:${channel.id}`),
        },
      });
      const professionalProfile = await db.professionalProfile.create({
        data: { userId: owner.id, purpose: 'SOURCING' },
      });
      const native = {
        principal: { ...principal, account: { ...owner, professionalProfile } },
      } as AuthRequest;
      const contactService = app.get(ContactService);
      const intentInput = { companySlug: org.slug, channel: 'PHONE' as const };
      const oldIntent = await contactService.create(native, intentInput, true);
      const live = async () => {
        const row = await db.contactChannel.findUniqueOrThrow({
          where: { id: channel.id },
        });
        return vault.open(row.encryptedDestination, `contact:${row.id}`);
      };
      const input = {
        publicName: 'Revised Review Fixture',
        legalName: org.legalName!,
        description: org.description,
        capabilities: [],
        city: org.city,
        regionId: org.regionId,
        countryCode: org.countryCode,
        roleIds: [role.id],
        teaTypeIds: [tea.id],
        processingMethodIds: [],
      };
      const decideChange = (kind: string, id: string, body: object) =>
        api()
          .post(`/v1/admin/changes/${kind}/${id}/decision`)
          .set(headers)
          .send({ confirmed: true, ...body });
      const proposal = () =>
        db.contactChannelProposal.findFirstOrThrow({
          where: { organizationId: org.id, status: 'IN_REVIEW', kind: 'PHONE' },
        });
      const initialRevision = await studio.saveRevision(
        principal,
        org.id,
        input,
      );
      await studio.saveContact(principal, org.id, 'PHONE', {
        destination: newPhone,
      });
      await evidence.submit(principal, org.id);
      const firstContact = await proposal();
      await api()
        .get('/v1/admin/changes/revisions')
        .set(bridgeHeaders)
        .expect(401);
      const revisions = await api()
        .get('/v1/admin/changes/revisions')
        .set(headers)
        .expect(200);
      expect(revisions.body.items).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: initialRevision.id }),
        ]),
      );
      const contacts = await api()
        .get('/v1/admin/changes/contacts')
        .set(headers)
        .expect(200);
      expect(contacts.body.items).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: firstContact.id, channel: 'PHONE' }),
        ]),
      );
      const pendingRevision = await api()
        .get(`/v1/admin/changes/revisions/${initialRevision.id}`)
        .set(headers)
        .expect(200);
      expect(pendingRevision.body.changes).toEqual([
        {
          field: 'Public name',
          current: org.publicName,
          proposed: input.publicName,
        },
      ]);
      const pendingContact = await api()
        .get(`/v1/admin/changes/contacts/${firstContact.id}`)
        .set(headers)
        .expect(200);
      expect(JSON.stringify(pendingContact.body)).not.toMatch(
        /9198760000|encryptedDestination/,
      );
      expect(pendingContact.body.changes).toEqual([
        {
          field: 'PHONE',
          current: '•••10',
          proposed: '•••27 · different destination',
        },
      ]);
      expect(await live()).toBe(oldPhone);
      expect(
        (await api().get(`/v1/companies/${org.slug}`).expect(200)).body
          .publicName,
      ).toBe(org.publicName);
      await decideChange('revisions', initialRevision.id, {
        decision: 'CHANGES_REQUESTED',
        version: String(initialRevision.version),
      }).expect(422);
      await decideChange('revisions', initialRevision.id, {
        decision: 'CHANGES_REQUESTED',
        version: String(initialRevision.version),
        reason: 'Clarify the public name.',
      }).expect(204);
      await decideChange('contacts', firstContact.id, {
        decision: 'CHANGES_REQUESTED',
        version: firstContact.updatedAt.toISOString(),
        reason: 'Confirm the new contact.',
      }).expect(204);
      expect(await studio.listContacts(principal, org.id)).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            pendingStatus: 'CHANGES_REQUESTED',
            reviewReason: 'Confirm the new contact.',
          }),
        ]),
      );
      expect(await studio.revision(principal, org.id)).toMatchObject({
        revision: {
          status: 'CHANGES_REQUESTED',
          reviewReason: 'Clarify the public name.',
        },
      });
      const replacement = await studio.saveRevision(principal, org.id, input);
      expect(replacement.version).toBeGreaterThan(initialRevision.version);
      await studio.saveContact(principal, org.id, 'PHONE', {
        destination: newPhone,
      });
      await evidence.submit(principal, org.id);
      const rejectedContact = await proposal();
      await decideChange('contacts', rejectedContact.id, {
        decision: 'REJECTED',
        version: rejectedContact.updatedAt.toISOString(),
        reason: 'Use a supplier contact.',
      }).expect(204);
      expect(await live()).toBe(oldPhone);
      expect(await studio.listContacts(principal, org.id)).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            reviewStatus: 'REJECTED',
            reviewReason: 'Use a supplier contact.',
          }),
        ]),
      );
      const revise = {
        decision: 'APPROVED',
        version: String(replacement.version),
        reviewedEvidenceIds: updated.map(({ id }) => id),
      };
      await decideChange('revisions', replacement.id, {
        ...revise,
        version: String(initialRevision.version),
      }).expect(409);
      await decideChange('revisions', replacement.id, {
        ...revise,
        reviewedEvidenceIds: documents.map(({ id }) => id),
      }).expect(409);
      ready.mockResolvedValue(false);
      await decideChange('revisions', replacement.id, revise).expect(409);
      ready.mockResolvedValue(true);
      const approvedChanges = await Promise.all([
        decideChange('revisions', replacement.id, revise),
        decideChange('revisions', replacement.id, revise),
      ]);
      expect(approvedChanges.map((item) => item.status).sort()).toEqual([
        204, 409,
      ]);
      expect(await live()).toBe(oldPhone);
      expect(
        (await api().get(`/v1/companies/${org.slug}`).expect(200)).body,
      ).toMatchObject({ publicName: input.publicName, verified: false });
      expect(await studio.revision(principal, org.id)).toMatchObject({
        revision: { status: 'APPROVED' },
      });
      const reviewHistory = await api()
        .get(`/v1/admin/changes/revisions/${replacement.id}`)
        .set(headers)
        .expect(200);
      expect(reviewHistory.body.history).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            id: initialRevision.id,
            status: 'CHANGES_REQUESTED',
            reviewerId: accountId,
          }),
        ]),
      );

      await studio.saveContact(principal, org.id, 'PHONE', {
        destination: newPhone,
      });
      await evidence.submit(principal, org.id);
      const finalContact = await proposal();
      const activate = {
        decision: 'APPROVED',
        version: finalContact.updatedAt.toISOString(),
      };
      ready.mockResolvedValue(false);
      await decideChange('contacts', finalContact.id, activate).expect(409);
      ready.mockResolvedValue(true);
      await decideChange('contacts', finalContact.id, activate).expect(204);
      expect(await live()).toBe(newPhone);
      await expect(
        contactService.resolve(oldIntent.id, native, true),
      ).rejects.toMatchObject({ code: 'CONTACT_UNAVAILABLE' });
      const newIntent = await contactService.create(native, intentInput, true);
      await expect(
        contactService.resolve(newIntent.id, native, true),
      ).resolves.toMatchObject({ destination: `tel:${newPhone}` });
      expect(
        (
          await db.contactChannel.findUniqueOrThrow({
            where: { id: channel.id },
          })
        ).updatedAt.getTime(),
      ).toBeGreaterThan(active.updatedAt.getTime());
      expect(
        await db.contactChannelProposal.findUniqueOrThrow({
          where: { id: finalContact.id },
        }),
      ).toMatchObject({
        status: 'APPROVED',
        reviewedByUserId: accountId,
        reviewedAt: expect.any(Date),
      });
      expect(await studio.listContacts(principal, org.id)).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ reviewStatus: 'APPROVED' }),
        ]),
      );
      await expect(
        studio.detail(
          {
            ...principal,
            account: { ...owner, id: accountId, professionalProfile: null },
          },
          org.id,
        ),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    } finally {
      scan.mockRestore();
      ready.mockRestore();
      await db.organization.update({
        where: { id: org.id },
        data: { status: 'ARCHIVED' },
      });
      await db.region.update({
        where: { id: region.id },
        data: { isActive: false },
      });
      await db.businessRole.update({
        where: { id: role.id },
        data: { isActive: false },
      });
      await db.teaType.update({
        where: { id: tea.id },
        data: { isActive: false },
      });
      if (previousPath === undefined) delete process.env.PRIVATE_EVIDENCE_DIR;
      else process.env.PRIVATE_EVIDENCE_DIR = previousPath;
      await rm(location, { recursive: true, force: true });
    }
  }, 35_000);

  it('protects the business verification queue with a current administrator session', async () => {
    await api().get('/v1/admin/verifications').set(bridgeHeaders).expect(401);
    await api()
      .get('/v1/admin/verifications')
      .set({ ...bridgeHeaders, authorization: reviewAuthorization })
      .expect(200)
      .expect({ items: [], page: 1, total: 0 });
  });

  it('verifies private business evidence separately and removes revoked or expired badges', async () => {
    const headers = { ...bridgeHeaders, authorization: reviewAuthorization };
    const ownerEmail = 'verification@fixture.example';
    const ownerPhone = '+919876000073';
    const owner = await db.appUser.create({
      data: {
        issuer: 'urn:fixture:verification',
        providerSubject: randomUUID(),
        fullName: 'Verification fixture owner',
        emailNormalized: ownerEmail,
        phoneE164: ownerPhone,
        emailVerifiedAt: new Date(),
        phoneVerifiedAt: new Date(),
      },
    });
    const { user } = await marketplace.api.signUpEmail({
      body: { name: owner.fullName, email: ownerEmail, password },
    });
    await marketplace.api.verifyEmail({
      query: { token: new URL(confirmation).searchParams.get('token')! },
    });
    await db.selfHostedUser.update({
      where: { id: user.id },
      data: {
        appUserId: owner.id,
        phoneE164: ownerPhone,
        phoneVerifiedAt: new Date(),
      },
    });
    const region = await db.region.create({
      data: {
        slug: 'verification-fixture',
        name: 'Verification fixture region',
        countryCode: 'IN',
      },
    });
    const org = await db.organization.create({
      data: {
        slug: 'verification-fixture',
        publicName: 'Verification Fixture Supplier',
        description: 'Disposable fixture.',
        city: 'Guwahati',
        regionId: region.id,
        memberships: { create: { userId: owner.id, role: 'OWNER' } },
      },
    });
    const other = await db.organization.create({
      data: {
        slug: 'other-verification-fixture',
        publicName: 'Other verification fixture',
        description: 'Disposable fixture.',
        city: 'Guwahati',
        regionId: region.id,
      },
    });
    const folder = await mkdtemp(join(tmpdir(), 'atm-business-verification-'));
    const oldDir = process.env.PRIVATE_EVIDENCE_DIR;
    process.env.PRIVATE_EVIDENCE_DIR = folder;
    const scanner = app.get(PrivateEvidenceStore);
    const available = jest
      .spyOn(scanner, 'reviewAvailable')
      .mockResolvedValue(true);
    const scan = jest.spyOn(scanner, 'scan').mockResolvedValue('ACCEPTED');
    const marketplaceAuth = app.get(MarketplaceAuth);
    const oldDelivery = Reflect.get(marketplaceAuth, 'delivery');
    Reflect.set(marketplaceAuth, 'delivery', delivery);
    const client = request.agent(app.getHttpServer());
    const studioOrigin = 'http://localhost:3000';
    const token = async () =>
      (await client.get('/v1/auth/csrf').expect(200)).body.csrfToken as string;
    const post = async (path: string, body: object) => {
      const csrf = await token();
      return client
        .post(path)
        .set('origin', studioOrigin)
        .set('x-csrf-token', csrf)
        .send(body);
    };
    const studio = `/v1/studio/organizations/${org.id}`;
    const state = `${studio}/verification`;
    const path = '/v1/admin/verifications';
    const publicPath = `/v1/companies/${org.slug}`;
    type Case = { id: string; version: number };
    const decide = (
      item: Case,
      decision: string,
      evidenceIds: string[] = [],
      reason?: string,
    ) =>
      api().post(`${path}/${item.id}/decision`).set(headers).send({
        decision,
        version: item.version,
        confirmed: true,
        reviewedEvidenceIds: evidenceIds,
        reason,
      });
    const submitted = async (evidenceIds: string[]) => {
      const result = await post(state, { evidenceIds });
      expect(result.status).toBe(201);
      expect(result.body.latest.status).toBe('IN_REVIEW');
      return result.body.latest as Case;
    };
    const publicBadge = (verified: boolean) =>
      api()
        .get(publicPath)
        .expect(200)
        .expect('Cache-Control', 'no-store')
        .expect(({ body }) => {
          expect(body.verified).toBe(verified);
          expect(JSON.stringify(body)).not.toMatch(
            /ownerEmail|storageKey|fixture-id\.pdf|Revoked for/,
          );
        });
    try {
      expect(
        (await post('/v1/auth/login', { email: ownerEmail, password })).status,
      ).toBe(200);
      expect(
        (await post(state, { evidenceIds: [randomUUID(), randomUUID()] }))
          .status,
      ).toBe(409);
      await client
        .get(`/v1/studio/organizations/${other.id}/verification`)
        .expect(404);
      await api().get(state).expect(401);
      await db.organization.update({
        where: { id: org.id },
        data: { status: 'APPROVED', publishedAt: new Date() },
      });
      await publicBadge(false);
      expect(
        (await post(state, { evidenceIds: [randomUUID(), randomUUID()] }))
          .status,
      ).toBe(422);
      const evidenceIds: string[] = [];
      const unsafeToken = await token();
      scan.mockResolvedValueOnce('REJECTED');
      await client
        .post(`${studio}/evidence`)
        .set('origin', studioOrigin)
        .set('x-csrf-token', unsafeToken)
        .field('kind', 'BUSINESS_IDENTITY')
        .attach(
          'file',
          Buffer.from('%PDF-1.4\nSynthetic scanner rejection fixture\n%%EOF'),
          {
            filename: 'rejected.pdf',
            contentType: 'application/pdf',
          },
        )
        .expect(422)
        .expect(({ body }) => expect(body.error_code).toBe('EVIDENCE_UNSAFE'));
      await client.get(`${studio}/evidence`).expect(200, []);
      for (const [kind, name] of [
        ['BUSINESS_IDENTITY', 'fixture-id.pdf'],
        ['REPRESENTATIVE_AUTHORITY', 'fixture-authority.pdf'],
      ] as const) {
        const csrf = await token();
        const doc = await client
          .post(`${studio}/evidence`)
          .set('origin', studioOrigin)
          .set('x-csrf-token', csrf)
          .field('kind', kind)
          .attach('file', Buffer.from(`%PDF-1.4\nSynthetic ${kind}\n%%EOF`), {
            filename: name,
            contentType: 'application/pdf',
          })
          .expect(201);
        evidenceIds.push(doc.body.id);
      }
      const first = await submitted(evidenceIds);
      expect((await post(state, { evidenceIds })).status).toBe(409);
      await publicBadge(false);
      const pending = await api()
        .get(path)
        .query({ company: 'Verification Fixture Supplier' })
        .set(headers)
        .expect(200);
      expect(pending.body).toMatchObject({
        total: 1,
        items: [{ id: first.id, publicationStatus: 'APPROVED' }],
      });
      const detail = await api()
        .get(`${path}/${first.id}`)
        .set(headers)
        .expect(200);
      expect(detail.body).toMatchObject({
        ownerEmail,
        approvalAvailable: true,
      });
      expect(JSON.stringify(detail.body)).not.toMatch(
        /storageKey|sha256|\.enc/,
      );
      const evidenceUrl = `${path}/${first.id}/evidence/${evidenceIds[0]}`;
      await api().get(evidenceUrl).set(bridgeHeaders).expect(401);
      await api()
        .get(evidenceUrl)
        .set(headers)
        .expect(200)
        .expect('Cache-Control', 'private, no-store')
        .expect(
          'Content-Disposition',
          'attachment; filename="private-evidence"',
        );
      available.mockResolvedValue(false);
      await decide(first, 'APPROVED', evidenceIds).expect(409);
      available.mockResolvedValue(true);
      const documentPath = join(folder, org.id, `${evidenceIds[0]}.enc`);
      await rename(documentPath, `${documentPath}.missing`);
      try {
        await api().get(evidenceUrl).set(headers).expect(503);
        await decide(first, 'APPROVED', evidenceIds).expect(503);
      } finally {
        await rename(`${documentPath}.missing`, documentPath);
      }
      scan.mockResolvedValue('PENDING');
      await decide(first, 'APPROVED', evidenceIds).expect(409);
      scan.mockResolvedValue('ACCEPTED');
      await decide(first, 'APPROVED', []).expect(409);
      await decide(first, 'CHANGES_REQUESTED', []).expect(422);
      await decide(
        first,
        'CHANGES_REQUESTED',
        [],
        'Provide an updated authorization.',
      ).expect(204);
      const studioStatus = await client.get(state).expect(200);
      expect(studioStatus.body).toMatchObject({
        latest: {
          status: 'CHANGES_REQUESTED',
          reason: 'Provide an updated authorization.',
        },
        evidence: expect.arrayContaining([
          expect.objectContaining({ id: evidenceIds[0] }),
        ]),
      });
      await decide(
        await submitted(evidenceIds),
        'REJECTED',
        [],
        'Evidence did not match the business.',
      ).expect(204);
      const current = await submitted(evidenceIds);
      await db.organizationMembership.create({
        data: { organizationId: org.id, userId: accountId, role: 'EDITOR' },
      });
      await decide(current, 'APPROVED', evidenceIds).expect(403);
      await db.organizationMembership.delete({
        where: {
          organizationId_userId: { organizationId: org.id, userId: accountId },
        },
      });
      await decide(
        { ...current, version: first.version },
        'APPROVED',
        evidenceIds,
      ).expect(409);
      const decisions = await Promise.all([
        decide(current, 'APPROVED', evidenceIds),
        decide(current, 'APPROVED', evidenceIds),
      ]);
      expect(decisions.map((result) => result.status).sort()).toEqual([
        204, 409,
      ]);
      await publicBadge(true);
      const verifiedQueue = await api()
        .get('/v1/companies')
        .query({ verified: 'true', q: 'Verification Fixture Supplier' })
        .expect(200);
      expect(verifiedQueue.body.total).toBe(1);
      await db.organization.update({
        where: { id: org.id },
        data: { status: 'SUSPENDED' },
      });
      await api().get(publicPath).expect(404);
      await db.organization.update({
        where: { id: org.id },
        data: { status: 'APPROVED' },
      });
      await decide(
        current,
        'REVOKED',
        [],
        'Revoked for invalid authority.',
      ).expect(204);
      await publicBadge(false);
      expect((await client.get(state).expect(200)).body.latest).toMatchObject({
        status: 'REVOKED',
        revocationReason: 'Revoked for invalid authority.',
      });
      const renewed = await submitted(evidenceIds);
      await decide(renewed, 'APPROVED', evidenceIds).expect(204);
      await db.businessVerification.update({
        where: { id: renewed.id },
        data: {
          reviewedAt: new Date('2020-01-01'),
          expiresAt: new Date('2021-01-01'),
        },
      });
      await publicBadge(false);
      expect((await client.get(state).expect(200)).body.latest.status).toBe(
        'EXPIRED',
      );
      const audit = await api()
        .get(`${path}/${renewed.id}`)
        .set(headers)
        .expect(200);
      expect(
        audit.body.history.map((item: { status: string }) => item.status),
      ).toEqual(['EXPIRED', 'REVOKED', 'REJECTED', 'CHANGES_REQUESTED']);
      expect(audit.body.history[1]).toMatchObject({
        reviewerId: accountId,
        revokedById: accountId,
      });
    } finally {
      available.mockRestore();
      scan.mockRestore();
      Reflect.set(marketplaceAuth, 'delivery', oldDelivery);
      if (oldDir === undefined) delete process.env.PRIVATE_EVIDENCE_DIR;
      else process.env.PRIVATE_EVIDENCE_DIR = oldDir;
      await db.organization.update({
        where: { id: org.id },
        data: { status: 'DRAFT', publishedAt: null },
      });
      await db.region.update({
        where: { id: region.id },
        data: { isActive: false },
      });
      await rm(folder, { recursive: true, force: true });
    }
  }, 40_000);

  it('serves the product review queue only to an authorized administrator', async () => {
    await api().get('/v1/admin/product-reviews').set(bridgeHeaders).expect(401);
    await api()
      .get('/v1/admin/product-reviews')
      .set({ ...bridgeHeaders, authorization: reviewAuthorization })
      .expect(200)
      .expect({ items: [], page: 1, total: 0 });
  });

  it('publishes only reviewed product versions while preserving media and archive boundaries', async () => {
    const headers = { ...bridgeHeaders, authorization: reviewAuthorization };
    const studioOrigin = 'http://localhost:3000';
    const ownerEmail = 'product-review@fixture.example';
    const ownerPhone = '+919876000072';
    const owner = await db.appUser.create({
      data: {
        issuer: 'urn:fixture:product-review',
        providerSubject: randomUUID(),
        fullName: 'Product fixture owner',
        emailNormalized: ownerEmail,
        phoneE164: ownerPhone,
        emailVerifiedAt: new Date(),
        phoneVerifiedAt: new Date(),
      },
    });
    const { user } = await marketplace.api.signUpEmail({
      body: { name: owner.fullName, email: ownerEmail, password },
    });
    await marketplace.api.verifyEmail({
      query: { token: new URL(confirmation).searchParams.get('token')! },
    });
    await db.selfHostedUser.update({
      where: { id: user.id },
      data: {
        appUserId: owner.id,
        phoneE164: ownerPhone,
        phoneVerifiedAt: new Date(),
      },
    });
    const region = await db.region.create({
      data: {
        slug: 'product-review-test',
        name: 'Product review region',
        countryCode: 'IN',
      },
    });
    const type = await db.teaType.create({
      data: { slug: 'product-review-test', name: 'Product review tea type' },
    });
    const companyData = {
      description: 'Disposable listing review fixture.',
      city: 'Guwahati',
      regionId: region.id,
    };
    const company = await db.organization.create({
      data: {
        ...companyData,
        slug: 'product-review-test',
        publicName: 'Listing Review Fixture',
        memberships: { create: { userId: owner.id, role: 'OWNER' } },
      },
    });
    const other = await db.organization.create({
      data: {
        ...companyData,
        slug: 'product-review-other',
        publicName: 'Other Listing Fixture',
      },
    });
    const folder = await mkdtemp(join(tmpdir(), 'atm-product-media-'));
    const oldMediaDir = process.env.PRIVATE_MEDIA_DIR;
    process.env.PRIVATE_MEDIA_DIR = folder;
    const marketplaceAuth = app.get(MarketplaceAuth);
    const oldDelivery = Reflect.get(marketplaceAuth, 'delivery');
    Reflect.set(marketplaceAuth, 'delivery', delivery);
    const client = request.agent(app.getHttpServer());
    const csrf = async () =>
      (await client.get('/v1/auth/csrf').expect(200)).body.csrfToken as string;
    const write = async (
      method: 'post' | 'patch' | 'delete',
      path: string,
      body: object = {},
    ) => {
      const token = await csrf();
      return client[method](path)
        .set('origin', studioOrigin)
        .set('x-csrf-token', token)
        .send(body);
    };
    const reviewPath = '/v1/admin/product-reviews';
    const queued = async (product: string) =>
      (
        await api()
          .get(reviewPath)
          .query({ company: 'Listing Review', product })
          .set(headers)
          .expect(200)
      ).body.items[0] as { id: string; version: number };
    const decide = (
      review: { id: string; version: number },
      decision: string,
      reason?: string,
    ) =>
      api()
        .post(`${reviewPath}/${review.id}/decision`)
        .set(headers)
        .send({ version: review.version, confirmed: true, decision, reason });
    const products = `/v1/studio/organizations/${company.id}/products`;
    const original = {
      title: 'Review Fixture Assam',
      description: 'The approved listing description.',
      teaTypeId: type.id,
      originId: region.id,
      specifications: { Packaging: 'Pouch' },
    };
    try {
      expect(
        (await write('post', '/v1/auth/login', { email: ownerEmail, password }))
          .status,
      ).toBe(200);
      const created = await write('post', products, original);
      expect(created.status).toBe(201);
      const product = created.body as { id: string; slug: string };
      const ownerPath = `${products}/${product.id}`;
      const publicPath = `/v1/companies/${company.slug}/teas/${product.slug}`;
      expect((await write('post', `${ownerPath}/submit`)).status).toBe(409);
      expect(
        (
          await write(
            'patch',
            `/v1/studio/organizations/${other.id}/products/${product.id}`,
            original,
          )
        ).status,
      ).toBe(404);
      await api().get(publicPath).expect(404);
      await db.organization.update({
        where: { id: company.id },
        data: { status: 'APPROVED', publishedAt: new Date() },
      });
      await client
        .post(`${ownerPath}/submit`)
        .set('origin', studioOrigin)
        .send({})
        .expect(403);
      expect((await write('post', `${ownerPath}/submit`)).body).toMatchObject({
        status: 'IN_REVIEW',
        reviewStatus: 'IN_REVIEW',
      });
      const first = await queued(original.title);
      await api().get(publicPath).expect(404);
      const png = syntheticPng();
      const image = await client
        .post(`/v1/studio/organizations/${company.id}/media`)
        .set('origin', studioOrigin)
        .set('x-csrf-token', await csrf())
        .field('category', 'PRODUCT')
        .field('productId', product.id)
        .field('altText', 'Fixture product photo')
        .field('license', 'Fixture license')
        .attach('file', png, {
          filename: 'fixture-product.png',
          contentType: 'image/png',
        })
        .expect(201);
      expect(
        (
          await write(
            'post',
            `/v1/studio/organizations/${company.id}/media/${image.body.id}/submit`,
          )
        ).status,
      ).toBe(201);
      const detail = await api()
        .get(`${reviewPath}/${first.id}`)
        .set(headers)
        .expect(200);
      expect(detail.body).toMatchObject({
        current: null,
        proposed: {
          title: original.title,
          teaType: type.name,
          origin: region.name,
          specifications: { Packaging: 'Pouch' },
        },
        media: [
          {
            label: 'fixture-product.png',
            status: 'IN_REVIEW',
            reviewStatus: 'IN_REVIEW',
          },
        ],
      });
      const mediaDecision = (version: string) =>
        api()
          .post(
            `/v1/admin/media-reviews/${detail.body.media[0].reviewId}/decision`,
          )
          .set(headers)
          .send({ decision: 'APPROVED', version, confirmed: true });
      const mediaDetail = await api()
        .get(`/v1/admin/media-reviews/${detail.body.media[0].reviewId}`)
        .set(headers)
        .expect(200);
      await mediaDecision(mediaDetail.body.version).expect(409);
      await db.adminAccess.update({
        where: { userId: accountId },
        data: { revokedAt: new Date() },
      });
      await decide(first, 'APPROVED').expect(403);
      await db.adminAccess.update({
        where: { userId: accountId },
        data: { revokedAt: null },
      });
      await decide(first, 'APPROVED').expect(204);
      await api()
        .get(publicPath)
        .expect(200)
        .expect(({ body }) => {
          expect(body).toMatchObject({
            id: product.id,
            title: original.title,
            media: [],
            supplier: { verified: false },
          });
        });
      await api().get(`/v1/media/${image.body.id}`).expect(404);
      await mediaDecision(mediaDetail.body.version).expect(204);
      await api().get(`/v1/media/${image.body.id}`).expect(200);
      // An image stored before upload-time stripping (legacy bytes with GPS
      // EXIF) is cleaned when served; the stored file is left as it is.
      const stored = await db.mediaAsset.findUniqueOrThrow({
        where: { id: image.body.id },
        select: { storageKey: true, organizationId: true },
      });
      const local = app.get(LocalMediaStorage);
      const legacy = await readFile(
        join(__dirname, 'fixtures/media/gps-exif.png'),
      );
      await local.remove(stored.storageKey);
      await local.put({
        organizationId: stored.organizationId,
        assetId: image.body.id,
        category: 'PRODUCT',
        bytes: legacy,
        mimeType: 'image/png',
      });
      const served = await api()
        .get(`/v1/media/${image.body.id}`)
        .buffer(true)
        .parse((res, done) => {
          const chunks: Buffer[] = [];
          res.on('data', (chunk: Buffer) => chunks.push(chunk));
          res.on('end', () => done(null, Buffer.concat(chunks)));
        })
        .expect(200);
      const body = served.body as Buffer;
      expect(body.subarray(0, 8)).toEqual(legacy.subarray(0, 8));
      expect(body.includes('eXIf')).toBe(false);
      expect(body.length).toBeLessThan(legacy.length);

      const revised = {
        ...original,
        title: 'Corrected Assam Listing',
        specifications: { Packaging: 'Carton' },
      };
      expect((await write('patch', ownerPath, revised)).body).toMatchObject({
        status: 'APPROVED',
        reviewStatus: 'DRAFT',
        title: revised.title,
      });
      expect((await write('post', `${ownerPath}/submit`)).status).toBe(201);
      const second = await queued(revised.title);
      await api()
        .get(`${reviewPath}/${second.id}`)
        .set(headers)
        .expect(200)
        .expect(({ body }) => {
          expect(body).toMatchObject({
            current: { title: original.title },
            proposed: { title: revised.title },
          });
        });
      await decide(second, 'CHANGES_REQUESTED', ' ').expect(422);
      await decide(
        second,
        'CHANGES_REQUESTED',
        'Describe the packaging.',
      ).expect(204);
      expect((await client.get(products).expect(200)).body[0]).toMatchObject({
        status: 'APPROVED',
        reviewStatus: 'CHANGES_REQUESTED',
        reviewReason: 'Describe the packaging.',
      });
      expect((await write('patch', ownerPath, revised)).status).toBe(200);
      expect((await write('post', `${ownerPath}/submit`)).status).toBe(201);
      await decide(
        await queued(revised.title),
        'REJECTED',
        'Use the correct carton.',
      ).expect(204);
      await api()
        .get(publicPath)
        .expect(200)
        .expect(({ body }) => {
          expect(body).toMatchObject({
            title: original.title,
            specifications: original.specifications,
          });
        });
      expect((await write('patch', ownerPath, revised)).status).toBe(200);
      expect((await write('post', `${ownerPath}/submit`)).status).toBe(201);
      const fourth = await queued(revised.title);
      await decide(
        { ...fourth, version: fourth.version - 1 },
        'APPROVED',
      ).expect(409);
      const approvals = await Promise.all([
        decide(fourth, 'APPROVED'),
        decide(fourth, 'APPROVED'),
      ]);
      expect(approvals.map((item) => item.status).sort()).toEqual([204, 409]);
      await api()
        .get(publicPath)
        .expect(200)
        .expect(({ body }) => {
          expect(body).toMatchObject({
            id: product.id,
            title: revised.title,
            specifications: revised.specifications,
          });
        });
      expect((await write('delete', ownerPath)).body).toMatchObject({
        status: 'APPROVED',
        reviewAction: 'ARCHIVE',
        reviewStatus: 'IN_REVIEW',
      });
      await api().get(publicPath).expect(200);
      await decide(
        await queued(revised.title),
        'REJECTED',
        'Keep the current listing.',
      ).expect(204);
      await api().get(publicPath).expect(200);
      expect((await write('delete', ownerPath)).status).toBe(200);
      const archive = await queued(revised.title);
      await decide(archive, 'APPROVED').expect(204);
      await api().get(publicPath).expect(404);
      await api().get(`/v1/media/${image.body.id}`).expect(404);
      expect((await client.get(products).expect(200)).body[0]).toMatchObject({
        status: 'ARCHIVED',
      });
      const audit = await api()
        .get(`${reviewPath}/${archive.id}`)
        .set(headers)
        .expect(200);
      expect(
        audit.body.history.map((item: { status: string }) => item.status),
      ).toEqual([
        'APPROVED',
        'REJECTED',
        'APPROVED',
        'REJECTED',
        'CHANGES_REQUESTED',
        'APPROVED',
      ]);
      expect(audit.body.history[0]).toMatchObject({
        action: 'ARCHIVE',
        reviewerId: accountId,
      });
      const filtered = await api()
        .get(reviewPath)
        .query({ company: company.publicName, status: 'APPROVED', page: 2 })
        .set(headers)
        .expect(200);
      expect(filtered.body).toEqual({ items: [], total: 3, page: 2 });
    } finally {
      await db.adminAccess.update({
        where: { userId: accountId },
        data: { revokedAt: null },
      });
      await db.organization.update({
        where: { id: company.id },
        data: { status: 'DRAFT', publishedAt: null },
      });
      await db.region.update({
        where: { id: region.id },
        data: { isActive: false },
      });
      await db.teaType.update({
        where: { id: type.id },
        data: { isActive: false },
      });
      Reflect.set(marketplaceAuth, 'delivery', oldDelivery);
      if (oldMediaDir === undefined) delete process.env.PRIVATE_MEDIA_DIR;
      else process.env.PRIVATE_MEDIA_DIR = oldMediaDir;
      await rm(folder, { recursive: true, force: true });
    }
  }, 40_000);

  it('moderates private media, preserves live placement, and gates brochure publication on a scan', async () => {
    const headers: Record<string, string> = {
      ...bridgeHeaders,
      authorization: reviewAuthorization,
    };
    const owner = await db.appUser.create({
      data: {
        issuer: 'urn:fixture:media-review',
        providerSubject: randomUUID(),
        fullName: 'Media fixture owner',
        emailNormalized: 'media-review@fixture.example',
        phoneE164: '+919876000071',
        emailVerifiedAt: new Date(),
        phoneVerifiedAt: new Date(),
      },
    });
    const principal: Principal = {
      account: { ...owner, professionalProfile: null },
      issuer: owner.issuer,
      accessToken: 'fixture',
      user: {
        id: owner.providerSubject,
        email: owner.emailNormalized,
        phone: owner.phoneE164,
        email_confirmed_at: new Date().toISOString(),
        phone_confirmed_at: new Date().toISOString(),
      },
    };
    const region = await db.region.create({
      data: {
        slug: 'media-review-test',
        name: 'Media review region',
        countryCode: 'IN',
      },
    });
    const type = await db.teaType.create({
      data: { name: 'Media review tea type', slug: 'media-review-test' },
    });
    const org = await db.organization.create({
      data: {
        slug: 'media-review-test',
        publicName: 'Media Review Fixture',
        description: 'Disposable media moderation fixture.',
        city: 'Guwahati',
        regionId: region.id,
        status: 'APPROVED',
        publishedAt: new Date(),
        memberships: { create: { userId: owner.id, role: 'OWNER' } },
      },
    });
    const product = await db.teaProduct.create({
      data: {
        slug: 'sample-review-tea',
        title: 'Media review tea',
        description: 'Disposable product moderation boundary.',
        organizationId: org.id,
        teaTypeId: type.id,
        originId: region.id,
      },
    });
    const folder = await mkdtemp(join(tmpdir(), 'atm-media-review-'));
    const oldMediaDir = process.env.PRIVATE_MEDIA_DIR;
    process.env.PRIVATE_MEDIA_DIR = folder;
    const media = app.get(StudioMediaService);
    const scanner = app.get(PrivateEvidenceStore);
    const scan = jest.spyOn(scanner, 'scan').mockResolvedValue('PENDING');
    const scanReady = jest
      .spyOn(scanner, 'reviewAvailable')
      .mockResolvedValue(false);
    let counter = 0;
    const upload = (
      category: string,
      overrides: { productId?: string; replaceAssetId?: string } = {},
      data?: string,
    ) => {
      const bytes =
        data === undefined
          ? syntheticPng(128, 128, ++counter)
          : Buffer.from(data);
      return media.upload(
        principal,
        org.id,
        {
          category,
          altText: 'Synthetic media art',
          license: 'Fixture license',
          ...overrides,
        },
        {
          buffer: bytes,
          size: bytes.length,
          mimetype: data === undefined ? 'image/png' : 'application/pdf',
          originalname: data === undefined ? 'fixture.png' : 'fixture.pdf',
        },
      );
    };
    const pending = (assetId: string) =>
      db.mediaReview.findFirstOrThrow({
        where: { assetId, status: 'IN_REVIEW' },
      });
    const submit = async (assetId: string) => {
      await media.submit(principal, org.id, assetId);
      return pending(assetId);
    };
    const decide = (
      row: Awaited<ReturnType<typeof pending>>,
      decision: string,
      reason?: string,
      version?: string,
    ) =>
      api()
        .post(`/v1/admin/media-reviews/${row.id}/decision`)
        .set(headers)
        .send({
          confirmed: true,
          decision,
          reason,
          version: version ?? row.assetUpdatedAt.toISOString(),
        });
    const publicFile = (assetId: string) => api().get(`/v1/media/${assetId}`);
    const gallery = async () =>
      (await api().get(`/v1/companies/${org.slug}`).expect(200)).body.media.map(
        (item: { id: string }) => item.id,
      );
    const productLink = (assetId: string) =>
      db.teaProductMedia.findUniqueOrThrow({
        where: {
          productId_mediaAssetId: {
            productId: product.id,
            mediaAssetId: assetId,
          },
        },
      });
    try {
      const first = await upload('GALLERY');
      const sibling = await upload('GALLERY');
      const firstReview = await submit(first.id);
      await api().get('/v1/admin/media-reviews').set(bridgeHeaders).expect(401);
      const queue = await api()
        .get(
          '/v1/admin/media-reviews?category=GALLERY&search=Media%20Review%20Fixture',
        )
        .set(headers)
        .expect(200);
      expect(queue.body).toMatchObject({
        total: 1,
        items: [{ id: firstReview.id, company: org.publicName }],
      });
      await publicFile(first.id).expect(404);
      await api()
        .get(`/v1/admin/media-reviews/${firstReview.id}/content/proposed`)
        .set(bridgeHeaders)
        .expect(401);
      const preview = await api()
        .get(`/v1/admin/media-reviews/${firstReview.id}/content/proposed`)
        .set(headers)
        .expect(200);
      expect(preview.headers['content-type']).toBe('image/png');
      expect(preview.headers['cache-control']).toContain('no-store');
      await decide(firstReview, 'APPROVED').expect(204);
      await publicFile(sibling.id).expect(404);
      await decide(await submit(sibling.id), 'APPROVED').expect(204);
      expect(await gallery()).toEqual([first.id, sibling.id]);

      const correction = await upload('GALLERY', { replaceAssetId: first.id });
      const correctionReview = await submit(correction.id);
      const detail = await api()
        .get(`/v1/admin/media-reviews/${correctionReview.id}`)
        .set(headers)
        .expect(200);
      expect(detail.body).toMatchObject({
        current: { fileName: 'fixture.png' },
        proposed: { fileName: 'fixture.png' },
      });
      expect(JSON.stringify(detail.body)).not.toMatch(
        /storageKey|providerAssetId|sha256|\.enc/,
      );
      await decide(correctionReview, 'CHANGES_REQUESTED', ' ').expect(422);
      await decide(
        correctionReview,
        'CHANGES_REQUESTED',
        'Use a clearer image.',
      ).expect(204);
      expect(await media.list(principal, org.id)).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            id: correction.id,
            status: 'CHANGES_REQUESTED',
            reviewReason: 'Use a clearer image.',
          }),
        ]),
      );
      const rejected = await upload('GALLERY', { replaceAssetId: first.id });
      await decide(
        await submit(rejected.id),
        'REJECTED',
        'Use a correctly framed image.',
      ).expect(204);
      expect(await gallery()).toEqual([first.id, sibling.id]);
      const replacement = await upload('GALLERY', { replaceAssetId: first.id });
      const replacementReview = await submit(replacement.id);
      await decide(
        replacementReview,
        'APPROVED',
        undefined,
        new Date(0).toISOString(),
      ).expect(409);
      const decisions = await Promise.all([
        decide(replacementReview, 'APPROVED'),
        decide(replacementReview, 'APPROVED'),
      ]);
      expect(decisions.map((item) => item.status).sort()).toEqual([204, 409]);
      expect(await gallery()).toEqual([replacement.id, sibling.id]);
      await publicFile(first.id).expect(404);
      await stat(join(folder, org.id, `${first.id}.enc`));

      const main = await upload('PRODUCT', { productId: product.id });
      const mainReview = await submit(main.id);
      await decide(mainReview, 'APPROVED').expect(409);
      await publicFile(main.id).expect(404);
      await db.teaProduct.update({
        where: { id: product.id },
        data: { status: 'APPROVED', publishedAt: new Date() },
      });
      await decide(mainReview, 'APPROVED').expect(204);
      const alternate = await upload('PRODUCT', { productId: product.id });
      await decide(await submit(alternate.id), 'APPROVED').expect(204);
      const newMain = await upload('PRODUCT', {
        productId: product.id,
        replaceAssetId: main.id,
      });
      await decide(await submit(newMain.id), 'APPROVED').expect(204);
      expect((await productLink(newMain.id)).isPrimary).toBe(true);
      expect((await productLink(alternate.id)).isPrimary).toBe(false);
      expect(await media.remove(principal, org.id, newMain.id)).toMatchObject({
        removalRequested: true,
        status: 'APPROVED',
      });
      await publicFile(newMain.id).expect(200);
      await decide(
        await pending(newMain.id),
        'REJECTED',
        'Retain this product view.',
      ).expect(204);
      expect((await productLink(newMain.id)).isPrimary).toBe(true);
      await media.remove(principal, org.id, newMain.id);
      const removal = await pending(newMain.id);
      await decide(removal, 'APPROVED').expect(204);
      await publicFile(newMain.id).expect(404);
      expect((await productLink(alternate.id)).isPrimary).toBe(true);
      expect(
        await db.mediaReview.findUniqueOrThrow({ where: { id: removal.id } }),
      ).toMatchObject({
        reviewerId: accountId,
        status: 'APPROVED',
        action: 'REMOVE',
        reviewedAt: expect.any(Date),
      });
      await stat(join(folder, org.id, `${newMain.id}.enc`));

      await expect(
        upload('BROCHURE', {}, '%PDF-1.4\n/Op#65nAction\n%%EOF'),
      ).rejects.toMatchObject({ code: 'UNSAFE_BROCHURE' });
      const pdf = await upload(
        'BROCHURE',
        {},
        '%PDF-1.4\nSynthetic static brochure.\n%%EOF',
      );
      const pdfReview = await submit(pdf.id);
      await decide(pdfReview, 'APPROVED').expect(503);
      await api()
        .get(`/v1/admin/media-reviews/${pdfReview.id}/content/proposed`)
        .set(headers)
        .expect(503);
      scanReady.mockResolvedValue(true);
      scan.mockResolvedValue('REJECTED');
      await decide(pdfReview, 'APPROVED').expect(422);
      await publicFile(pdf.id).expect(404);
      scan.mockResolvedValue('ACCEPTED');
      await decide(pdfReview, 'APPROVED').expect(204);
      expect(
        (await publicFile(pdf.id).expect(200)).headers['content-disposition'],
      ).toContain('attachment');
      expect(
        await db.mediaReview.findUniqueOrThrow({ where: { id: pdfReview.id } }),
      ).toMatchObject({ scanAccepted: true });

      const beforeStaging = { ...process.env };
      const cloud = app.get(CloudinaryMediaStorage);
      const files = new Map<string, Buffer>();
      const put = jest.spyOn(cloud, 'put').mockImplementation(async (input) => {
        const key = cloudinaryMediaKey(input);
        files.set(key, Buffer.from(input.bytes));
        return {
          key,
          providerAssetId: randomUUID(),
          resourceType: 'raw',
          deliveryType: 'authenticated',
        };
      });
      const read = jest.spyOn(cloud, 'read').mockImplementation(async (key) => {
        if (!files.has(key)) throw new Error('Fixture provider denied access.');
        return files.get(key)!;
      });
      const fixturePdf = '%PDF-1.4\nSynthetic staging brochure.\n%%EOF';
      const uploadPdf = (data = fixturePdf, replaceAssetId?: string) =>
        upload('BROCHURE', { replaceAssetId }, data);
      try {
        headers.origin = 'https://admin.staging.example.invalid';
        Object.assign(headers, stagingIngress);
        Object.assign(process.env, {
          ADMIN_BASE_URL: headers.origin,
          DEPLOYMENT_ENV: 'staging',
          CLOUDINARY_CLOUD_NAME: 'fixture-cloud',
          CLOUDINARY_API_KEY: '1234567890',
          CLOUDINARY_API_SECRET: 'synthetic-test-only-secret',
          PRIVATE_EVIDENCE_CLAMSCAN_PATH: join(folder, 'clamscan'),
          PRIVATE_EVIDENCE_CLAMAV_DATABASE_DIR: folder,
        });
        delete process.env.STAGING_BROCHURES;
        await expect(uploadPdf()).rejects.toMatchObject({
          code: 'MEDIA_SCAN_UNAVAILABLE',
        });
        await publicFile(pdf.id)
          .set('x-staging-brochures', 'enabled')
          .expect(404);
        process.env.STAGING_BROCHURES = 'true';
        await expect(uploadPdf()).rejects.toMatchObject({
          code: 'MEDIA_SCAN_UNAVAILABLE',
        });
        process.env.STAGING_BROCHURES = 'enabled';
        process.env.DEPLOYMENT_ENV = 'production';
        await expect(uploadPdf()).rejects.toMatchObject({
          code: 'MEDIA_SCAN_UNAVAILABLE',
        });
        await publicFile(pdf.id).expect(404);
        process.env.DEPLOYMENT_ENV = 'staging';
        delete process.env.PRIVATE_EVIDENCE_CLAMAV_DATABASE_DIR;
        await expect(uploadPdf()).rejects.toMatchObject({
          code: 'MEDIA_SCAN_UNAVAILABLE',
        });
        process.env.PRIVATE_EVIDENCE_CLAMAV_DATABASE_DIR = folder;
        // A local brochure lacks the staging intake receipt even if accepted locally.
        await publicFile(pdf.id).expect(404);
        await expect(uploadPdf('Not a PDF')).rejects.toMatchObject({
          code: 'INVALID_MEDIA_FILE',
        });
        // Simulate detected malware and missing/stale definitions at the scanner boundary.
        const eicarPdf = fixturePdf.replace(
          'Synthetic staging brochure.',
          String.raw`X5O!P%@AP[4\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*`,
        );
        scan.mockResolvedValueOnce('REJECTED');
        await expect(uploadPdf(eicarPdf)).rejects.toMatchObject({
          code: 'UNSAFE_BROCHURE',
        });
        expect(scan).toHaveBeenLastCalledWith(Buffer.from(eicarPdf));
        scan.mockResolvedValueOnce('PENDING');
        await expect(uploadPdf()).rejects.toMatchObject({
          code: 'MEDIA_SCAN_UNAVAILABLE',
        });
        expect(put).not.toHaveBeenCalled();

        const approved = await uploadPdf();
        const { storageKey, sha256 } = await db.mediaAsset.findUniqueOrThrow({
          where: { id: approved.id },
        });
        expect(storageKey).toContain(`/${org.id}/${approved.id}-${sha256}.pdf`);
        const review = await submit(approved.id);
        await publicFile(approved.id).expect(404);
        await api()
          .post(`/v1/admin/media-reviews/${review.id}/decision`)
          .set({
            ...stagingIngress,
            origin: headers.origin!,
            'x-admin-api-key': bridge,
          })
          .send({
            confirmed: true,
            decision: 'APPROVED',
            version: review.assetUpdatedAt.toISOString(),
          })
          .expect(401);
        await db.adminAccess.update({
          where: { userId: accountId },
          data: { revokedAt: new Date() },
        });
        try {
          await decide(review, 'APPROVED').expect(403);
        } finally {
          await db.adminAccess.update({
            where: { userId: accountId },
            data: { revokedAt: null },
          });
        }
        await db.organizationMembership.create({
          data: { organizationId: org.id, userId: accountId, role: 'EDITOR' },
        });
        try {
          await decide(review, 'APPROVED').expect(403);
        } finally {
          await db.organizationMembership.delete({
            where: {
              organizationId_userId: {
                organizationId: org.id,
                userId: accountId,
              },
            },
          });
        }
        await db.mediaAsset.update({
          where: { id: approved.id },
          data: {
            storageKey: 'legacy-unscanned.pdf',
            updatedAt: review.assetUpdatedAt,
          },
        });
        await decide(review, 'APPROVED').expect(503);
        await db.mediaAsset.update({
          where: { id: approved.id },
          data: { storageKey, updatedAt: review.assetUpdatedAt },
        });
        scan.mockResolvedValueOnce('PENDING');
        await decide(review, 'APPROVED').expect(503);
        await decide(review, 'APPROVED').expect(204);
        const download = await publicFile(approved.id)
          .buffer(true)
          .parse((response, done) => {
            const chunks: Buffer[] = [];
            response.on('data', (chunk: Buffer) => chunks.push(chunk));
            response.on('end', () => done(null, Buffer.concat(chunks)));
          })
          .expect(200)
          .expect('Cache-Control', 'private, no-store')
          .expect('Content-Disposition', 'attachment; filename="brochure.pdf"');
        expect(download.headers.location).toBeUndefined();
        expect(download.body.toString()).toBe(fixturePdf);
        expect(await gallery()).toContain(approved.id);
        await expect(
          media.content(
            {
              ...principal,
              account: { ...owner, id: accountId, professionalProfile: null },
            },
            org.id,
            approved.id,
          ),
        ).rejects.toMatchObject({ code: 'NOT_FOUND' });
        scan.mockResolvedValueOnce('PENDING');
        await publicFile(approved.id).expect(503);
        const source = files.get(storageKey)!;
        files.delete(storageKey);
        await publicFile(approved.id).expect(503);
        files.set(
          storageKey,
          Buffer.from(fixturePdf.replace('staging', ' altered')),
        );
        await publicFile(approved.id).expect(503);
        files.set(storageKey, source);

        const replacement = await uploadPdf(
          fixturePdf.replace('staging', 'replacement'),
          approved.id,
        );
        const replacementReview = await submit(replacement.id);
        await publicFile(replacement.id).expect(404);
        await publicFile(approved.id).expect(200);
        await decide(
          replacementReview,
          'REJECTED',
          'Fixture brochure correction.',
        ).expect(204);
        const revised = await uploadPdf(
          fixturePdf.replace('staging', 'approved replacement'),
          approved.id,
        );
        const revisedReview = await submit(revised.id);
        delete process.env.STAGING_BROCHURES;
        await publicFile(approved.id).expect(404);
        expect(await gallery()).not.toContain(approved.id);
        process.env.STAGING_BROCHURES = 'enabled';
        await publicFile(replacement.id).expect(404);
        await publicFile(revised.id).expect(404);
        await publicFile(approved.id).expect(200);
        await db.organization.update({
          where: { id: org.id },
          data: { status: 'SUSPENDED' },
        });
        await publicFile(approved.id).expect(404);
        await db.organization.update({
          where: { id: org.id },
          data: { status: 'APPROVED' },
        });
        await publicFile(replacement.id).expect(404);
        await publicFile(revised.id).expect(404);
        await decide(revisedReview, 'APPROVED').expect(204);
        await publicFile(approved.id).expect(404);
        await publicFile(revised.id).expect(200);
        await media.remove(principal, org.id, revised.id);
        await decide(await pending(revised.id), 'APPROVED').expect(204);
        await publicFile(revised.id).expect(404);
      } finally {
        process.env = beforeStaging;
        headers.origin = origin;
        put.mockRestore();
        read.mockRestore();
      }
      expect(
        await db.organization.findUniqueOrThrow({ where: { id: org.id } }),
      ).toMatchObject({ verificationStatus: 'UNVERIFIED' });
      await expect(
        media.submit(
          {
            ...principal,
            account: { ...owner, id: accountId, professionalProfile: null },
          },
          org.id,
          sibling.id,
        ),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    } finally {
      scan.mockRestore();
      scanReady.mockRestore();
      await db.organization.update({
        where: { id: org.id },
        data: { status: 'ARCHIVED' },
      });
      await db.region.update({
        where: { id: region.id },
        data: { isActive: false },
      });
      await db.teaType.update({
        where: { id: type.id },
        data: { isActive: false },
      });
      if (oldMediaDir === undefined) delete process.env.PRIVATE_MEDIA_DIR;
      else process.env.PRIVATE_MEDIA_DIR = oldMediaDir;
      await rm(folder, { recursive: true, force: true });
    }
  }, 35_000);
});
