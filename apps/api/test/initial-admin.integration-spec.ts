import 'reflect-metadata';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import request from 'supertest';
import {
  initialAdminEmail,
  requestInitialAdmin,
} from '../scripts/initial-admin-grant';
import { AdminAuthService } from '../src/admin/admin-auth.service';
import { AppModule } from '../src/app.module';
import type { SelfHostedDelivery } from '../src/auth/self-hosted/live-delivery';
import { createSelfHostedAuth } from '../src/auth/self-hosted/self-hosted-auth';
import { configureApp } from '../src/common/configure-app';
import { DatabaseService } from '../src/database/database.module';

describe('one-time initial administrator command', () => {
  const original = { ...process.env };
  const operator = 'fixture-initial-operator';
  const key = randomBytes(32).toString('base64');
  const bridge = randomBytes(32).toString('base64');
  const headers = {
    origin: 'http://localhost:3001',
    'x-admin-api-key': bridge,
  };
  const email = 'initial-admin@example.invalid';
  const other = 'someone-else@example.invalid';
  const phone = '+919876000101';
  const password = 'Synthetic initial admin fixture';
  const reason = 'Fixture initial administrator setup';
  const candidate = { email, phone, operator, reason };
  let app: INestApplication;
  let db: DatabaseService['client'];
  let url: string;
  let identityId: string;
  let marketplace: Awaited<ReturnType<typeof createSelfHostedAuth>>;
  let link = '';

  const api = () => request(app.getHttpServer());
  const login = () =>
    api().post('/v1/admin/auth/login').set(headers).send({ email, password });
  const wrong = (code: string) =>
    code === '00000000' ? '00000001' : '00000000';
  /** Step 1 with a captured message instead of SMTP. */
  const sendCode = async (input = candidate) => {
    let code = '';
    const outcome = await requestInitialAdmin(
      db,
      input,
      Buffer.from(key, 'base64'),
      async (to, value) => {
        expect(to).toBe(email);
        code = value;
      },
    );
    expect(outcome).toBe('CODE_SENT');
    expect(code).toMatch(/^\d{8}$/);
    return code;
  };
  const command = (
    action: string,
    code: string,
    overrides: {
      key?: string;
      args?: Record<string, string>;
      env?: Record<string, string>;
    } = {},
  ) =>
    new Promise<{
      status: number | null;
      output: string;
      event: Record<string, string>;
    }>((done, reject) => {
      const args = {
        email,
        phone,
        operator,
        reason,
        confirm:
          action === 'request'
            ? 'SEND_INITIAL_ADMIN_CODE'
            : 'GRANT_INITIAL_ADMIN',
        ...overrides.args,
      };
      const child = spawn(
        process.execPath,
        [
          resolve('node_modules/tsx/dist/cli.mjs'),
          'scripts/initial-admin.ts',
          action,
          ...Object.entries(args).map(([name, value]) => `--${name}=${value}`),
        ],
        {
          env: {
            ...process.env,
            ADMIN_GRANT_OPERATOR_ID: operator,
            ADMIN_GRANT_OPERATOR_KEY: key,
            ADMIN_GRANT_OPERATOR_DATABASE_URL: url,
            INITIAL_ADMIN_EMAIL: email,
            INITIAL_ADMIN_PHONE: '98760 00101',
            AUTH_SMTP_HOST: '',
            ...overrides.env,
          },
          stdio: ['pipe', 'pipe', 'pipe'],
        },
      );
      let output = '';
      child.stdout.on('data', (chunk: Buffer) => (output += chunk.toString()));
      child.stderr.on('data', (chunk: Buffer) => (output += chunk.toString()));
      child.once('error', reject);
      child.stdin.on('error', reject);
      child.once('close', (status) => {
        try {
          done({ status, output, event: JSON.parse(output) });
        } catch {
          reject(new Error(`No single audit line (exit ${status}).`));
        }
      });
      child.stdin.end(`${overrides.key ?? key}\n${code ? `${code}\n` : ''}`);
    });
  const nothingGranted = async () => {
    expect(await db.adminAccess.count()).toBe(0);
    expect(await db.appUser.count({ where: { emailNormalized: email } })).toBe(
      0,
    );
    expect(
      await db.selfHostedUser.findUniqueOrThrow({ where: { id: identityId } }),
    ).toMatchObject({
      phoneE164: null,
      phoneVerifiedAt: null,
      appUserId: null,
    });
  };

  beforeAll(async () => {
    const parsed = new URL(process.env.TEST_DATABASE_URL ?? '');
    if (
      process.env.NODE_ENV !== 'test' ||
      parsed.href !== process.env.DATABASE_URL ||
      parsed.port !== '5433' ||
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
    // The command refuses when any administrator exists, so start from none.
    await db.adminGrantEvent.deleteMany();
    await db.adminAccess.deleteMany();
    await db.initialAdminGrant.deleteMany();
    const delivery: SelfHostedDelivery = {
      baseURL: 'http://localhost:4000',
      secret: randomBytes(32).toString('hex'),
      otpKey: randomBytes(32),
      email: {
        async sendLink(message) {
          link = message.link;
        },
      },
      sms: null,
    };
    Reflect.set(app.get(AdminAuthService), 'delivery', delivery);
    marketplace = await createSelfHostedAuth(db, delivery.email, delivery);
    identityId = (
      await marketplace.api.signUpEmail({
        body: { name: 'Initial admin fixture', email, password },
      })
    ).user.id;
  });

  afterAll(async () => {
    await db?.initialAdminGrant.deleteMany();
    await db?.adminAccess.deleteMany({
      where: { user: { emailNormalized: email } },
    });
    await app?.close();
    process.env = original;
  });

  it('requires a verified email and removes the code when it cannot be sent', async () => {
    await expect(sendCode()).rejects.toThrow('TARGET_IDENTITY_INELIGIBLE');
    await marketplace.api.verifyEmail({
      query: { token: new URL(link).searchParams.get('token')! },
    });
    await expect(
      requestInitialAdmin(db, candidate, Buffer.from(key, 'base64'), () =>
        Promise.reject(new Error('smtp detail')),
      ),
    ).rejects.toThrow('EMAIL_DELIVERY_FAILED');
    expect(await db.initialAdminGrant.findFirstOrThrow()).toMatchObject({
      digest: null,
      requests: 1,
    });
    // The CLI path without SMTP settings fails the same way.
    const cli = await command('request', '');
    expect(cli).toMatchObject({
      status: 1,
      event: { outcome: 'EMAIL_DELIVERY_FAILED' },
    });
    await nothingGranted();
  }, 60000);

  it('denies unauthorized operators, unapproved candidates and malformed requests', async () => {
    const code = await sendCode();
    const cases = [
      [{ key: randomBytes(32).toString('base64') }, 'OPERATOR_UNAUTHORIZED'],
      [{ args: { operator: 'ordinary-user' } }, 'OPERATOR_UNAUTHORIZED'],
      [
        { env: { ADMIN_GRANT_OPERATOR_DATABASE_URL: '' } },
        'OPERATOR_UNAUTHORIZED',
      ],
      [{ args: { email: other } }, 'CANDIDATE_NOT_APPROVED'],
      [{ args: { phone: '+919876000102' } }, 'CANDIDATE_NOT_APPROVED'],
      [{ env: { INITIAL_ADMIN_EMAIL: '' } }, 'CANDIDATE_NOT_APPROVED'],
      [{ env: { INITIAL_ADMIN_PHONE: '' } }, 'CANDIDATE_NOT_APPROVED'],
      [{ args: { confirm: 'YES' } }, 'INVALID_REQUEST'],
      [{ args: { reason: 'short' } }, 'INVALID_REQUEST'],
      [{ args: { extra: 'value' } }, 'INVALID_REQUEST'],
    ] as const;
    const results = await Promise.all(
      cases.map(([input]) => command('complete', code, input)),
    );
    results.forEach((result, index) => {
      expect(result).toMatchObject({
        status: 1,
        event: { outcome: cases[index]![1] },
      });
      for (const secret of [key, code, email, phone])
        expect(result.output).not.toContain(secret);
    });
    expect(await db.initialAdminGrant.findFirstOrThrow()).toMatchObject({
      attempts: 0,
    });
    await nothingGranted();
  }, 90000);

  it('rejects expired codes, and burns a code after five wrong attempts', async () => {
    let code = await sendCode();
    await db.initialAdminGrant.updateMany({
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    expect((await command('complete', code)).event.outcome).toBe(
      'CODE_INVALID_OR_EXPIRED',
    );
    code = await sendCode();
    for (let attempt = 1; attempt <= 5; attempt++)
      expect((await command('complete', wrong(code))).event.outcome).toBe(
        'CODE_INVALID_OR_EXPIRED',
      );
    expect(await db.initialAdminGrant.findFirstOrThrow()).toMatchObject({
      attempts: 5,
      digest: null,
    });
    expect((await command('complete', code)).event.outcome).toBe(
      'CODE_INVALID_OR_EXPIRED',
    );
    // Five requests in total were used above; a sixth is refused.
    await expect(sendCode()).rejects.toThrow('REQUEST_LIMIT_REACHED');
    await nothingGranted();
  }, 90000);

  it('grants exactly once under concurrency, records the method, and Admin sign-in works', async () => {
    await db.initialAdminGrant.deleteMany();
    await login().expect(401);
    const code = await sendCode();
    const results = await Promise.all([
      command('complete', code),
      command('complete', code),
    ]);
    expect(results.map(({ event }) => event.outcome).sort()).toEqual([
      'ALREADY_USED',
      'INITIAL_ADMIN_GRANTED',
    ]);
    const granted = results.find(({ status }) => status === 0)!;
    expect(granted.event).toMatchObject({
      operator,
      verification_method: 'EMAIL_CODE_VOICE_READBACK',
    });
    for (const { output } of results)
      for (const secret of [key, code, email, phone])
        expect(output).not.toContain(secret);

    const record = await db.initialAdminGrant.findFirstOrThrow();
    expect(record).toMatchObject({
      identityId,
      digest: null,
      operator,
      reason,
      verificationMethod: 'EMAIL_CODE_VOICE_READBACK',
      databaseActor: expect.any(String),
      targetId: granted.event.target_id,
      completedAt: expect.any(Date),
    });
    expect(
      await db.adminAccess.findMany({ include: { user: true } }),
    ).toMatchObject([
      {
        userId: record.targetId,
        grantedBy: operator,
        revokedAt: null,
        user: { emailNormalized: email, phoneE164: phone, status: 'ACTIVE' },
      },
    ]);

    // The unchanged Admin checks accept the account, and still need the bridge key.
    const token = (await login().expect(200)).body.accessToken as string;
    await api()
      .get('/v1/admin/me')
      .set({ ...headers, authorization: `Bearer ${token}` })
      .expect(200);
    await api()
      .get('/v1/admin/me')
      .set({ authorization: `Bearer ${token}` })
      .expect(401);
  }, 60000);

  it('stays closed afterwards, even if the grant is revoked or the record is missing', async () => {
    await expect(sendCode()).rejects.toThrow('ALREADY_USED');
    await db.adminAccess.updateMany({ data: { revokedAt: new Date() } });
    await expect(sendCode()).rejects.toThrow('ALREADY_USED');
    await db.initialAdminGrant.deleteMany();
    await expect(sendCode()).rejects.toThrow('ADMIN_ALREADY_EXISTS');
    await expect(
      db.$executeRaw`INSERT INTO "InitialAdminGrant" ("singleton", "identityId", "requestedAt", "expiresAt", "operator", "databaseActor", "verificationMethod", "reason") VALUES (FALSE, 'x', now(), now(), 'x', 'x', 'EMAIL_CODE_VOICE_READBACK', 'Second row attempt')`,
    ).rejects.toThrow();
  });

  it('adds no API route and leaves phone verification closed without SMS', async () => {
    const routes = readFileSync(
      resolve('../../packages/contracts/openapi.json'),
      'utf8',
    );
    expect(routes).not.toMatch(/initial-?admin/i);
    const status = await api().get('/v1/auth/status').expect(200);
    expect(status.body.phoneVerificationAvailable).toBe(false);
  });

  it('tells the recipient how the code is used', () => {
    const { text } = initialAdminEmail('12345678');
    expect(text).toContain('12345678');
    expect(text).toContain('Never enter it on a website');
    expect(text).not.toMatch(/https?:/);
  });
});
