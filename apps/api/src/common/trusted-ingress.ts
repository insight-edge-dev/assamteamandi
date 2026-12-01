import type { INestApplication } from '@nestjs/common';
import type { Express, NextFunction, Request, Response } from 'express';
import {
  assertionHeader,
  authenticateClient,
  clientHeader,
  normalizeIp,
  readIngressConfig,
} from '@assam/config/ingress.cjs';

export function isLoopbackPeer(address: unknown): boolean {
  const ip = normalizeIp(address);
  return ip === '127.0.0.1' || ip === '::1';
}

export function configureTrustedIngress(app: INestApplication): void {
  const config = readIngressConfig(process.env);
  const express: Express = app.getHttpAdapter().getInstance();
  // There is exactly one socket peer. The middleware supplies at most one client IP.
  express.set(
    'trust proxy',
    config
      ? (address: string, hop: number) => hop === 0 && isLoopbackPeer(address)
      : false,
  );
  express.use((req: Request, _res: Response, next: NextFunction) => {
    const ip =
      config && isLoopbackPeer(req.socket.remoteAddress)
        ? authenticateClient(
            req.headers[clientHeader],
            req.headers[assertionHeader],
            [config.edgeKey, config.relayKey],
          )
        : null;
    for (const name of Object.keys(req.headers)) {
      if (
        name === 'forwarded' ||
        name === 'x-real-ip' ||
        name.startsWith('x-forwarded-') ||
        name === assertionHeader ||
        name === clientHeader
      )
        delete req.headers[name];
    }
    if (ip) {
      // The authenticated edge is HTTPS-only. Express session cookies use this protocol.
      req.headers['x-forwarded-for'] = ip;
      req.headers['x-forwarded-proto'] = 'https';
    }
    next();
  });
}
