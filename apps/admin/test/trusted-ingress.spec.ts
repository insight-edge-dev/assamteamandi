import { expect, test } from '@playwright/test';
import { createServer } from 'node:http';
import {
  assertionHeader,
  clientHeader,
  readRelayConfig,
} from '@assam/config/ingress.cjs';
import { adminApiKey, adminApiPort, adminOrigin } from './admin-fixture';

test('admin bridge issues relay credentials only for authenticated edge identity', async ({
  request,
}) => {
  const config = readRelayConfig(process.env);
  test.skip(
    !config,
    'Requires an explicitly configured loopback trusted-ingress fixture.',
  );
  if (!config) return;
  const received: object[] = [];
  const server = createServer((req, res) => {
    if (req.url === '/v1/admin/auth/status') {
      received.push({
        ip: req.headers[clientHeader],
        authenticated: req.headers[assertionHeader] === config.relayKey,
        bridge:
          req.headers['x-admin-api-key'] === adminApiKey &&
          req.headers.origin === adminOrigin,
        forwarded: Object.keys(req.headers).some(
          (name) =>
            name === 'forwarded' ||
            name === 'x-real-ip' ||
            name.startsWith('x-forwarded-'),
        ),
      });
    }
    res
      .writeHead(200, { 'content-type': 'application/json' })
      .end(JSON.stringify({ ready: true }));
  });
  await new Promise<void>((resolve, reject) =>
    server.once('error', reject).listen(adminApiPort, '127.0.0.1', resolve),
  );
  try {
    const spoof = {
      'x-forwarded-for': '203.0.113.23',
      'x-real-ip': '198.51.100.23',
      'x-forwarded-proto': 'https',
    };
    expect(
      (
        await request.get('/login', {
          headers: {
            ...spoof,
            [clientHeader]: '192.0.2.10',
            [assertionHeader]: config.relayKey,
          },
        })
      ).ok(),
    ).toBe(true);
    expect(
      (
        await request.get('/login', {
          headers: {
            ...spoof,
            [clientHeader]: '::ffff:c000:020a',
            [assertionHeader]: config.edgeKey,
          },
        })
      ).ok(),
    ).toBe(true);
    expect(received).toEqual([
      { authenticated: false, bridge: true, forwarded: false },
      { ip: '192.0.2.10', authenticated: true, bridge: true, forwarded: false },
    ]);
  } finally {
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections();
    });
  }
});
