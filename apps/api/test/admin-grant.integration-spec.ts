import 'reflect-metadata';
import { spawn } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AdminAuthService } from '../src/admin/admin-auth.service';
import {
  createSelfHostedAuth,
  adminSessionPrefix,
} from '../src/auth/self-hosted/self-hosted-auth';
import type { SelfHostedDelivery } from '../src/auth/self-hosted/live-delivery';
import { configureApp } from '../src/common/configure-app';
import { DatabaseService } from '../src/database/database.module';

describe('audited administrator grant operations', () => {
  const original = { ...process.env };
  const operator = 'fixture-security-operator';
  const key = randomBytes(32).toString('base64');
  const bridge = randomBytes(32).toString('base64');
  const headers = {
    origin: 'http://localhost:3001',
    'x-admin-api-key': bridge,
  };
  const email = 'revocation-fixture@example.invalid';
  const phone = '+919876000095';
  const password = 'Synthetic grant security fixture';
  const reason = 'Fixture access withdrawal';
  let app: INestApplication;
  let db: DatabaseService['client'];
  let target: string;
  let identityId: string;
  let grantedAt: string;
  let url: string;
  let marketSession: string;

  const api = () => request(app.getHttpServer());
  const authorized = (token: string) => ({
    ...headers,
    authorization: `Bearer ${token}`,
  });
  const login = () =>
    api().post('/v1/admin/auth/login').set(headers).send({ email, password });
  const me = (token: string) =>
    api().get('/v1/admin/me').set(authorized(token));
  const command = (
    action: 'revoke' | 'reprovision',
    overrides: {
      key?: string;
      operator?: string;
      reason?: string;
      email?: string;
      id?: string;
      expected?: string;
      noOperatorDb?: boolean;
    } = {},
  ) =>
    new Promise<{
      status: number | null;
      output: string;
      event: Record<string, string>;
    }>((done, reject) => {
      const child = spawn(
        process.execPath,
        [
          resolve('node_modules/tsx/dist/cli.mjs'),
          'scripts/admin-grant.ts',
          action,
          `--operator=${overrides.operator ?? operator}`,
          `--email=${overrides.email ?? email}`,
          `--user-id=${overrides.id ?? target}`,
          `--expected-granted-at=${overrides.expected ?? grantedAt}`,
          `--reason=${overrides.reason ?? reason}`,
          `--confirm=${action === 'revoke' ? 'REVOKE_ADMIN_ACCESS' : 'REPROVISION_ADMIN_ACCESS'}`,
        ],
        {
          env: {
            ...process.env,
            ADMIN_GRANT_OPERATOR_ID: operator,
            ADMIN_GRANT_OPERATOR_KEY: key,
            ADMIN_GRANT_OPERATOR_DATABASE_URL: overrides.noOperatorDb
              ? ''
              : url,
          },
          stdio: ['pipe', 'pipe', 'pipe'],
        },
      );
      let output = '';
      let errors = '';
      child.stdout.on('data', (chunk: Buffer) => {
        output += chunk.toString();
      });
      child.stderr.on('data', (chunk: Buffer) => {
        errors += chunk.toString();
      });
      child.once('error', reject);
      child.stdin.on('error', reject);
      child.once('close', (status) => {
        try {
          done({ status, output, event: JSON.parse(output) });
        } catch {
          reject(
            new Error(
              `Operator command did not emit an audit event (exit ${status}, stderr length ${errors.length}).`,
            ),
          );
        }
      });
      child.stdin.end(`${overrides.key ?? key}\n`);
    });

  beforeAll(async () => {
    const parsed = new URL(process.env.TEST_DATABASE_URL ?? '');
    if (
      process.env.NODE_ENV !== 'test' ||
      process.env.DEPLOYMENT_ENV !== 'test' ||
      parsed.href !== process.env.DATABASE_URL ||
      parsed.port !== '5433' ||
      !['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname) ||
      !/^\/assam_tea_mandi_test_[a-f0-9]{12}$/.test(parsed.pathname)
    )
      throw new Error('Isolated database required.');
    url = parsed.href;
    Object.assign(process.env, {
      ADMIN_BASE_URL: headers.origin,
      ADMIN_API_SHARED_KEY: bridge,
      ADMIN_AUTH_SECRET: randomBytes(32).toString('hex'),
      MARKETPLACE_AUTH_PROVIDER: 'better-auth',
      AUTH_SESSION_SECRET: randomBytes(32).toString('hex'),
      AUTH_TOKEN_ENCRYPTION_KEY: randomBytes(32).toString('base64'),
      WEB_BASE_URL: 'http://localhost:3000',
    });
    app = await NestFactory.create(AppModule, { logger: false });
    configureApp(app, 'http://localhost:3000');
    await app.init();
    db = app.get(DatabaseService).client;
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
          throw new Error('Unexpected SMS.');
        },
      },
    };
    Reflect.set(app.get(AdminAuthService), 'delivery', delivery);
    const marketplace = await createSelfHostedAuth(
      db,
      delivery.email,
      delivery,
    );
    const signed = await marketplace.api.signUpEmail({
      body: { name: 'Grant review fixture', email, password },
    });
    identityId = signed.user.id;
    await marketplace.api.verifyEmail({
      query: { token: new URL(confirmation).searchParams.get('token')! },
    });
    const user = await db.appUser.create({
      data: {
        issuer: 'https://grant-fixture.example.invalid/auth/v1',
        providerSubject: randomUUID(),
        fullName: 'Grant review fixture',
        emailNormalized: email,
        phoneE164: phone,
        emailVerifiedAt: new Date(),
        phoneVerifiedAt: new Date(),
      },
    });
    target = user.id;
    await db.selfHostedUser.update({
      where: { id: identityId },
      data: {
        appUserId: target,
        phoneE164: phone,
        phoneVerifiedAt: new Date(),
      },
    });
    const grant = await db.adminAccess.create({
      data: {
        userId: target,
        grantedBy: 'fixture-original',
        reason: 'Original fixture access',
      },
    });
    grantedAt = grant.grantedAt.toISOString();
    await marketplace.api.signInEmail({ body: { email, password } });
    marketSession = (
      await db.selfHostedSession.findFirstOrThrow({
        where: {
          userId: identityId,
          NOT: { id: { startsWith: adminSessionPrefix } },
        },
      })
    ).id;
  });

  afterAll(async () => {
    await app?.close();
    process.env = original;
  });

  it('denies unauthorized, invalid and stale requests without changing the grant', async () => {
    for (const [input, outcome] of [
      [{ key: randomBytes(32).toString('base64') }, 'OPERATOR_UNAUTHORIZED'],
      [{ operator: 'ordinary-admin' }, 'OPERATOR_UNAUTHORIZED'],
      [{ noOperatorDb: true }, 'OPERATOR_UNAUTHORIZED'],
      [{ reason: '  ' }, 'INVALID_REQUEST'],
      [{ reason: 'Fixture\ninvalid reason' }, 'INVALID_REQUEST'],
      [{ email: 'wrong@example.invalid' }, 'TARGET_GRANT_NOT_FOUND'],
      [{ id: randomUUID() }, 'TARGET_GRANT_NOT_FOUND'],
      [{ expected: '2020-01-01T00:00:00.000Z' }, 'GRANT_VERSION_CONFLICT'],
    ] as const) {
      const result = await command('revoke', input);
      expect(result).toMatchObject({
        status: 1,
        event: { outcome, timestamp: expect.any(String) },
      });
      expect(result.output).not.toContain(key);
      expect(result.output).not.toContain(email);
    }
    expect(
      await db.adminGrantEvent.count({ where: { targetId: target } }),
    ).toBe(0);
    expect(
      await db.adminAccess.findUnique({ where: { userId: target } }),
    ).toMatchObject({ revokedAt: null });
  }, 60000);

  it('records one concurrent revocation and immediately denies an existing session until explicit reprovisioning', async () => {
    const token = (await login().expect(200)).body.accessToken as string;
    await me(token).expect(200);
    await api()
      .get('/v1/admin/applications')
      .set(authorized(token))
      .expect(200);
    await api()
      .post(`/v1/admin/access/${target}/revoke`)
      .set(authorized(token))
      .send({ reason })
      .expect(404);

    const results = await Promise.all([command('revoke'), command('revoke')]);
    expect(results.map((result) => result.event.outcome).sort()).toEqual([
      'ALREADY_REVOKED',
      'REVOKED',
    ]);
    expect(results.every((result) => result.status === 0)).toBe(true);
    const history = await db.adminGrantEvent.findMany({
      where: { targetId: target },
    });
    expect(history).toHaveLength(1);
    const event = history[0]!;
    expect(event).toMatchObject({
      action: 'REVOKED',
      operator,
      databaseActor: expect.any(String),
      reason,
      previousGrant: {
        grantedAt,
        grantedBy: 'fixture-original',
        reason: 'Original fixture access',
        revokedAt: null,
      },
    });
    const revoked = await db.adminAccess.findUniqueOrThrow({
      where: { userId: target },
    });
    expect(revoked.revokedAt).toEqual(event.occurredAt);
    expect(
      await db.selfHostedSession.count({
        where: {
          userId: identityId,
          id: { startsWith: adminSessionPrefix },
          expiresAt: { gt: new Date() },
        },
      }),
    ).toBe(1);
    await me(token).expect(403);
    await api()
      .get('/v1/admin/applications')
      .set(authorized(token))
      .expect(403);
    await api()
      .post(`/v1/admin/product-reviews/${randomUUID()}/decision`)
      .set(authorized(token))
      .send({ decision: 'APPROVED', version: 1, confirmed: true })
      .expect(403);
    await api()
      .get('/v1/admin/me')
      .set('authorization', `Bearer ${token}`)
      .expect(401);
    await login().expect(401);
    await login().expect(401);
    await me(token).expect(403);
    expect((await command('revoke')).event.outcome).toBe('ALREADY_REVOKED');
    expect(
      await db.adminGrantEvent.count({ where: { targetId: target } }),
    ).toBe(1);

    await db.selfHostedUser.update({
      where: { id: identityId },
      data: { phoneVerifiedAt: null },
    });
    expect((await command('reprovision')).event.outcome).toBe(
      'TARGET_IDENTITY_INELIGIBLE',
    );
    await db.selfHostedUser.update({
      where: { id: identityId },
      data: { phoneVerifiedAt: new Date() },
    });
    const recovery = await command('reprovision', {
      reason: 'Fixture access explicitly restored',
    });
    expect(recovery).toMatchObject({
      status: 0,
      event: { outcome: 'REPROVISIONED', operator, target_id: target },
    });
    await me(token).expect(401);
    const fresh = (await login().expect(200)).body.accessToken;
    await me(fresh).expect(200);
    expect((await command('revoke')).event.outcome).toBe(
      'GRANT_VERSION_CONFLICT',
    );
    const audit = await db.adminGrantEvent.findMany({
      where: { targetId: target },
      orderBy: { occurredAt: 'asc' },
    });
    expect(audit).toHaveLength(2);
    expect(audit[0]).toEqual(event);
    expect(audit[1]).toMatchObject({
      action: 'REPROVISIONED',
      operator,
      reason: 'Fixture access explicitly restored',
      previousGrant: { grantedAt, revokedAt: event.occurredAt.toISOString() },
    });
    expect(
      await db.selfHostedSession.count({ where: { id: marketSession } }),
    ).toBe(1);
  }, 60000);
});
