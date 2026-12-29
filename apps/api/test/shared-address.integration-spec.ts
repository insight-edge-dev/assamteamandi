import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import request from 'supertest';
import { randomBytes } from 'node:crypto';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/common/configure-app';
import { DatabaseService } from '../src/database/database.module';
import { MarketplaceAuth } from '../src/auth/self-hosted/marketplace-auth';
import {
  capturedDelivery,
  createMarketplaceIdentity,
} from './support/marketplace-identity';

/* Many people behind one carrier address (docs/101). Every request here comes
   from the same address, as it does behind carrier NAT. */
describe('sign-in from a shared address', () => {
  const origin = 'http://127.0.0.1:3000';
  const password = 'Fixture-Password-42!';
  const before = process.env;
  const delivery = capturedDelivery();
  let app: INestApplication;

  beforeEach(async () => {
    process.env = {
      ...before,
      MARKETPLACE_AUTH_PROVIDER: 'better-auth',
      AUTH_SESSION_SECRET: randomBytes(32).toString('hex'),
      AUTH_TOKEN_ENCRYPTION_KEY: randomBytes(32).toString('base64'),
      WEB_BASE_URL: origin,
    };
    app = await NestFactory.create(AppModule, { logger: false });
    configureApp(app, origin);
    await app.init();
    Reflect.set(app.get(MarketplaceAuth), 'delivery', delivery);
  });
  afterEach(async () => {
    await app.close();
    process.env = before;
  });

  const signIn = (email: string, secret: string) =>
    request(app.getHttpServer())
      .post('/v1/auth/token')
      .send({ email, password: secret });
  async function post(path: string, data: object) {
    const agent = request.agent(app.getHttpServer());
    const { body } = await agent.get('/v1/auth/csrf').expect(200);
    return agent
      .post(`/v1${path}`)
      .set('origin', origin)
      .set('x-csrf-token', body.csrfToken)
      .send(data);
  }

  it('lets more than 20 people a minute sign in, and still stops guessing', async () => {
    const identity = await createMarketplaceIdentity(app, delivery, {
      email: 'shared-address@example.invalid',
      phone: '+12025550177',
      password,
    });
    for (let count = 0; count < 40; count += 1)
      expect((await signIn(identity.email, password)).status).toBe(200);
    // A different account per guess, so the per-account lock is not involved.
    for (let count = 0; count < 20; count += 1)
      expect(
        (await signIn(`guess-${count}@example.invalid`, 'wrong password 1'))
          .status,
      ).toBe(400); // AUTH_REJECTED, the same for unknown and wrong
    const stopped = await signIn(
      'guess-20@example.invalid',
      'wrong password 1',
    );
    expect(stopped.status).toBe(429);
    expect(stopped.body.error_code).toBe('AUTH_RATE_LIMITED');
    // Web and native sign-in share the one budget.
    expect(
      (
        await post('/auth/login', {
          email: 'guess-21@example.invalid',
          password: 'wrong password 1',
        })
      ).status,
    ).toBe(429);
  }, 90_000);

  it('serves account pages to a crowd: context and status use the public budget', async () => {
    for (let count = 0; count < 60; count += 1) {
      await request(app.getHttpServer()).get('/v1/auth/context').expect(200);
      await request(app.getHttpServer()).get('/v1/auth/status').expect(200);
    }
  });

  it('sends at most five account emails per address, with an identical answer', async () => {
    const email = 'recover-limit@example.invalid';
    await createMarketplaceIdentity(app, delivery, {
      email,
      phone: '+12025550178',
      password,
    });
    const before = delivery.links.get(email)!.length;
    const answers = [];
    for (let count = 0; count < 8; count += 1)
      answers.push(await post('/auth/recovery/request', { email }));
    expect(new Set(answers.map(({ status }) => status))).toEqual(
      new Set([200]),
    );
    expect(new Set(answers.map(({ body }) => body.message)).size).toBe(1);
    await new Promise((resolve) => setTimeout(resolve, 1500));
    expect(delivery.links.get(email)!.length - before).toBe(5);
  }, 60_000);

  it('refuses new accounts while registration is closed; sign-in still works', async () => {
    process.env.REGISTRATION_MODE = 'closed';
    const email = 'closed-door@example.invalid';
    const reply = await post('/auth/register', {
      email,
      phone: '+12025550179',
      password,
      fullName: 'Closed Door',
    });
    expect(reply.status).toBe(403);
    expect(reply.body.error_code).toBe('REGISTRATION_CLOSED');
    expect(
      await app
        .get(DatabaseService)
        .client.selfHostedUser.findUnique({ where: { email } }),
    ).toBeNull();
    const status = await request(app.getHttpServer()).get('/v1/auth/status');
    expect(status.body.registrationAvailable).toBe(false);
    expect(status.body.authenticationAvailable).toBe(true);
    process.env.REGISTRATION_MODE = 'open';
    const existing = await createMarketplaceIdentity(app, delivery, {
      email: 'existing-door@example.invalid',
      phone: '+12025550180',
      password,
    });
    process.env.REGISTRATION_MODE = 'closed';
    expect((await signIn(existing.email, password)).status).toBe(200);
  }, 30_000);
});
