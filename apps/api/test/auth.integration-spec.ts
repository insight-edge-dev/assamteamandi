import 'reflect-metadata';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Controller, Get, Module, type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import request from 'supertest';
import { resetRouteThrottles } from './support/route-throttles';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/common/configure-app';
import { MarketplaceAuth } from '../src/auth/self-hosted/marketplace-auth';
import { createSelfHostedAuth } from '../src/auth/self-hosted/self-hosted-auth';
import {
  createMarketplaceIdentity,
  installMarketplaceDelivery,
  type CapturedDelivery,
} from './support/marketplace-identity';
import { DatabaseService } from '../src/database/database.module';
import { AuthSessions } from '../src/auth/auth-sessions';
import { TokenVault } from '../src/auth/token-vault';
import { seedDemo } from '../prisma/demo';
import { PrivateEvidenceStore } from '../src/studio/private-evidence.store';
import { LocalMediaStorage } from '../src/studio/media.storage';
@Controller('private-probe')
class PrivateProbeController {
  @Get() get() {
    return { allowed: true };
  }
}
@Module({ imports: [AppModule], controllers: [PrivateProbeController] })
class AuthTestModule {}

describe('identity/session HTTP security (isolated provider fixtures)', () => {
  let app: INestApplication;
  let db: DatabaseService;
  let delivery: CapturedDelivery;
  // Real Better Auth identities (S81): no provider mocks remain.
  const issuer = 'urn:assam-tea-mandi:marketplace';
  // Every marketplace identity shares this issuer, including those created
  // by other suites in the same disposable database. Suites run in band, so
  // cleanup is limited to users created after this suite started.
  const suiteStartedAt = new Date(0);
  const ours = { issuer, createdAt: { gte: suiteStartedAt } };
  const fixturePassword = 'synthetic-test-password';
  let subjectA = '';
  let subjectB = '';
  const bearer = new Map<string, string>();
  const tokens = (subject: string) => ({ accessToken: bearer.get(subject)! });
  const saved = { ...process.env };
  let companySlug: string;
  let companyId: string;
  let productId: string;
  beforeAll(async () => {
    if (
      !new URL(process.env.TEST_DATABASE_URL!).pathname.startsWith(
        '/assam_tea_mandi_test_',
      )
    )
      throw new Error('Isolated database required');
    process.env.AUTH_SESSION_SECRET = randomBytes(32).toString('hex');
    process.env.AUTH_TOKEN_ENCRYPTION_KEY = randomBytes(32).toString('base64');
    process.env.WEB_BASE_URL = 'http://localhost:3000';
    app = await NestFactory.create(AuthTestModule, { logger: false });
    configureApp(app, 'http://localhost:3000');
    await app.init();
    delivery = installMarketplaceDelivery(app).delivery;
    // Take the cutoff from the database clock, which stamps createdAt.
    const [clock] = await app.get(DatabaseService).client.$queryRaw<
      { now: Date }[]
    >`SELECT now() AS now`;
    suiteStartedAt.setTime(clock!.now.getTime());
    for (const [index, email] of [
      'user-a@example.invalid',
      'user-b@example.invalid',
    ].entries()) {
      const identity = await createMarketplaceIdentity(app, delivery, {
        email,
        phone: index ? '+12025550111' : '+12025550110',
        password: fixturePassword,
      });
      if (index) subjectB = identity.identityId;
      else subjectA = identity.identityId;
      bearer.set(identity.identityId, identity.token);
    }
    db = app.get(DatabaseService);
    await seedDemo(db.client);
    const demo = await db.client.organization.findFirstOrThrow({
      where: { isDemo: true, region: { isActive: true } },
    });
    const tea = await db.client.teaProduct.findFirstOrThrow({
      where: {
        organizationId: demo.id,
        teaType: { isActive: true },
        origin: { isActive: true },
      },
    });
    companySlug = `contact-fixture-${randomUUID()}`;
    const org = await db.client.organization.create({
      data: {
        slug: companySlug,
        publicName: 'Synthetic private-contact fixture',
        description:
          'Isolated test fixture, never a published development supplier.',
        city: 'Test city',
        regionId: demo.regionId,
        status: 'APPROVED',
        publishedAt: new Date(),
      },
    });
    companyId = org.id;
    productId = (
      await db.client.teaProduct.create({
        data: {
          organizationId: org.id,
          slug: 'fixture-tea',
          title: 'Synthetic contact tea',
          description: 'Isolated test only.',
          teaTypeId: tea.teaTypeId,
          originId: tea.originId,
          status: 'APPROVED',
          publishedAt: new Date(),
        },
      })
    ).id;
    const channelId = randomUUID();
    await db.client.contactChannel.create({
      data: {
        id: channelId,
        organizationId: org.id,
        kind: 'WHATSAPP',
        isActive: true,
        status: 'APPROVED',
        encryptedDestination: new TokenVault(
          Buffer.from(process.env.AUTH_TOKEN_ENCRYPTION_KEY!, 'base64'),
        ).seal('+12025550112', `contact:${channelId}`),
      },
    });
  });
  // Route throttles are per-minute windows; without a reset, whether a test
  // sees 429 would depend on how many requests earlier tests made. The
  // per-account sign-in quota is stored in the database and is unaffected.
  beforeEach(() => resetRouteThrottles(app));
  afterAll(async () => {
    const owned = await db.client.organizationMembership.findMany({
      where: { user: ours },
      select: { organizationId: true },
    });
    const ownedIds = owned.map((item) => item.organizationId);
    const storedEvidence = await db.client.businessEvidenceAsset.findMany({
      where: { organizationId: { in: ownedIds } },
      select: { storageKey: true },
    });
    for (const item of storedEvidence)
      await app.get(PrivateEvidenceStore).remove(item.storageKey);
    const storedMedia = await db.client.mediaAsset.findMany({
      where: { organizationId: { in: ownedIds }, provider: 'LOCAL' },
      select: { storageKey: true, mimeType: true },
    });
    for (const item of storedMedia)
      await app.get(LocalMediaStorage).remove(item.storageKey);
    await db.client.teaProductMedia.deleteMany({
      where: { organizationId: { in: ownedIds } },
    });
    await db.client.organizationMedia.deleteMany({
      where: { organizationId: { in: ownedIds } },
    });
    await db.client.mediaAsset.updateMany({
      where: { organizationId: { in: ownedIds } },
      data: { replacesAssetId: null },
    });
    await db.client.mediaReview.deleteMany({
      where: { organizationId: { in: ownedIds } },
    });
    await db.client.mediaAsset.deleteMany({
      where: { organizationId: { in: ownedIds } },
    });
    await db.client.revisionEvidence.deleteMany({
      where: { organizationId: { in: ownedIds } },
    });
    await db.client.organizationRevision.deleteMany({
      where: { organizationId: { in: ownedIds } },
    });
    await db.client.businessEvidenceAsset.deleteMany({
      where: { organizationId: { in: ownedIds } },
    });
    await db.client.contactChannelProposal.deleteMany({
      where: { organizationId: { in: ownedIds } },
    });
    await db.client.teaProductSlug.deleteMany({
      where: { organizationId: { in: ownedIds } },
    });
    await db.client.teaProduct.deleteMany({
      where: { organizationId: { in: ownedIds } },
    });
    await db.client.contactIntent.deleteMany({
      where: { organizationId: { in: ownedIds } },
    });
    await db.client.contactChannel.deleteMany({
      where: { organizationId: { in: ownedIds } },
    });
    await db.client.organizationRole.deleteMany({
      where: { organizationId: { in: ownedIds } },
    });
    await db.client.organizationTeaType.deleteMany({
      where: { organizationId: { in: ownedIds } },
    });
    await db.client.organizationProcessingMethod.deleteMany({
      where: { organizationId: { in: ownedIds } },
    });
    await db.client.organizationMembership.deleteMany({
      where: { organizationId: { in: ownedIds } },
    });
    await db.client.organizationSlug.deleteMany({
      where: { organizationId: { in: ownedIds } },
    });
    await db.client.organization.deleteMany({
      where: { id: { in: ownedIds } },
    });
    // Contact rows are cleared wholesale: suites run in band, so anything
    // else here is a finished suite's leftover, and ContactChannel has no
    // timestamp to scope by without breaking intent foreign keys.
    await db.client.cTAEvent.deleteMany();
    await db.client.contactIntent.deleteMany();
    await db.client.contactChannel.deleteMany();
    await db.client.teaProductSlug.deleteMany({
      where: { organizationId: companyId },
    });
    await db.client.organizationSlug.deleteMany({
      where: { organizationId: companyId },
    });
    await db.client.teaProduct.deleteMany({
      where: { organizationId: companyId },
    });
    await db.client.organization.deleteMany({ where: { id: companyId } });
    await db.client.adminAccess.deleteMany({ where: { user: ours } });
    // Only identities this suite created (other suites use the same domain).
    const identities = await db.client.selfHostedUser.findMany({
      where: {
        email: { endsWith: '@example.invalid' },
        createdAt: { gte: suiteStartedAt },
      },
      select: { id: true, appUserId: true },
    });
    const identityIds = identities.map((item) => item.id);
    await db.client.authCredential.deleteMany({
      where: { providerSubject: { in: identityIds } },
    });
    await db.client.selfHostedSession.deleteMany({
      where: { userId: { in: identityIds } },
    });
    await db.client.selfHostedAccount.deleteMany({
      where: { userId: { in: identityIds } },
    });
    await db.client.selfHostedPhoneChallenge.deleteMany({
      where: { userId: { in: identityIds } },
    });
    await db.client.selfHostedUser.deleteMany({
      where: { id: { in: identityIds } },
    });
    await db.client.appUser.deleteMany({ where: ours });
    await app.close();
    jest.restoreAllMocks();
    for (const key of Object.keys(process.env))
      if (!(key in saved)) delete process.env[key];
    Object.assign(process.env, saved);
  });
  const csrf = async (agent: ReturnType<typeof request.agent>) =>
    (await agent.get('/v1/auth/csrf')).body.csrfToken as string;
  const login = async (
    agent: ReturnType<typeof request.agent>,
    email = 'user-a@example.invalid',
  ) => {
    // Fetch the cookie before constructing the request: Supertest snapshots the jar.
    const csrfToken = await csrf(agent);
    const response = await agent
      .post('/v1/auth/login')
      .set('Origin', 'http://localhost:3000')
      .set('x-csrf-token', csrfToken)
      .send({ email, password: fixturePassword });
    if (response.status !== 200)
      throw new Error(
        `Fixture login failed: ${response.status} ${JSON.stringify(response.body)}`,
      );
    return response;
  };
  it('creates a private business draft with explicit owner and denies another account', async () => {
    const region = await db.client.region.findFirstOrThrow({
      where: { isActive: true, countryCode: 'IN' },
    });
    const draft = {
      publicName: 'Synthetic S1 Business',
      legalName: 'Synthetic S1 Legal Name',
      city: 'Guwahati',
      regionId: region.id,
      countryCode: 'IN',
    };
    const anon = request.agent(app.getHttpServer());
    expect(
      (await anon.post('/v1/studio/organizations').send(draft)).status,
    ).toBe(401);
    const owner = request.agent(app.getHttpServer());
    await login(owner);
    const token = await csrf(owner);
    expect(
      (
        await owner
          .post('/v1/studio/organizations')
          .set('Origin', 'https://other.invalid')
          .set('x-csrf-token', token)
          .send(draft)
      ).status,
    ).toBe(403);
    const created = await owner
      .post('/v1/studio/organizations')
      .set('Origin', 'http://localhost:3000')
      .set('x-csrf-token', token)
      .send(draft);
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({
      publicName: draft.publicName,
      legalName: draft.legalName,
      status: 'DRAFT',
      role: 'OWNER',
    });
    const id = created.body.id as string;
    const organization = await db.client.organization.findUniqueOrThrow({
      where: { id },
      include: { memberships: true },
    });
    expect(organization.publishedAt).toBeNull();
    expect(organization.verificationStatus).toBe('UNVERIFIED');
    expect(organization.memberships).toHaveLength(1);
    expect((await owner.get(`/v1/studio/organizations/${id}`)).status).toBe(
      200,
    );
    const other = request.agent(app.getHttpServer());
    await login(other, 'user-b@example.invalid');
    expect((await other.get(`/v1/studio/organizations/${id}`)).status).toBe(
      404,
    );
    expect((await other.get('/v1/studio/organizations')).body).toEqual([]);
    const patch = {
      publicName: 'Synthetic S2 Business',
      legalName: draft.legalName,
      city: draft.city,
      description: 'A clearly fictional company draft for isolated tests.',
      capabilities: ['Orthodox processing', 'Bulk packing'],
    };
    const otherToken = await csrf(other);
    expect(
      (
        await other
          .patch(`/v1/studio/organizations/${id}`)
          .set('Origin', 'http://localhost:3000')
          .set('x-csrf-token', otherToken)
          .send(patch)
      ).status,
    ).toBe(404);
    expect(
      (
        await owner
          .patch(`/v1/studio/organizations/${id}`)
          .set('Origin', 'http://localhost:3000')
          .set('x-csrf-token', token)
          .send({ ...patch, capabilities: [' '] })
      ).status,
    ).toBe(422);
    const edited = await owner
      .patch(`/v1/studio/organizations/${id}`)
      .set('Origin', 'http://localhost:3000')
      .set('x-csrf-token', token)
      .send(patch);
    expect(edited.status).toBe(200);
    expect(edited.body).toMatchObject({
      publicName: patch.publicName,
      description: patch.description,
      capabilities: patch.capabilities,
      status: 'DRAFT',
    });
    const existingTea = await db.client.teaProduct.findFirstOrThrow({
      where: { id: productId },
    });
    const role = await db.client.businessRole.findFirstOrThrow({
      where: { isActive: true },
    });
    const method = await db.client.processingMethod.findFirstOrThrow({
      where: { isActive: true },
    });
    const classPath = `/v1/studio/organizations/${id}/classifications`;
    const classification = {
      roleIds: [role.id],
      teaTypeIds: [existingTea.teaTypeId],
      processingMethodIds: [method.id],
    };
    expect((await other.get(classPath)).status).toBe(404);
    expect(
      (
        await owner
          .put(classPath)
          .set('Origin', 'http://localhost:3000')
          .set('x-csrf-token', token)
          .send({ ...classification, roleIds: [randomUUID()] })
      ).status,
    ).toBe(422);
    const savedClassifications = await owner
      .put(classPath)
      .set('Origin', 'http://localhost:3000')
      .set('x-csrf-token', token)
      .send(classification);
    expect(savedClassifications.status).toBe(200);
    expect(savedClassifications.body).toEqual(classification);
    expect((await owner.get(classPath)).body).toEqual(classification);
    expect(
      (
        await other
          .put(classPath)
          .set('Origin', 'http://localhost:3000')
          .set('x-csrf-token', otherToken)
          .send(classification)
      ).status,
    ).toBe(404);
    const productInput = {
      title: 'Synthetic Assam Black Tea',
      description: 'Fictional isolated tea product draft.',
      teaTypeId: existingTea.teaTypeId,
      originId: existingTea.originId,
    };
    expect(
      (await other.get(`/v1/studio/organizations/${id}/products`)).status,
    ).toBe(404);
    expect(
      (
        await owner
          .post(`/v1/studio/organizations/${id}/products`)
          .set('Origin', 'http://localhost:3000')
          .set('x-csrf-token', token)
          .send({ ...productInput, teaTypeId: randomUUID() })
      ).status,
    ).toBe(422);
    const teaCreated = await owner
      .post(`/v1/studio/organizations/${id}/products`)
      .set('Origin', 'http://localhost:3000')
      .set('x-csrf-token', token)
      .send(productInput);
    expect(teaCreated.status).toBe(201);
    expect(teaCreated.body).toMatchObject({
      organizationId: id,
      title: productInput.title,
      status: 'DRAFT',
    });
    const teaId = teaCreated.body.id as string;
    expect(
      (
        await other
          .patch(`/v1/studio/organizations/${id}/products/${teaId}`)
          .set('Origin', 'http://localhost:3000')
          .set('x-csrf-token', otherToken)
          .send(productInput)
      ).status,
    ).toBe(404);
    expect(
      (await owner.get(`/v1/studio/organizations/${id}/products`)).body,
    ).toEqual([expect.objectContaining({ id: teaId })]);
    const changedTea = await owner
      .patch(`/v1/studio/organizations/${id}/products/${teaId}`)
      .set('Origin', 'http://localhost:3000')
      .set('x-csrf-token', token)
      .send({ ...productInput, title: 'Synthetic Orthodox Tea' });
    expect(changedTea.status).toBe(200);
    expect(changedTea.body.title).toBe('Synthetic Orthodox Tea');
    const archivedTea = await owner
      .delete(`/v1/studio/organizations/${id}/products/${teaId}`)
      .set('Origin', 'http://localhost:3000')
      .set('x-csrf-token', token);
    expect(archivedTea.status).toBe(200);
    expect(archivedTea.body.status).toBe('ARCHIVED');
    expect(
      (
        await owner
          .patch(`/v1/studio/organizations/${id}/products/${teaId}`)
          .set('Origin', 'http://localhost:3000')
          .set('x-csrf-token', token)
          .send(productInput)
      ).status,
    ).toBe(404);
    expect(
      (await other.get(`/v1/studio/organizations/${id}/contacts`)).status,
    ).toBe(404);
    const phonePath = `/v1/studio/organizations/${id}/contacts/PHONE`;
    expect(
      (
        await owner
          .put(phonePath)
          .set('Origin', 'http://localhost:3000')
          .set('x-csrf-token', token)
          .send({ destination: '12345' })
      ).status,
    ).toBe(422);
    const savedPhone = await owner
      .put(phonePath)
      .set('Origin', 'http://localhost:3000')
      .set('x-csrf-token', token)
      .send({ destination: '+12025550123' });
    expect(savedPhone.status).toBe(200);
    expect(savedPhone.body).toMatchObject({
      kind: 'PHONE',
      status: 'DRAFT',
      isActive: false,
      configured: true,
    });
    expect(JSON.stringify(savedPhone.body)).not.toContain('12025550123');
    const privateChannel = await db.client.contactChannel.findFirstOrThrow({
      where: { organizationId: id, kind: 'PHONE' },
    });
    expect(privateChannel.encryptedDestination).not.toContain('12025550123');
    expect(
      (await owner.get(`/v1/studio/organizations/${id}/contacts`)).body,
    ).toEqual([expect.objectContaining({ kind: 'PHONE', isActive: false })]);
    expect(
      (
        await other
          .put(phonePath)
          .set('Origin', 'http://localhost:3000')
          .set('x-csrf-token', otherToken)
          .send({ destination: '+12025550124' })
      ).status,
    ).toBe(404);
    const revisionPath = `/v1/studio/organizations/${id}/revision`;
    expect((await other.get(revisionPath)).status).toBe(404);
    expect(
      (
        await other
          .put(revisionPath)
          .set('Origin', 'http://localhost:3000')
          .set('x-csrf-token', otherToken)
          .send({
            ...patch,
            regionId: region.id,
            countryCode: 'IN',
            ...classification,
          })
      ).status,
    ).toBe(404);
    const editorAccount = await db.client.appUser.findUniqueOrThrow({
      where: { issuer_providerSubject: { issuer, providerSubject: subjectB } },
    });
    await db.client.organizationMembership.create({
      data: { organizationId: id, userId: editorAccount.id, role: 'EDITOR' },
    });
    expect(
      (await other.get(`/v1/studio/organizations/${id}/contacts`)).status,
    ).toBe(200);
    expect(
      (
        await other
          .put(phonePath)
          .set('Origin', 'http://localhost:3000')
          .set('x-csrf-token', otherToken)
          .send({ destination: '+12025550124' })
      ).status,
    ).toBe(403);
    await db.client.organization.update({
      where: { id },
      data: { status: 'APPROVED', publishedAt: new Date() },
    });
    await db.client.contactChannel.update({
      where: { id: privateChannel.id },
      data: { status: 'APPROVED', isActive: true },
    });
    const selectedContact = await owner
      .post('/v1/contact/intents')
      .set('Origin', 'http://localhost:3000')
      .set('x-csrf-token', token)
      .send({ companySlug: created.body.slug, channel: 'PHONE' });
    expect(selectedContact.status).toBe(200);
    const replacement = await owner
      .put(phonePath)
      .set('Origin', 'http://localhost:3000')
      .set('x-csrf-token', token)
      .send({ destination: '+12025550125' });
    expect(replacement.status).toBe(200);
    expect(replacement.body).toMatchObject({
      status: 'APPROVED',
      isActive: true,
      pendingStatus: 'DRAFT',
    });
    expect(JSON.stringify(replacement.body)).not.toContain('12025550125');
    expect(
      (
        await db.client.contactChannel.findUniqueOrThrow({
          where: { id: privateChannel.id },
        })
      ).encryptedDestination,
    ).toBe(privateChannel.encryptedDestination);
    const proposal = await db.client.contactChannelProposal.findFirstOrThrow({
      where: { organizationId: id, kind: 'PHONE' },
    });
    expect(proposal.encryptedDestination).not.toContain('12025550125');
    expect(
      (await owner.get(`/v1/contact/intents/${selectedContact.body.id}`))
        .status,
    ).toBe(200);
    const proposed = {
      ...patch,
      publicName: 'Synthetic Proposed Name',
      regionId: region.id,
      countryCode: 'IN',
      ...classification,
    };
    expect((await other.get(revisionPath)).status).toBe(200);
    expect((await other.get(revisionPath)).body).toEqual({ revision: null });
    const firstRevision = await owner
      .put(revisionPath)
      .set('Origin', 'http://localhost:3000')
      .set('x-csrf-token', token)
      .send(proposed);
    expect(firstRevision.status).toBe(200);
    expect(firstRevision.body).toMatchObject({
      organizationId: id,
      version: 1,
      status: 'DRAFT',
      publicName: proposed.publicName,
    });
    expect((await owner.get(revisionPath)).body.revision.id).toBe(
      firstRevision.body.id,
    );
    expect(
      (await db.client.organization.findUniqueOrThrow({ where: { id } }))
        .publicName,
    ).toBe(patch.publicName);
    const secondRevision = await owner
      .put(revisionPath)
      .set('Origin', 'http://localhost:3000')
      .set('x-csrf-token', token)
      .send({ ...proposed, publicName: 'Synthetic Proposed Again' });
    expect(secondRevision.status).toBe(200);
    expect(secondRevision.body.id).toBe(firstRevision.body.id);
    expect(secondRevision.body.version).toBe(1);
    await db.client.organizationRevision.update({
      where: { id: firstRevision.body.id },
      data: { status: 'IN_REVIEW', submittedAt: new Date() },
    });
    expect(
      (
        await owner
          .put(revisionPath)
          .set('Origin', 'http://localhost:3000')
          .set('x-csrf-token', token)
          .send(proposed)
      ).status,
    ).toBe(409);
    await db.client.organization.update({
      where: { id },
      data: { status: 'IN_REVIEW' },
    });
    expect(
      (
        await owner
          .patch(`/v1/studio/organizations/${id}`)
          .set('Origin', 'http://localhost:3000')
          .set('x-csrf-token', token)
          .send(patch)
      ).status,
    ).toBe(409);
    expect(
      await request(app.getHttpServer())
        .get('/v1/companies')
        .then((r) => r.body.items)
        .then((items: { id: string }[]) =>
          items.some((item) => item.id === id),
        ),
    ).toBe(false);
  });

  it('never lets a classification save undo a submission that commits first', async () => {
    const server = app.getHttpServer();
    const authorization = `Bearer ${tokens(subjectA).accessToken}`;
    const region = await db.client.region.findFirstOrThrow({
      where: { isActive: true, countryCode: 'IN' },
    });
    const account = await db.client.appUser.findFirstOrThrow({
      where: { issuer, providerSubject: subjectA },
    });
    await db.client.professionalProfile.upsert({
      where: { userId: account.id },
      create: { userId: account.id, purpose: 'SOURCING' },
      update: {},
    });
    const created = await request(server)
      .post('/v1/studio/organizations')
      .set('Authorization', authorization)
      .send({
        publicName: 'Synthetic Race Business',
        legalName: 'Synthetic Race Legal Name',
        city: 'Jorhat',
        regionId: region.id,
        countryCode: 'IN',
      });
    expect(created.body).toMatchObject({ status: 'DRAFT' });
    const id = created.body.id as string;
    const [role, method, tea] = await Promise.all([
      db.client.businessRole.findFirstOrThrow({ where: { isActive: true } }),
      db.client.processingMethod.findFirstOrThrow({
        where: { isActive: true },
      }),
      db.client.teaType.findFirstOrThrow({ where: { isActive: true } }),
    ]);
    // A concurrent submission: its status change is written but not committed.
    const { Client } = await import('pg');
    const submission = new Client({
      connectionString: process.env.TEST_DATABASE_URL,
    });
    await submission.connect();
    try {
      await submission.query('BEGIN');
      await submission.query(
        `UPDATE "Organization" SET status = 'IN_REVIEW' WHERE id = $1`,
        [id],
      );
      const save = request(server)
        .put(`/v1/studio/organizations/${id}/classifications`)
        .set('Authorization', authorization)
        .send({
          roleIds: [role.id],
          teaTypeIds: [tea.id],
          processingMethodIds: [method.id],
        })
        .then((response) => response);
      // Let the save reach the database and wait on the row.
      await new Promise((resolve) => setTimeout(resolve, 750));
      await submission.query('COMMIT');
      const response = await save;
      expect(response.status).toBe(409);
      expect(response.body.error_code).toBe('PUBLICATION_LOCKED');
    } finally {
      await submission.end();
    }
    const after = await db.client.organization.findUniqueOrThrow({
      where: { id },
    });
    expect(after.status).toBe('IN_REVIEW');
    expect(
      await db.client.organizationRole.count({ where: { organizationId: id } }),
    ).toBe(0);
  });
  it('stores owner evidence privately and submits an isolated business without publishing it', async () => {
    const region = await db.client.region.findFirstOrThrow({
      where: { isActive: true, countryCode: 'IN' },
    });
    const role = await db.client.businessRole.findFirstOrThrow({
      where: { isActive: true },
    });
    const type = await db.client.teaType.findFirstOrThrow({
      where: { isActive: true },
    });
    const native = (subject: string) => {
      const authorization = `Bearer ${tokens(subject).accessToken}`;
      return {
        get: (path: string) =>
          request(app.getHttpServer())
            .get(path)
            .set('Authorization', authorization),
        post: (path: string) =>
          request(app.getHttpServer())
            .post(path)
            .set('Authorization', authorization),
        patch: (path: string) =>
          request(app.getHttpServer())
            .patch(path)
            .set('Authorization', authorization),
        put: (path: string) =>
          request(app.getHttpServer())
            .put(path)
            .set('Authorization', authorization),
        delete: (path: string) =>
          request(app.getHttpServer())
            .delete(path)
            .set('Authorization', authorization),
      };
    };
    const owner = native(subjectA);
    const ownerCsrf = 'native-client-fixture';
    const created = await owner
      .post('/v1/studio/organizations')
      .set('Origin', 'http://localhost:3000')
      .set('x-csrf-token', ownerCsrf)
      .send({
        publicName: 'Synthetic Evidence Business',
        legalName: 'Synthetic Evidence Private Limited',
        city: 'Guwahati',
        regionId: region.id,
        countryCode: 'IN',
      });
    expect(created.status).toBe(201);
    const id = created.body.id as string;
    const evidencePath = `/v1/studio/organizations/${id}/evidence`;
    const submitPath = `/v1/studio/organizations/${id}/submit`;
    const other = native(subjectB);
    const otherCsrf = 'native-client-fixture';
    expect((await other.get(evidencePath)).status).toBe(404);
    expect(
      (
        await other
          .post(submitPath)
          .set('Origin', 'http://localhost:3000')
          .set('x-csrf-token', otherCsrf)
          .send({})
      ).status,
    ).toBe(404);
    const pdf = Buffer.from(
      '%PDF-1.4\nSynthetic private test document.\n%%EOF\n',
    );
    const invalid = await owner
      .post(evidencePath)
      .set('Origin', 'http://localhost:3000')
      .set('x-csrf-token', ownerCsrf)
      .field('kind', 'BUSINESS_IDENTITY')
      .attach('file', Buffer.from('not a PDF'), {
        filename: 'false.pdf',
        contentType: 'application/pdf',
      });
    expect(invalid.status).toBe(422);
    expect(
      await db.client.businessEvidenceAsset.count({
        where: { organizationId: id },
      }),
    ).toBe(0);
    const identity = await owner
      .post(evidencePath)
      .set('Origin', 'http://localhost:3000')
      .set('x-csrf-token', ownerCsrf)
      .field('kind', 'BUSINESS_IDENTITY')
      .attach('file', pdf, {
        filename: 'synthetic-identity.pdf',
        contentType: 'application/pdf',
      });
    expect(identity.status).toBe(201);
    expect(identity.body).toMatchObject({
      kind: 'BUSINESS_IDENTITY',
      scanStatus: 'PENDING',
      byteSize: pdf.length,
    });
    expect(JSON.stringify(identity.body)).not.toContain('storageKey');
    expect(JSON.stringify(identity.body)).not.toContain('sha256');
    const privateAsset =
      await db.client.businessEvidenceAsset.findUniqueOrThrow({
        where: { id: identity.body.id },
      });
    expect(privateAsset.sha256).toHaveLength(64);
    expect(privateAsset.storageKey).not.toContain('synthetic-identity');
    const encrypted = await readFile(
      resolve('uploads/private-evidence', privateAsset.storageKey),
    );
    expect(encrypted.includes(pdf)).toBe(false);
    const ownerList = await owner.get(evidencePath);
    expect(ownerList.body).toEqual([
      expect.objectContaining({ id: identity.body.id }),
    ]);
    const editorAccount = await db.client.appUser.findUniqueOrThrow({
      where: { issuer_providerSubject: { issuer, providerSubject: subjectB } },
    });
    await db.client.organizationMembership.create({
      data: { organizationId: id, userId: editorAccount.id, role: 'EDITOR' },
    });
    expect((await other.get(evidencePath)).status).toBe(403);
    expect(
      (
        await other
          .post(evidencePath)
          .set('Origin', 'http://localhost:3000')
          .set('x-csrf-token', otherCsrf)
          .field('kind', 'REPRESENTATIVE_AUTHORITY')
          .attach('file', pdf, {
            filename: 'foreign.pdf',
            contentType: 'application/pdf',
          })
      ).status,
    ).toBe(403);
    expect(
      (
        await other
          .post(submitPath)
          .set('Origin', 'http://localhost:3000')
          .set('x-csrf-token', otherCsrf)
          .send({})
      ).status,
    ).toBe(403);
    expect(
      (
        await owner
          .post(submitPath)
          .set('Origin', 'http://localhost:3000')
          .set('x-csrf-token', ownerCsrf)
          .send({})
      ).body.error_code,
    ).toBe('SUBMISSION_INCOMPLETE');
    const patch = {
      publicName: 'Synthetic Evidence Business',
      legalName: 'Synthetic Evidence Private Limited',
      city: 'Guwahati',
      description:
        'Clearly fictional company used only to verify private evidence and publication review.',
      capabilities: ['Orthodox processing'],
    };
    expect(
      (
        await owner
          .patch(`/v1/studio/organizations/${id}`)
          .set('Origin', 'http://localhost:3000')
          .set('x-csrf-token', ownerCsrf)
          .send(patch)
      ).status,
    ).toBe(200);
    expect(
      (
        await owner
          .put(`/v1/studio/organizations/${id}/classifications`)
          .set('Origin', 'http://localhost:3000')
          .set('x-csrf-token', ownerCsrf)
          .send({
            roleIds: [role.id],
            teaTypeIds: [type.id],
            processingMethodIds: [],
          })
      ).status,
    ).toBe(200);
    const teaInput = {
      title: 'Synthetic Evidence Tea',
      description: 'Clearly fictional publication fixture.',
      teaTypeId: type.id,
      originId: region.id,
    };
    const teaCreated = await owner
      .post(`/v1/studio/organizations/${id}/products`)
      .set('Origin', 'http://localhost:3000')
      .set('x-csrf-token', ownerCsrf)
      .send(teaInput);
    expect(teaCreated.status).toBe(201);
    expect(
      (
        await owner
          .post(submitPath)
          .set('Origin', 'http://localhost:3000')
          .set('x-csrf-token', ownerCsrf)
          .send({})
      ).body.error_code,
    ).toBe('EVIDENCE_REQUIRED');
    const authority = await owner
      .post(evidencePath)
      .set('Origin', 'http://localhost:3000')
      .set('x-csrf-token', ownerCsrf)
      .field('kind', 'REPRESENTATIVE_AUTHORITY')
      .attach('file', pdf, {
        filename: 'synthetic-authority.pdf',
        contentType: 'application/pdf',
      });
    expect(authority.status).toBe(201);
    const submitted = await owner
      .post(submitPath)
      .set('Origin', 'http://localhost:3000')
      .set('x-csrf-token', ownerCsrf)
      .send({});
    expect(submitted.status).toBe(201);
    expect(submitted.body).toMatchObject({
      organizationStatus: 'IN_REVIEW',
      revisionStatus: null,
    });
    const pending = await db.client.organization.findUniqueOrThrow({
      where: { id },
    });
    expect(pending.publishedAt).toBeNull();
    expect(pending.verificationStatus).toBe('UNVERIFIED');
    expect(
      (
        await owner
          .patch(
            `/v1/studio/organizations/${id}/products/${teaCreated.body.id}`,
          )
          .set('Origin', 'http://localhost:3000')
          .set('x-csrf-token', ownerCsrf)
          .send(teaInput)
      ).status,
    ).toBe(409);
    expect(
      (
        await owner
          .delete(
            `/v1/studio/organizations/${id}/products/${teaCreated.body.id}`,
          )
          .set('Origin', 'http://localhost:3000')
          .set('x-csrf-token', ownerCsrf)
      ).status,
    ).toBe(409);
    expect(
      (
        await request(app.getHttpServer()).get(
          `/v1/companies/${created.body.slug}`,
        )
      ).status,
    ).toBe(404);
    expect(
      (
        await owner
          .post(submitPath)
          .set('Origin', 'http://localhost:3000')
          .set('x-csrf-token', ownerCsrf)
          .send({})
      ).status,
    ).toBe(409);
    expect(
      (
        await owner
          .post(evidencePath)
          .set('Origin', 'http://localhost:3000')
          .set('x-csrf-token', ownerCsrf)
          .field('kind', 'BUSINESS_IDENTITY')
          .attach('file', pdf, {
            filename: 'locked.pdf',
            contentType: 'application/pdf',
          })
      ).status,
    ).toBe(409);
    await db.client.organization.update({
      where: { id },
      data: { status: 'APPROVED', publishedAt: new Date() },
    });
    await db.client.organizationRevision.updateMany({
      where: { organizationId: id, isInitial: true, status: 'IN_REVIEW' },
      data: { status: 'APPROVED', initialDecision: 'APPROVED' },
    });
    const approvedChannelId = randomUUID();
    const approvedDestination = new TokenVault(
      Buffer.from(process.env.AUTH_TOKEN_ENCRYPTION_KEY!, 'base64'),
    ).seal('+12025550120', `contact:${approvedChannelId}`);
    await db.client.contactChannel.create({
      data: {
        id: approvedChannelId,
        organizationId: id,
        kind: 'PHONE',
        encryptedDestination: approvedDestination,
        status: 'APPROVED',
        isActive: true,
      },
    });
    const proposedContact = await owner
      .put(`/v1/studio/organizations/${id}/contacts/PHONE`)
      .set('Origin', 'http://localhost:3000')
      .set('x-csrf-token', ownerCsrf)
      .send({ destination: '+12025550121' });
    expect(proposedContact.body).toMatchObject({
      status: 'APPROVED',
      isActive: true,
      pendingStatus: 'DRAFT',
    });
    const revisionInput = {
      ...patch,
      publicName: 'Synthetic Proposed Business',
      regionId: region.id,
      countryCode: 'IN',
      roleIds: [role.id],
      teaTypeIds: [type.id],
      processingMethodIds: [],
    };
    const revision = await owner
      .put(`/v1/studio/organizations/${id}/revision`)
      .set('Origin', 'http://localhost:3000')
      .set('x-csrf-token', ownerCsrf)
      .send(revisionInput);
    expect(revision.status).toBe(200);
    const revisionSubmission = await owner
      .post(submitPath)
      .set('Origin', 'http://localhost:3000')
      .set('x-csrf-token', ownerCsrf)
      .send({});
    expect(revisionSubmission.status).toBe(201);
    expect(revisionSubmission.body).toMatchObject({
      organizationStatus: 'APPROVED',
      revisionStatus: 'IN_REVIEW',
      contactProposalsInReview: 1,
    });
    expect(
      (
        await db.client.contactChannelProposal.findFirstOrThrow({
          where: { organizationId: id, kind: 'PHONE' },
        })
      ).status,
    ).toBe('IN_REVIEW');
    const liveChannel = await db.client.contactChannel.findUniqueOrThrow({
      where: { id: approvedChannelId },
    });
    expect(liveChannel.encryptedDestination).toBe(approvedDestination);
    expect(liveChannel.isActive).toBe(true);
    expect(
      (await db.client.organization.findUniqueOrThrow({ where: { id } }))
        .publicName,
    ).toBe(patch.publicName);
    expect(
      (
        await db.client.organizationRevision.findUniqueOrThrow({
          where: { id: revision.body.id },
        })
      ).status,
    ).toBe('IN_REVIEW');
    expect(
      await db.client.revisionEvidence.count({
        where: { revisionId: revision.body.id },
      }),
    ).toBe(2);
    expect(
      (
        await request(app.getHttpServer()).get(
          `/v1/companies/${created.body.slug}`,
        )
      ).body.publicName,
    ).toBe(patch.publicName);
  });

  it('keeps uploaded manufacturer media private, scoped and reviewable', async () => {
    const token = `Bearer ${tokens(subjectA).accessToken}`;
    const foreignToken = `Bearer ${tokens(subjectB).accessToken}`;
    const write = (method: 'post' | 'patch' | 'delete', path: string) => {
      const requester = request(app.getHttpServer());
      return requester[method](path)
        .set('Authorization', token)
        .set('Origin', 'http://localhost:3000')
        .set('x-csrf-token', 'native-media-fixture');
    };
    const region = await db.client.region.findFirstOrThrow({
      where: { isActive: true, countryCode: 'IN' },
    });
    const created = await write('post', '/v1/studio/organizations').send({
      publicName: 'Synthetic Media Workshop',
      legalName: 'Synthetic Media Workshop Limited',
      city: 'Guwahati',
      regionId: region.id,
      countryCode: 'IN',
    });
    expect(created.status).toBe(201);
    const id = created.body.id as string;
    const path = `/v1/studio/organizations/${id}/media`;
    const image = await readFile(
      resolve('../../references/Brand_Direction_Modern_Tea_Market.png'),
    );
    expect((await request(app.getHttpServer()).get(path)).status).toBe(401);
    expect(
      (
        await request(app.getHttpServer())
          .get(path)
          .set('Authorization', foreignToken)
      ).status,
    ).toBe(404);
    const invalid = await write('post', path)
      .field('category', 'LOGO')
      .field('altText', 'Synthetic company mark')
      .field('license', 'Owned by synthetic fixture')
      .attach('file', Buffer.from('not an image'), {
        filename: 'false.png',
        contentType: 'image/png',
      });
    expect(invalid.status).toBe(422);
    const wrongProduct = await write('post', path)
      .field('category', 'PRODUCT')
      .field('productId', productId)
      .field('altText', 'Synthetic tea pack')
      .field('license', 'Owned by synthetic fixture')
      .attach('file', image, {
        filename: 'fixture.png',
        contentType: 'image/png',
      });
    expect(wrongProduct.status).toBe(404);
    const logo = await write('post', path)
      .field('category', 'LOGO')
      .field('altText', 'Synthetic company mark')
      .field('license', 'Owned by synthetic fixture')
      .attach('file', image, {
        filename: 'fixture.png',
        contentType: 'image/png',
      });
    expect(logo.status).toBe(201);
    expect(logo.body).toMatchObject({
      category: 'LOGO',
      status: 'DRAFT',
      mimeType: 'image/png',
    });
    expect(JSON.stringify(logo.body)).not.toMatch(
      /storageKey|providerAssetId|sha256|res\.cloudinary/,
    );
    const asset = await db.client.mediaAsset.findUniqueOrThrow({
      where: { id: logo.body.id },
    });
    expect(asset).toMatchObject({
      organizationId: id,
      provider: 'LOCAL',
      deliveryType: 'authenticated',
      visibility: 'PRIVATE',
    });
    const encrypted = await readFile(
      resolve('uploads/private-media', asset.storageKey),
    );
    expect(encrypted.includes(image)).toBe(false);
    expect(
      (await request(app.getHttpServer()).get(`/v1/media/${logo.body.id}`))
        .status,
    ).toBe(404);
    expect(
      (
        await request(app.getHttpServer())
          .get(`${path}/${logo.body.id}/content`)
          .set('Authorization', foreignToken)
      ).status,
    ).toBe(404);
    const preview = await request(app.getHttpServer())
      .get(`${path}/${logo.body.id}/content`)
      .set('Authorization', token);
    expect(preview.status).toBe(200);
    expect(preview.body).toEqual(image);
    expect(preview.headers['cache-control']).toContain('no-store');
    const gallery = await write('post', path)
      .field('category', 'GALLERY')
      .field('altText', 'Synthetic brand board')
      .field('license', 'Owned by synthetic fixture')
      .attach('file', image, {
        filename: 'fixture.png',
        contentType: 'image/png',
      });
    expect(gallery.status).toBe(201);
    const secondGallery = await write('post', path)
      .field('category', 'GALLERY')
      .field('altText', 'Second synthetic board')
      .field('license', 'Owned by synthetic fixture')
      .attach('file', image, {
        filename: 'second.png',
        contentType: 'image/png',
      });
    expect(secondGallery.status).toBe(201);
    const ordered = await write(
      'patch',
      `${path}/${gallery.body.id}/order`,
    ).send({ sortOrder: 1 });
    expect(ordered.status).toBe(200);
    expect(ordered.body.sortOrder).toBe(1);
    expect(
      (
        await db.client.organizationMedia.findUniqueOrThrow({
          where: {
            organizationId_mediaAssetId_purpose: {
              organizationId: id,
              mediaAssetId: secondGallery.body.id,
              purpose: 'GALLERY',
            },
          },
        })
      ).sortOrder,
    ).toBe(0);
    const removed = await write('delete', `${path}/${gallery.body.id}`).send(
      {},
    );
    expect(removed.status).toBe(200);
    expect(removed.body.status).toBe('REJECTED');
    expect(
      (
        await request(app.getHttpServer())
          .get(`${path}/${gallery.body.id}/content`)
          .set('Authorization', token)
      ).status,
    ).toBe(404);
    await db.client.organization.update({
      where: { id },
      data: { status: 'APPROVED', publishedAt: new Date() },
    });
    await db.client.mediaAsset.update({
      where: { id: logo.body.id },
      data: { status: 'APPROVED', visibility: 'PUBLIC' },
    });
    const replacement = await write('post', path)
      .field('category', 'LOGO')
      .field('replaceAssetId', logo.body.id)
      .field('altText', 'Synthetic replacement mark')
      .field('license', 'Owned by synthetic fixture')
      .attach('file', image, {
        filename: 'replacement.png',
        contentType: 'image/png',
      });
    expect(replacement.status).toBe(201);
    expect(replacement.body).toMatchObject({
      status: 'DRAFT',
      replacesAssetId: logo.body.id,
    });
    const publicOriginal = await request(app.getHttpServer()).get(
      `/v1/media/${logo.body.id}`,
    );
    expect(publicOriginal.status).toBe(200);
    expect(publicOriginal.body).toEqual(image);
    expect(
      (
        await request(app.getHttpServer()).get(
          `/v1/media/${replacement.body.id}`,
        )
      ).status,
    ).toBe(404);
    const original = await db.client.mediaAsset.findUniqueOrThrow({
      where: { id: logo.body.id },
    });
    expect(original).toMatchObject({
      status: 'APPROVED',
      visibility: 'PUBLIC',
    });
    const requested = await write('delete', `${path}/${logo.body.id}`).send({});
    expect(requested.status).toBe(200);
    expect(requested.body).toMatchObject({
      status: 'APPROVED',
      removalRequested: true,
    });
    expect(
      (await request(app.getHttpServer()).get(`/v1/media/${logo.body.id}`))
        .status,
    ).toBe(200);
    expect(
      (
        await db.client.mediaAsset.findUniqueOrThrow({
          where: { id: logo.body.id },
        })
      ).status,
    ).toBe('APPROVED');
  });

  it('denies private account access by default and leaves discovery public', async () => {
    expect((await request(app.getHttpServer()).get('/v1/me')).status).toBe(401);
    expect((await request(app.getHttpServer()).get('/v1/health')).status).toBe(
      200,
    );
    expect(
      (await request(app.getHttpServer()).get('/v1/taxonomy')).status,
    ).toBe(200);
  });
  it('requires same-origin CSRF before credentials reach the provider', async () => {
    const signIn = jest.spyOn(app.get(MarketplaceAuth), 'signIn');
    expect(
      (
        await request(app.getHttpServer()).post('/v1/auth/login').send({
          email: 'user-a@example.invalid',
          password: 'synthetic-test-password',
        })
      ).status,
    ).toBe(403);
    const agent = request.agent(app.getHttpServer());
    const token = await csrf(agent);
    expect(
      (
        await agent
          .post('/v1/auth/login')
          .set('Origin', 'https://attacker.example.invalid')
          .set('x-csrf-token', token)
          .send({
            email: 'user-a@example.invalid',
            password: 'synthetic-test-password',
          })
      ).status,
    ).toBe(403);
    expect(signIn).not.toHaveBeenCalled();
    signIn.mockRestore();
    expect(
      (
        await request(app.getHttpServer())
          .post('/v1/auth/login')
          .set('Authorization', 'Bearer forged')
          .send({
            email: 'user-a@example.invalid',
            password: 'synthetic-test-password',
          })
      ).status,
    ).toBe(403);
  });
  it('rotates the opaque cookie, encrypts the relay token and never returns provider credentials', async () => {
    const agent = request.agent(app.getHttpServer());
    const first = await agent.get('/v1/auth/csrf');
    const result = await login(agent);
    expect(result.status).toBe(200);
    expect(result.headers['set-cookie']).not.toEqual(
      first.headers['set-cookie'],
    );
    expect(result.headers['set-cookie']![0]).toContain('HttpOnly');
    expect(result.headers['set-cookie']![0]).toContain('SameSite=Lax');
    const body = JSON.stringify(result.body);
    expect(body).not.toMatch(/accessToken|token"/i);
    expect(result.headers['cache-control']).toBe('no-store');
    const stored = await db.client.authCredential.findMany({
      where: { providerSubject: subjectA },
    });
    expect(stored.length).toBeGreaterThan(0);
    expect(
      stored.every(
        (row) =>
          row.encryptedTokens.startsWith('v1.') &&
          !row.encryptedTokens.includes('better-auth'),
      ),
    ).toBe(true);
    const me = await agent.get('/v1/me');
    expect(me.status).toBe(200);
    expect(me.body.emailVerified).toBe(true);
    expect(me.body.phoneVerified).toBe(true);
  });
  it('rejects stale CSRF tokens after authentication rotates the session', async () => {
    const agent = request.agent(app.getHttpServer());
    const old = await csrf(agent);
    await login(agent);
    const result = await agent
      .patch('/v1/me')
      .set('Origin', 'http://localhost:3000')
      .set('x-csrf-token', old)
      .send({ fullName: 'Stale CSRF Attempt' });
    expect(result.status).toBe(403);
    expect(result.body.error_code).toBe('CSRF_REJECTED');
  });
  it('uses only the authenticated actor and rejects attempted profile privilege fields', async () => {
    const agent = request.agent(app.getHttpServer());
    await login(agent);
    const result = await agent
      .patch('/v1/me')
      .set('Origin', 'http://localhost:3000')
      .set('x-csrf-token', await csrf(agent))
      .send({
        fullName: 'Synthetic User',
        userId: subjectB,
        status: 'ACTIVE',
        phoneVerified: true,
      });
    expect(result.status).toBe(422);
    const purpose = await agent
      .put('/v1/me/professional-profile')
      .set('Origin', 'http://localhost:3000')
      .set('x-csrf-token', await csrf(agent))
      .send({ purpose: 'SOURCING' });
    expect(purpose.status).toBe(200);
    expect(purpose.body.professionalProfile.purpose).toBe('SOURCING');
    const other = request.agent(app.getHttpServer());
    await login(other, 'user-b@example.invalid');
    const own = await other.get('/v1/me');
    expect(own.body.id).not.toBe(purpose.body.id);
    expect(own.body.professionalProfile).toBeNull();
  });
  it('applies account suspension immediately even to an existing cookie session', async () => {
    const agent = request.agent(app.getHttpServer());
    await login(agent);
    await db.client.appUser.update({
      where: { issuer_providerSubject: { issuer, providerSubject: subjectA } },
      data: { status: 'SUSPENDED' },
    });
    expect((await agent.get('/v1/me')).status).toBe(403);
    await db.client.appUser.update({
      where: { issuer_providerSubject: { issuer, providerSubject: subjectA } },
      data: { status: 'ACTIVE' },
    });
  });
  it('enforces absolute expiry even when an opaque cookie still exists', async () => {
    const agent = request.agent(app.getHttpServer());
    await login(agent);
    // Keep the database expiry constraint valid while simulating an old credential.
    await db.client.authCredential.updateMany({
      where: { providerSubject: subjectA },
      data: {
        authenticatedAt: new Date('2026-01-01'),
        expiresAt: new Date('2026-01-02'),
      },
    });
    expect((await agent.get('/v1/me')).status).toBe(401);
  });
  it('fails closed when the sealed relay token is near expiry instead of refreshing', async () => {
    const agent = request.agent(app.getHttpServer());
    await login(agent);
    const credentials = await db.client.authCredential.findFirstOrThrow({
      where: { providerSubject: subjectA },
      orderBy: { authenticatedAt: 'desc' },
    });
    const vault = new TokenVault(
      Buffer.from(process.env.AUTH_TOKEN_ENCRYPTION_KEY!, 'base64'),
    );
    const sealed = JSON.parse(
      vault.open(credentials.encryptedTokens, credentials.sessionId),
    ) as Record<string, unknown>;
    await db.client.authCredential.update({
      where: { sessionId: credentials.sessionId },
      data: {
        encryptedTokens: vault.seal(
          JSON.stringify({ ...sealed, expiresAt: 0 }),
          credentials.sessionId,
        ),
      },
    });
    const responses = await Promise.all([
      agent.get('/v1/me'),
      agent.get('/v1/me'),
    ]);
    expect(responses.map((response) => response.status)).toEqual([401, 401]);
  });
  it('destroys the local session even when provider signout is unavailable', async () => {
    const agent = request.agent(app.getHttpServer());
    await login(agent);
    const signOut = jest
      .spyOn(app.get(MarketplaceAuth), 'signOut')
      .mockRejectedValueOnce(new Error('Provider outage'));
    const result = await agent
      .post('/v1/auth/logout')
      .set('Origin', 'http://localhost:3000')
      .set('x-csrf-token', await csrf(agent))
      .send({});
    expect(result.status).toBe(200);
    expect(signOut).toHaveBeenCalledTimes(1);
    signOut.mockRestore();
    expect((await agent.get('/v1/me')).status).toBe(401);
  });
  it('rejects bearer credentials combined with an ambient web cookie', async () => {
    const agent = request.agent(app.getHttpServer());
    await csrf(agent);
    expect(
      (
        await agent
          .get('/v1/me')
          .set('Authorization', `Bearer ${tokens(subjectA).accessToken}`)
      ).status,
    ).toBe(400);
  });
  it('denies an unannotated route by default and supports bearer-only mobile API access', async () => {
    expect(
      (
        await request(app.getHttpServer())
          .get('/v1/private-probe')
          .set('x-user-id', subjectA)
      ).status,
    ).toBe(401);
    expect(
      (
        await request(app.getHttpServer())
          .get('/v1/private-probe')
          .set('Authorization', `Bearer ${tokens(subjectA).accessToken}`)
      ).status,
    ).toBe(200);
    expect(app.get(AuthSessions)).toBeDefined();
  });
  const createIntent = async (
    agent: ReturnType<typeof request.agent>,
    extra = {},
  ) => {
    const token = await csrf(agent);
    return agent
      .post('/v1/contact/intents')
      .set('Origin', 'http://localhost:3000')
      .set('x-csrf-token', token)
      .send({ companySlug, channel: 'WHATSAPP', productId, ...extra });
  };
  const intentAction = async (
    agent: ReturnType<typeof request.agent>,
    id: string,
    action: string,
  ) => {
    const token = await csrf(agent);
    return agent
      .post(`/v1/contact/intents/${id}/${action}`)
      .set('Origin', 'http://localhost:3000')
      .set('x-csrf-token', token)
      .send({});
  };
  it('keeps every tab selection in one browser and binds them all at sign-in', async () => {
    const agent = request.agent(app.getHttpServer());
    // Two tabs share the browser session; each picks its own selection.
    const first = await createIntent(agent);
    const second = await createIntent(agent, { productId: undefined });
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    const ids = [first.body.id as string, second.body.id as string];
    expect((await agent.get('/v1/auth/context')).body).toMatchObject({
      intentId: ids[1],
      intentIds: ids,
    });
    await login(agent);
    const context = (await agent.get('/v1/auth/context')).body;
    expect(context.intentIds).toEqual(ids);
    for (const id of ids) {
      expect(
        (await db.client.contactIntent.findUniqueOrThrow({ where: { id } }))
          .ownerSubject,
      ).toBe(subjectA);
      // Each tab can continue its own selection after sign-in.
      expect((await agent.get(`/v1/contact/intents/${id}`)).status).toBe(200);
    }
    // Cancelling one removes only that selection.
    expect((await intentAction(agent, ids[0]!, 'cancel')).status).toBe(200);
    expect((await agent.get('/v1/auth/context')).body.intentIds).toEqual([
      ids[1],
    ]);
    // Another browser never sees these selections.
    const stranger = request.agent(app.getHttpServer());
    expect((await stranger.get('/v1/auth/context')).body.intentIds).toEqual([]);
    expect((await stranger.get(`/v1/contact/intents/${ids[1]}`)).status).toBe(
      404,
    );
  });
  it('keeps concurrent selections from one browser (S81 finding D)', async () => {
    const agent = request.agent(app.getHttpServer());
    const token = await csrf(agent);
    const send = (extra: object) =>
      agent
        .post('/v1/contact/intents')
        .set('Origin', 'http://localhost:3000')
        .set('x-csrf-token', token)
        .send({ companySlug, channel: 'WHATSAPP', productId, ...extra });
    // Several selections saved at the same moment: none may be dropped.
    const replies = await Promise.all([
      send({}),
      send({ productId: undefined }),
      send({}),
      send({ productId: undefined }),
    ]);
    expect(replies.map((reply) => reply.status)).toEqual([200, 200, 200, 200]);
    const ids = replies.map((reply) => reply.body.id as string);
    const listed = (await agent.get('/v1/auth/context')).body
      .intentIds as string[];
    expect([...listed].sort()).toEqual([...ids].sort());
    for (const id of ids)
      expect((await agent.get(`/v1/contact/intents/${id}`)).status).toBe(200);
  });
  it('preserves exact private contact context through rotation; gates purpose and resolves one idempotent click', async () => {
    const options = await request(app.getHttpServer()).get(
      `/v1/companies/${companySlug}/contact-options`,
    );
    expect(options.body).toEqual({ channels: ['WHATSAPP'] });
    const agent = request.agent(app.getHttpServer());
    const created = await createIntent(agent);
    expect(created.status).toBe(200);
    expect(created.body).toMatchObject({
      companySlug,
      productSlug: 'fixture-tea',
      channel: 'WHATSAPP',
    });
    expect(JSON.stringify(created.body)).not.toContain('12025550112');
    const id = created.body.id as string;
    expect(
      (await request(app.getHttpServer()).get(`/v1/contact/intents/${id}`))
        .status,
    ).toBe(404);
    expect((await intentAction(agent, id, 'claim')).status).toBe(401);
    await login(agent);
    expect((await agent.get('/v1/auth/context')).body.intentId).toBe(id);
    expect(
      (await db.client.contactIntent.findUniqueOrThrow({ where: { id } }))
        .ownerSubject,
    ).toBe(subjectA);
    expect((await intentAction(agent, id, 'claim')).status).toBe(200);
    await db.client.professionalProfile.deleteMany({
      where: { user: { issuer, providerSubject: subjectA } },
    });
    expect((await intentAction(agent, id, 'resolve')).body.error_code).toBe(
      'PROFESSIONAL_PROFILE_REQUIRED',
    );
    const token = await csrf(agent);
    expect(
      (
        await agent
          .put('/v1/me/professional-profile')
          .set('Origin', 'http://localhost:3000')
          .set('x-csrf-token', token)
          .send({ purpose: 'SOURCING' })
      ).status,
    ).toBe(200);
    const resolved = await intentAction(agent, id, 'resolve');
    expect(resolved.status).toBe(200);
    expect(resolved.headers['cache-control']).toBe('no-store');
    expect(resolved.headers['referrer-policy']).toBe('no-referrer');
    const destination = new URL(resolved.body.destination);
    expect(destination.hostname).toBe('wa.me');
    expect(destination.searchParams.get('text')).toContain(
      'Synthetic contact tea',
    );
    expect(destination.searchParams.get('text')).not.toContain(
      'user-a@example.invalid',
    );
    expect(destination.searchParams.get('text')).not.toContain('12025550110');
    expect((await intentAction(agent, id, 'resolve')).body.eventId).toBe(
      resolved.body.eventId,
    );
    expect(await db.client.cTAEvent.count({ where: { intentId: id } })).toBe(1);
    await login(agent, 'user-b@example.invalid');
    expect((await intentAction(agent, id, 'claim')).status).toBe(404);
    expect((await intentAction(agent, id, 'resolve')).status).toBe(404);
  });
  it('keeps demos non-contactable and rejects cross-organization products', async () => {
    const demo = await db.client.organization.findFirstOrThrow({
      where: { isDemo: true, products: { some: {} } },
    });
    const tea = await db.client.teaProduct.findFirstOrThrow({
      where: { organizationId: demo.id },
    });
    const agent = request.agent(app.getHttpServer());
    expect(
      (
        await request(app.getHttpServer()).get(
          `/v1/companies/${demo.slug}/contact-options`,
        )
      ).body.channels,
    ).toEqual([]);
    expect((await createIntent(agent, { companySlug: demo.slug })).status).toBe(
      409,
    );
    expect((await createIntent(agent, { productId: tea.id })).status).toBe(409);
  });
  it('revalidates expiry, cancellation, publication and channel changes', async () => {
    const agent = request.agent(app.getHttpServer());
    const expired = await createIntent(agent);
    await db.client.contactIntent.update({
      where: { id: expired.body.id },
      data: {
        createdAt: new Date('2026-01-01'),
        expiresAt: new Date('2026-01-02'),
      },
    });
    expect(
      (await agent.get(`/v1/contact/intents/${expired.body.id}`)).status,
    ).toBe(410);
    const cancelled = await createIntent(agent);
    expect(
      (await intentAction(agent, cancelled.body.id, 'cancel')).status,
    ).toBe(200);
    expect(
      (await agent.get(`/v1/contact/intents/${cancelled.body.id}`)).status,
    ).toBe(410);
    const changed = await createIntent(agent);
    await db.client.contactChannel.updateMany({
      where: { organizationId: companyId },
      data: { isActive: false },
    });
    expect(
      (await agent.get(`/v1/contact/intents/${changed.body.id}`)).status,
    ).toBe(409);
    await db.client.contactChannel.updateMany({
      where: { organizationId: companyId },
      data: { isActive: true },
    });
    expect(
      (await agent.get(`/v1/contact/intents/${changed.body.id}`)).status,
    ).toBe(409);
    const hidden = await createIntent(agent);
    await db.client.organization.update({
      where: { id: companyId },
      data: { status: 'SUSPENDED' },
    });
    expect(
      (await agent.get(`/v1/contact/intents/${hidden.body.id}`)).status,
    ).toBe(409);
    await db.client.organization.update({
      where: { id: companyId },
      data: { status: 'APPROVED' },
    });
  });
  it('supports bearer-owned native intents without web cookies and denies another user', async () => {
    const native = await request(app.getHttpServer())
      .post('/v1/contact/mobile-intents')
      .set('Authorization', `Bearer ${tokens(subjectA).accessToken}`)
      .send({ companySlug, channel: 'WHATSAPP', productId });
    expect(native.status).toBe(200);
    expect(
      (
        await request(app.getHttpServer())
          .get(`/v1/contact/mobile-intents/${native.body.id}`)
          .set('Authorization', `Bearer ${tokens(subjectB).accessToken}`)
      ).status,
    ).toBe(404);
    expect(
      (
        await request(app.getHttpServer())
          .post(`/v1/contact/mobile-intents/${native.body.id}/resolve`)
          .set('Authorization', `Bearer ${tokens(subjectA).accessToken}`)
          .send({})
      ).status,
    ).toBe(200);
  });
  it('rechecks authoritative verification before resolving a contact', async () => {
    const agent = request.agent(app.getHttpServer());
    await login(agent);
    const created = await createIntent(agent);
    await intentAction(agent, created.body.id, 'claim');
    // The authoritative identity loses phone verification after the claim.
    const verifiedAt = (
      await db.client.selfHostedUser.findUniqueOrThrow({
        where: { id: subjectA },
      })
    ).phoneVerifiedAt;
    await db.client.selfHostedUser.update({
      where: { id: subjectA },
      data: { phoneVerifiedAt: null },
    });
    const response = await intentAction(
      agent,
      created.body.id,
      'resolve',
    ).finally(() =>
      db.client.selfHostedUser.update({
        where: { id: subjectA },
        data: { phoneVerifiedAt: verifiedAt },
      }),
    );
    expect(response.status).toBe(403);
    expect(response.body.error_code).toBe('PHONE_VERIFICATION_REQUIRED');
    expect(response.body.destination).toBeUndefined();
    expect(
      await db.client.cTAEvent.count({ where: { intentId: created.body.id } }),
    ).toBe(0);
  });
  it('issues native bearer tokens only to cookie-less clients and revokes them per device', async () => {
    const server = app.getHttpServer();
    const credentials = {
      email: 'user-a@example.invalid',
      password: fixturePassword,
    };
    expect(
      (
        await request(server)
          .post('/v1/auth/token')
          .send({ ...credentials, password: 'not the fixture password' })
      ).status,
    ).toBeGreaterThanOrEqual(400);
    // A browser with the web session cookie cannot mint a bearer token.
    const browser = request.agent(server);
    const csrfToken = await csrf(browser);
    const withCookie = await browser
      .post('/v1/auth/token')
      .set('Origin', 'http://localhost:3000')
      .set('x-csrf-token', csrfToken)
      .send(credentials);
    expect(withCookie.status).toBe(400);
    expect(withCookie.body.accessToken).toBeUndefined();
    const issued = await request(server)
      .post('/v1/auth/token')
      .send(credentials)
      .expect(200);
    expect(issued.headers['cache-control']).toBe('no-store');
    expect(issued.headers['set-cookie']).toBeUndefined();
    expect(issued.body.tokenType).toBe('Bearer');
    expect(Date.parse(issued.body.expiresAt)).toBeGreaterThan(Date.now());
    const authorization = `Bearer ${issued.body.accessToken as string}`;
    const me = await request(server)
      .get('/v1/me')
      .set('Authorization', authorization)
      .expect(200);
    expect(me.body.phoneVerified).toBe(true);
    // The native session is separate from other devices of the same account.
    const second = await request(server)
      .post('/v1/auth/token')
      .send(credentials)
      .expect(200);
    // Bearer-only mutations need no CSRF token (no ambient cookie exists).
    await request(server)
      .post('/v1/contact/mobile-intents')
      .set('Authorization', authorization)
      .send({ companySlug, channel: 'WHATSAPP', productId })
      .expect(200);
    expect(
      (await request(server).post('/v1/auth/token/revoke').send({})).status,
    ).toBe(401);
    await request(server)
      .post('/v1/auth/token/revoke')
      .set('Authorization', authorization)
      .send({})
      .expect(200);
    await request(server)
      .get('/v1/me')
      .set('Authorization', authorization)
      .expect(401);
    await request(server)
      .get('/v1/me')
      .set('Authorization', `Bearer ${second.body.accessToken as string}`)
      .expect(200);
    await request(server)
      .post('/v1/auth/token/revoke')
      .set('Authorization', `Bearer ${second.body.accessToken as string}`)
      .send({})
      .expect(200);
  });
  it('refuses admin-audience sessions presented as marketplace bearers', async () => {
    const admin = await createSelfHostedAuth(db.client, delivery.email, {
      baseURL: delivery.baseURL,
      secret: delivery.secret,
      admin: true,
    });
    const reply = await admin.api.signInEmail({
      body: { email: 'user-b@example.invalid', password: fixturePassword },
      returnHeaders: true,
    });
    const token = reply.headers.get('set-auth-token')!;
    expect(
      (
        await db.client.selfHostedSession.findFirstOrThrow({
          where: { userId: subjectB },
          orderBy: { createdAt: 'desc' },
        })
      ).id,
    ).toMatch(/^admin_/);
    await request(app.getHttpServer())
      .get('/v1/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(401);
    await request(app.getHttpServer())
      .post('/v1/auth/token/revoke')
      .set('Authorization', `Bearer ${token}`)
      .send({})
      .expect(401);
    await admin.api.signOut({
      headers: new Headers({ authorization: `Bearer ${token}` }),
    });
  });
  it('refuses native tokens before email verification', async () => {
    const marketplace = app.get(MarketplaceAuth);
    const email = 'native-unverified@example.invalid';
    await marketplace.signUp({
      fullName: 'Synthetic Unverified User',
      email,
      password: fixturePassword,
      phone: '+12025550119',
    });
    const response = await request(app.getHttpServer())
      .post('/v1/auth/token')
      .send({ email, password: fixturePassword });
    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(response.status).toBeLessThan(500);
    expect(response.body.accessToken).toBeUndefined();
    const identity = await db.client.selfHostedUser.findUniqueOrThrow({
      where: { email },
    });
    expect(
      await db.client.selfHostedSession.count({
        where: { userId: identity.id },
      }),
    ).toBe(0);
  });
  it('never lets concurrent wrong passwords exceed the per-account limit', async () => {
    const identity = await createMarketplaceIdentity(app, delivery, {
      email: 'lockout-burst@example.invalid',
      phone: '+12025550190',
      password: fixturePassword,
    });
    const marketplace = app.get(MarketplaceAuth);
    const outcomes = await Promise.allSettled(
      Array.from({ length: 30 }, () =>
        marketplace.signIn(identity.email, 'wrong fixture password', 'native'),
      ),
    );
    const codes = outcomes.map((outcome) =>
      outcome.status === 'rejected'
        ? (outcome.reason as { code?: string }).code
        : 'SIGNED_IN',
    );
    // Exactly the allowance reaches password verification; the rest are refused.
    expect(codes.filter((code) => code === 'AUTH_REJECTED')).toHaveLength(10);
    expect(codes.filter((code) => code === 'AUTH_RATE_LIMITED')).toHaveLength(
      20,
    );
  });
  it('returns the reserved attempt when sign-in fails for a reason other than the password', async () => {
    const identity = await createMarketplaceIdentity(app, delivery, {
      email: 'lockout-refund@example.invalid',
      phone: '+12025550191',
      password: fixturePassword,
    });
    const marketplace = app.get(MarketplaceAuth);
    const runtime = await (
      marketplace as unknown as {
        client: () => Promise<{
          nativeAuth: {
            api: { getSession: (...args: unknown[]) => Promise<unknown> };
          };
        }>;
      }
    ).client();
    // The password is right, but the session lookup afterwards fails.
    const spy = jest
      .spyOn(runtime.nativeAuth.api, 'getSession')
      .mockRejectedValue(new Error('synthetic storage outage'));
    for (let attempt = 0; attempt < 12; attempt += 1)
      await expect(
        marketplace.signIn(identity.email, fixturePassword, 'native'),
      ).rejects.toBeDefined();
    spy.mockRestore();
    // None of those failures used the wrong-password allowance.
    await expect(
      marketplace.signIn(identity.email, fixturePassword, 'native'),
    ).resolves.toMatchObject({ subject: identity.identityId });
  });
  it('limits failed sign-ins per account across web and native channels', async () => {
    const identity = await createMarketplaceIdentity(app, delivery, {
      email: 'lockout@example.invalid',
      phone: '+12025550113',
      password: fixturePassword,
    });
    const marketplace = app.get(MarketplaceAuth);
    for (let attempt = 0; attempt < 10; attempt += 1)
      await expect(
        marketplace.signIn(
          identity.email,
          'wrong fixture password',
          attempt % 2 ? 'web' : 'native',
        ),
      ).rejects.toMatchObject({ code: 'AUTH_REJECTED' });
    // The correct password is refused while the account is locked.
    const locked = await request(app.getHttpServer())
      .post('/v1/auth/token')
      .send({ email: identity.email, password: fixturePassword });
    expect(locked.status).toBe(429);
    expect(locked.body.error_code).toBe('AUTH_RATE_LIMITED');
    // Unknown addresses are counted the same way, revealing nothing.
    for (let attempt = 0; attempt < 10; attempt += 1)
      await expect(
        marketplace.signIn('ghost@example.invalid', 'wrong fixture password'),
      ).rejects.toMatchObject({ code: 'AUTH_REJECTED' });
    await expect(
      marketplace.signIn('ghost@example.invalid', 'wrong fixture password'),
    ).rejects.toMatchObject({ code: 'AUTH_RATE_LIMITED' });
    expect(
      JSON.stringify(await db.client.authAttemptQuota.findMany()),
    ).not.toMatch(/lockout|ghost|example/);
    // A completed reset restores the budget.
    await marketplace.requestRecovery(identity.email);
    const link = delivery.links.get(identity.email)!.at(-1)!;
    await marketplace.resetPassword(
      new URL(link).pathname.split('/').at(-1)!,
      'synthetic-recovered-password',
    );
    await expect(
      marketplace.signIn(
        identity.email,
        'synthetic-recovered-password',
        'native',
      ),
    ).resolves.toMatchObject({ subject: identity.identityId });
  });
  it('refuses a session when a password reset commits during sign-in', async () => {
    const identity = await createMarketplaceIdentity(app, delivery, {
      email: 'reset-race@example.invalid',
      phone: '+12025550114',
      password: fixturePassword,
    });
    const marketplace = app.get(MarketplaceAuth);
    const runtime = await (
      marketplace as unknown as {
        client: () => Promise<{
          nativeAuth: {
            api: { signInEmail: (...args: unknown[]) => Promise<unknown> };
          };
        }>;
      }
    ).client();
    const original = runtime.nativeAuth.api.signInEmail.bind(
      runtime.nativeAuth.api,
    );
    const spy = jest
      .spyOn(runtime.nativeAuth.api, 'signInEmail')
      .mockImplementationOnce(async (...args: unknown[]) => {
        const reply = await original(...args);
        // Simulates the reset transaction committing after the password check.
        await db.client.selfHostedAccount.updateMany({
          where: { userId: identity.identityId, providerId: 'credential' },
          data: { updatedAt: new Date(Date.now() + 1000) },
        });
        return reply;
      });
    const sessions = await db.client.selfHostedSession.count({
      where: { userId: identity.identityId },
    });
    await expect(
      marketplace.signIn(identity.email, fixturePassword, 'native'),
    ).rejects.toMatchObject({ code: 'AUTH_REQUIRED' });
    spy.mockRestore();
    expect(
      await db.client.selfHostedSession.count({
        where: { userId: identity.identityId },
      }),
    ).toBe(sessions);
  });
  it('consumes every outstanding reset link when one is used', async () => {
    const identity = await createMarketplaceIdentity(app, delivery, {
      email: 'reset-links@example.invalid',
      phone: '+12025550115',
      password: fixturePassword,
    });
    const marketplace = app.get(MarketplaceAuth);
    const token = () =>
      new URL(delivery.links.get(identity.email)!.at(-1)!).pathname
        .split('/')
        .at(-1)!;
    await marketplace.requestRecovery(identity.email);
    const older = token();
    await marketplace.requestRecovery(identity.email);
    const newer = token();
    expect(newer).not.toBe(older);
    await marketplace.resetPassword(newer, 'synthetic-owner-password');
    await expect(
      marketplace.resetPassword(older, 'synthetic-attacker-password'),
    ).rejects.toMatchObject({ code: 'AUTH_REJECTED' });
    await expect(
      marketplace.signIn(identity.email, 'synthetic-owner-password', 'native'),
    ).resolves.toMatchObject({ subject: identity.identityId });
  });
  it('lets the inbox owner, not the first registrant, choose a pending account password', async () => {
    const marketplace = app.get(MarketplaceAuth);
    const email = 'pre-registered@example.invalid';
    await marketplace.signUp({
      fullName: 'Synthetic First Registrant',
      email,
      password: 'synthetic-first-password',
      phone: '+12025550116',
    });
    const sent = delivery.links.get(email)!.length;
    // The second sign-up gets the same generic answer; the inbox gets a reset link.
    await marketplace.signUp({
      fullName: 'Synthetic Inbox Owner',
      email,
      password: 'synthetic-owner-password',
      phone: '+12025550117',
    });
    const links = delivery.links.get(email)!;
    expect(links.length).toBe(sent + 1);
    const reset = new URL(links.at(-1)!);
    expect(reset.pathname).toMatch(/^\/v1\/auth\/reset-password\//);
    expect(await db.client.selfHostedUser.count({ where: { email } })).toBe(1);
    await marketplace.resetPassword(
      reset.pathname.split('/').at(-1)!,
      'synthetic-owner-password',
    );
    await marketplace.confirmEmail(
      new URL(links[0]!).searchParams.get('token')!,
      undefined,
    );
    await expect(
      marketplace.signIn(email, 'synthetic-first-password'),
    ).rejects.toMatchObject({ code: 'AUTH_REJECTED' });
    await expect(
      marketplace.signIn(email, 'synthetic-owner-password'),
    ).resolves.toBeDefined();
  });
  it('lets a restricted account revoke its own native device session', async () => {
    const identity = await createMarketplaceIdentity(app, delivery, {
      email: 'restricted-device@example.invalid',
      phone: '+12025550118',
      password: fixturePassword,
    });
    const authorization = `Bearer ${identity.token}`;
    await db.client.appUser.update({
      where: { id: identity.appUserId! },
      data: { status: 'SUSPENDED' },
    });
    await request(app.getHttpServer())
      .get('/v1/me')
      .set('Authorization', authorization)
      .expect(403);
    await request(app.getHttpServer())
      .post('/v1/auth/token/revoke')
      .set('Authorization', authorization)
      .send({})
      .expect(200);
    await db.client.appUser.update({
      where: { id: identity.appUserId! },
      data: { status: 'ACTIVE' },
    });
    await request(app.getHttpServer())
      .get('/v1/me')
      .set('Authorization', authorization)
      .expect(401);
    // A web relay token cannot be revoked through the native endpoint.
    const agent = request.agent(app.getHttpServer());
    await login(agent);
    const relay = await db.client.authCredential.findFirstOrThrow({
      where: { providerSubject: subjectA },
      orderBy: { authenticatedAt: 'desc' },
    });
    const sealed = JSON.parse(
      new TokenVault(
        Buffer.from(process.env.AUTH_TOKEN_ENCRYPTION_KEY!, 'base64'),
      ).open(relay.encryptedTokens, relay.sessionId),
    ) as { accessToken: string };
    await request(app.getHttpServer())
      .post('/v1/auth/token/revoke')
      .set('Authorization', `Bearer ${sealed.accessToken}`)
      .send({})
      .expect(401);
    await agent.get('/v1/me').expect(200);
    // Whitespace before = still counts as the session cookie.
    await request(app.getHttpServer())
      .get('/v1/me')
      .set('Cookie', 'atm_sid =forged')
      .set('Authorization', `Bearer ${tokens(subjectA).accessToken}`)
      .expect(400);
  });
  it('revokes all local sessions after an emailed-link reset and keeps the selected contact', async () => {
    const agent = request.agent(app.getHttpServer());
    await login(agent);
    const other = request.agent(app.getHttpServer());
    await login(other);
    const selected = await createIntent(agent);
    expect(selected.status).toBe(200);
    const post = async (path: string, body: unknown) => {
      const token = await csrf(agent);
      return agent
        .post(`/v1/auth/recovery/${path}`)
        .set('Origin', 'http://localhost:3000')
        .set('x-csrf-token', token)
        .send(body as object);
    };
    const email = 'user-a@example.invalid';
    const newPassword = 'synthetic-new-password';
    const sent = delivery.links.get(email)?.length ?? 0;
    expect((await post('request', { email })).status).toBe(200);
    // Unknown addresses get the same generic answer and no link.
    expect(
      (await post('request', { email: 'nobody@example.invalid' })).status,
    ).toBe(200);
    expect(delivery.links.get('nobody@example.invalid')).toBeUndefined();
    const links = delivery.links.get(email)!;
    expect(links.length).toBe(sent + 1);
    const token = new URL(links.at(-1)!).pathname.split('/').at(-1)!;
    expect(
      (
        await post('confirm-link', {
          token: 'forged-reset-token-0000000000',
          password: newPassword,
        })
      ).status,
    ).toBe(400);
    expect(
      (await post('confirm-link', { token, password: newPassword })).status,
    ).toBe(200);
    expect(
      await db.client.authCredential.count({
        where: { providerSubject: subjectA },
      }),
    ).toBe(0);
    expect(
      await db.client.selfHostedSession.count({ where: { userId: subjectA } }),
    ).toBe(0);
    expect((await agent.get('/v1/me')).status).toBe(401);
    expect((await other.get('/v1/me')).status).toBe(401);
    expect((await agent.get('/v1/auth/context')).body).toEqual({
      intentId: selected.body.id,
      intentIds: [selected.body.id],
    });
    const csrfToken = await csrf(agent);
    const relogin = await agent
      .post('/v1/auth/login')
      .set('Origin', 'http://localhost:3000')
      .set('x-csrf-token', csrfToken)
      .send({ email, password: newPassword });
    expect(relogin.status).toBe(200);
    expect((await agent.get('/v1/auth/context')).body.intentId).toBe(
      selected.body.id,
    );
    expect((await intentAction(agent, selected.body.id, 'claim')).status).toBe(
      200,
    );
    // The intent is bound to the account at the next sign-in, not by the
    // unauthenticated reset link.
    expect(
      (
        await db.client.contactIntent.findUniqueOrThrow({
          where: { id: selected.body.id },
        })
      ).ownerSubject,
    ).toBe(subjectA);
  });
});
