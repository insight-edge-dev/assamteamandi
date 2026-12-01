import 'reflect-metadata';
import {
  Controller,
  Get,
  Module,
  Req,
  type INestApplication,
} from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { Request, NextFunction, Response } from 'express';
import request from 'supertest';
import {
  assertionHeader,
  clientHeader,
  normalizeIp,
  readIngressConfig,
  readRelayConfig,
  relayIdentity,
} from '@assam/config/ingress.cjs';
import { AppModule } from '../src/app.module';
import { AuthIdentityService } from '../src/auth/auth-identity.service';
import { JwtVerifier } from '../src/auth/jwt-verifier';
import { AuthProvider } from '../src/auth/provider';
import { SessionInfrastructure } from '../src/auth/session-infrastructure';
import { configureApp } from '../src/common/configure-app';
import { PublicRoute } from '../src/common/public-route';

const edge = Buffer.alloc(32, 17).toString('base64');
const relay = Buffer.alloc(32, 18).toString('base64');
const bridge = Buffer.alloc(32, 19).toString('base64');
const checkout = {
  DEPLOYMENT_ENV: 'test',
  INGRESS_MODE: 'trusted',
  INGRESS_EDGE_KEY: edge,
  INGRESS_RELAY_KEY: relay,
  INGRESS_INTERNAL_API_URL: 'http://127.0.0.1:4000',
};
const webOrigin = 'http://localhost:3000';
const adminOrigin = 'http://localhost:3001';
const client = (ip: string, key = edge) => ({
  [clientHeader]: ip,
  [assertionHeader]: key,
});

@Controller('ingress-probe')
@PublicRoute()
class Probe {
  @Get() inspect(@Req() req: Request) {
    return {
      ip: normalizeIp(req.ip),
      secure: req.secure,
      credentialsRemoved:
        !req.headers[assertionHeader] && !req.headers[clientHeader],
    };
  }
}
@Module({ imports: [AppModule], controllers: [Probe] })
class TestModule {}

describe('trusted ingress', () => {
  const original = { ...process.env };
  let app: INestApplication;
  let direct: INestApplication;
  const api = () => request(app.getHttpServer());
  beforeAll(async () => {
    Object.assign(process.env, checkout, {
      WEB_BASE_URL: webOrigin,
      ADMIN_BASE_URL: adminOrigin,
      ADMIN_API_SHARED_KEY: bridge,
      MARKETPLACE_AUTH_PROVIDER: 'supabase',
    });
    app = await NestFactory.create(TestModule, { logger: false });
    const server = app.getHttpAdapter().getInstance();
    server.use((req: Request, _res: Response, next: NextFunction) => {
      // Test-only synthetic socket address to exercise the non-loopback branch.
      if (req.headers['x-fixture-peer'] === 'remote')
        Object.defineProperty(req.socket, 'remoteAddress', {
          value: '192.0.2.60',
          configurable: true,
        });
      next();
    });
    jest
      .spyOn(app.get(SessionInfrastructure), 'configure')
      .mockImplementation((instance) => {
        instance.use((req: Request, _res: Response, next: NextFunction) => {
          Object.assign(req, { session: { csrf: 'fixture-csrf' } });
          next();
        });
      });
    const subject = 'f215d046-097a-427c-b91a-dd7f38a6053f';
    jest.spyOn(app.get(JwtVerifier), 'verify').mockResolvedValue({
      issuer: 'https://fixture.example.invalid',
      subject,
    });
    jest.spyOn(app.get(AuthIdentityService), 'find').mockResolvedValue(null);
    jest
      .spyOn(app.get(AuthProvider), 'getUser')
      .mockResolvedValue({ id: subject });
    configureApp(app, webOrigin);
    await app.init();

    process.env = {
      ...original,
      DEPLOYMENT_ENV: 'test',
      INGRESS_MODE: 'direct',
    };
    delete process.env.INGRESS_EDGE_KEY;
    delete process.env.INGRESS_RELAY_KEY;
    delete process.env.INGRESS_INTERNAL_API_URL;
    direct = await NestFactory.create(TestModule, { logger: false });
    jest
      .spyOn(direct.get(SessionInfrastructure), 'configure')
      .mockImplementation(() => {});
    configureApp(direct, webOrigin);
    await direct.init();
    Object.assign(process.env, checkout, {
      WEB_BASE_URL: webOrigin,
      ADMIN_BASE_URL: adminOrigin,
      ADMIN_API_SHARED_KEY: bridge,
      MARKETPLACE_AUTH_PROVIDER: 'supabase',
    });
  });
  afterAll(async () => {
    await app?.close();
    await direct?.close();
    process.env = original;
  });

  it('rejects malformed, missing or reused keys and remote or credentialed relay targets', () => {
    expect(readIngressConfig({ DEPLOYMENT_ENV: 'development' })).toBeNull();
    expect(() => readIngressConfig({ DEPLOYMENT_ENV: 'production' })).toThrow();
    expect(() =>
      readIngressConfig({ NODE_ENV: 'production', DEPLOYMENT_ENV: 'typo' }),
    ).toThrow();
    expect(() =>
      readIngressConfig({ DEPLOYMENT_ENV: 'staging', INGRESS_MODE: 'direct' }),
    ).toThrow();
    expect(() =>
      readIngressConfig({ ...checkout, INGRESS_MODE: 'other' }),
    ).toThrow();
    expect(() =>
      readIngressConfig({ ...checkout, INGRESS_EDGE_KEY: 'invalid' }),
    ).toThrow();
    expect(() =>
      readIngressConfig({ ...checkout, INGRESS_RELAY_KEY: edge }),
    ).toThrow();
    expect(() =>
      readRelayConfig({ ...checkout, INGRESS_INTERNAL_API_URL: undefined }),
    ).toThrow();
    expect(() =>
      readRelayConfig({
        ...checkout,
        INGRESS_INTERNAL_API_URL: 'http://user@127.0.0.1:4000',
      }),
    ).toThrow();
    expect(() =>
      readRelayConfig({
        ...checkout,
        INGRESS_INTERNAL_API_URL: 'https://api.example.invalid',
      }),
    ).toThrow();
  });

  it('ignores standard forwarding headers and strips assertion headers even when trust is disabled', async () => {
    const spoof = {
      'x-forwarded-for': '203.0.113.25',
      'x-real-ip': '198.51.100.40',
      'x-forwarded-proto': 'https',
      forwarded: 'for=192.0.2.50;proto=https',
    };
    await api().get('/v1/ingress-probe').set(spoof).expect(200, {
      ip: '127.0.0.1',
      secure: false,
      credentialsRemoved: true,
    });
    await request(direct.getHttpServer())
      .get('/v1/ingress-probe')
      .set({ ...spoof, ...client('203.0.113.25') })
      .expect(200, {
        ip: '127.0.0.1',
        secure: false,
        credentialsRemoved: true,
      });
    await api()
      .get('/v1/ingress-probe')
      .set({ ...client('203.0.113.25'), ...spoof, 'x-fixture-peer': 'remote' })
      .expect(200, {
        ip: '192.0.2.60',
        secure: false,
        credentialsRemoved: true,
      });
  });

  it('accepts one authenticated address from loopback and normalizes common IPv4 and IPv6 variants', async () => {
    for (const [input, ip, key] of [
      ['::FFFF:c000:0201', '192.0.2.1', relay],
      ['2001:0DB8:0011:0000:0000:0000:0000:0002', '2001:db8:11::2', edge],
    ] as const) {
      await api()
        .get('/v1/ingress-probe')
        .set({
          ...client(input, key),
          'x-forwarded-for': '192.0.2.99',
          'x-forwarded-proto': 'http',
        })
        .expect(200, { ip, secure: true, credentialsRemoved: true });
    }
    for (const input of [
      '192.0.2.4, 203.0.113.4',
      '192.0.2.4:443',
      '[2001:db8::1]',
      'fe80::2%foo',
    ]) {
      await api().get('/v1/ingress-probe').set(client(input)).expect(200, {
        ip: '127.0.0.1',
        secure: false,
        credentialsRemoved: true,
      });
    }
    const ingress = readRelayConfig(checkout);
    expect(
      relayIdentity(new Headers(client('::ffff:c000:0201')), ingress),
    ).toEqual(client('192.0.2.1', relay));
    expect(
      relayIdentity(new Headers(client('192.0.2.1', relay)), ingress),
    ).toEqual({});
    const duplicate = new Headers(client('192.0.2.1'));
    duplicate.append(clientHeader, '198.51.100.1');
    expect(relayIdentity(duplicate, ingress)).toEqual({});
  });

  it('keeps public buckets per authenticated network and retains IPv6 /64 grouping', async () => {
    const health = (ip: string) =>
      api().get('/v1/health').set(client(ip, relay)).expect(200);
    const first = await health('2001:db8:21:3::1');
    const rotated = await health('2001:db8:21:3::9');
    const other = await health('2001:db8:21:4::9');
    expect(Number(rotated.headers['x-ratelimit-remaining'])).toBe(
      Number(first.headers['x-ratelimit-remaining']) - 1,
    );
    expect(other.headers['x-ratelimit-remaining']).toBe(
      first.headers['x-ratelimit-remaining'],
    );
  });

  const mutations = [
    ['/auth/register', 20],
    ['/auth/login', 20],
    ['/auth/email/confirm', 20],
    ['/auth/email/resend', 20],
    ['/auth/email/confirm-link', 20],
    ['/auth/phone/request', 20],
    ['/auth/phone/resend', 20],
    ['/auth/phone/verify', 20],
    ['/auth/recovery/request', 20],
    ['/auth/recovery/confirm', 20],
    ['/auth/recovery/confirm-link', 20],
    ['/contact/intents', 30],
    ['/contact/mobile-intents', 30],
    ['/admin/auth/login', 10],
  ] as const;
  it.each(mutations)(
    'enforces the existing %s limit of %i independently per relay client',
    async (path, limit) => {
      const routeHeaders = path.startsWith('/admin')
        ? { origin: adminOrigin, 'x-admin-api-key': bridge }
        : {
            origin: webOrigin,
            'x-csrf-token': 'fixture-csrf',
            authorization: 'Bearer synthetic.token',
          };
      const attempt = (ip: string, count: number) =>
        api()
          .post(`/v1${path}`)
          .set({
            ...routeHeaders,
            ...client(ip, relay),
            'x-forwarded-for': `203.0.113.${count}`,
            'x-real-ip': `198.51.100.${count}`,
          })
          .send({});
      for (let i = 1; i <= limit; i++)
        await attempt('192.0.2.12', i).expect(422);
      await attempt('::ffff:c000:020c', limit + 1).expect(429);
      await attempt('192.0.2.13', 1).expect(422);
    },
  );

  it('groups missing or invalid relay credentials in the socket fallback bucket', async () => {
    for (let i = 1; i <= 20; i++) {
      await api()
        .post('/v1/auth/login')
        .set({
          origin: webOrigin,
          'x-csrf-token': 'fixture-csrf',
          [clientHeader]: `192.0.2.${i}`,
          [assertionHeader]: 'invalid',
          'x-forwarded-for': `203.0.113.${i}`,
        })
        .send({})
        .expect(422);
    }
    await api()
      .post('/v1/auth/login')
      .set({
        origin: webOrigin,
        'x-csrf-token': 'fixture-csrf',
        'x-real-ip': '198.51.100.21',
      })
      .send({})
      .expect(429);
  });
});
