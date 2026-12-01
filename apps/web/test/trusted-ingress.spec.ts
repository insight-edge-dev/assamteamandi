import { expect, test } from '@playwright/test';
import { createServer } from 'node:http';
import {
  assertionHeader,
  clientHeader,
  readRelayConfig,
} from '@assam/config/ingress.cjs';

test('marketplace account and discovery relays discard untrusted forwarding identity', async ({
  request,
}) => {
  const config = readRelayConfig(process.env);
  test.skip(
    !config,
    'Requires an explicitly configured loopback trusted-ingress fixture.',
  );
  if (!config) return;
  const received: {
    ip?: string;
    authenticated: boolean;
    forwarded: boolean;
  }[] = [];
  const server = createServer((req, res) => {
    const path = new URL(req.url ?? '/', 'http://127.0.0.1:4100').pathname;
    if (
      path === '/v1/auth/status' ||
      path === '/v1/knowledge/articles' ||
      path === '/v1/knowledge/articles/relay-fixture/cover'
    ) {
      received.push({
        ip:
          typeof req.headers[clientHeader] === 'string'
            ? req.headers[clientHeader]
            : undefined,
        authenticated: req.headers[assertionHeader] === config.relayKey,
        forwarded: Object.keys(req.headers).some(
          (name) =>
            name === 'forwarded' ||
            name === 'x-real-ip' ||
            name.startsWith('x-forwarded-'),
        ),
      });
    }
    if (path.endsWith('/cover')) {
      res
        .writeHead(200, { 'content-type': 'image/png' })
        .end(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
      return;
    }
    const body =
      path === '/v1/knowledge/articles'
        ? {
            items: [],
            total: 0,
            page: 1,
            limit: 20,
            pages: 1,
            categories: [],
            tags: [],
          }
        : {};
    res
      .writeHead(200, { 'content-type': 'application/json' })
      .end(JSON.stringify(body));
  });
  await new Promise<void>((resolve, reject) =>
    server.once('error', reject).listen(4100, '127.0.0.1', resolve),
  );
  try {
    const spoof = {
      'x-forwarded-for': '203.0.113.23',
      'x-real-ip': '198.51.100.23',
      'x-forwarded-proto': 'https',
    };
    const edge = (ip: string) => ({
      ...spoof,
      [clientHeader]: ip,
      [assertionHeader]: config.edgeKey,
    });
    expect(
      (
        await request.get('/api/account/auth/status', {
          headers: {
            ...spoof,
            [clientHeader]: '192.0.2.4',
            [assertionHeader]: config.relayKey,
          },
        })
      ).ok(),
    ).toBe(true);
    expect(
      (
        await request.get('/api/account/auth/status', {
          headers: edge('192.0.2.20'),
        })
      ).ok(),
    ).toBe(true);
    const discovery = await request.get('/learn?q=edge-fixture', {
      headers: edge('2001:0db8:0012::0040'),
    });
    expect(discovery.ok()).toBe(true);
    expect(await discovery.text()).toContain('No matching articles');
    const cover = await request.get('/learn/relay-fixture/cover', {
      headers: edge('192.0.2.21'),
    });
    expect(cover.ok()).toBe(true);
    expect(received).toEqual([
      { authenticated: false, forwarded: false },
      { ip: '192.0.2.20', authenticated: true, forwarded: false },
      { ip: '2001:db8:12::40', authenticated: true, forwarded: false },
      { ip: '192.0.2.21', authenticated: true, forwarded: false },
    ]);
  } finally {
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections();
    });
  }
});
