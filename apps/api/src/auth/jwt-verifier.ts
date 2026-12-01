import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { authConfig, authUnavailable } from './auth.config';
import { ApiProblem } from '../common/api-problem';
import type { JWTVerifyGetKey } from 'jose';

export async function verifyUserJwt(
  token: string,
  issuer: string,
  key: JWTVerifyGetKey,
) {
  const { jwtVerify } = await import('jose');
  const { payload } = await jwtVerify(token, key, {
    issuer,
    audience: 'authenticated',
    algorithms: ['ES256', 'RS256'],
    clockTolerance: 5,
  });
  const subject = z.uuid().parse(payload.sub);
  if (
    payload.role !== 'authenticated' ||
    payload.is_anonymous === true ||
    !Number.isFinite(payload.exp)
  )
    throw new Error('Not an authenticated user token.');
  return { subject, issuer };
}

@Injectable()
export class JwtVerifier {
  private resolver?: JWTVerifyGetKey;
  async verify(token: string) {
    const config = authConfig();
    if (!config.providerReady) authUnavailable();
    try {
      this.resolver ??= (await import('jose')).createRemoteJWKSet(
        new URL(`${config.issuer}/.well-known/jwks.json`),
        { timeoutDuration: 5000, cooldownDuration: 30000, cacheMaxAge: 600000 },
      );
      return await verifyUserJwt(token, config.issuer, this.resolver);
    } catch {
      throw new ApiProblem(
        'AUTH_REQUIRED',
        'Please sign in again to continue.',
        401,
      );
    }
  }
}
