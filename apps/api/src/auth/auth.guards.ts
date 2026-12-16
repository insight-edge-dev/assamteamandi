import {
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { timingSafeEqual } from 'node:crypto';
import { PUBLIC_ROUTE } from '../common/public-route';
import { ADMIN_ROUTE } from '../common/admin-route';
import { ApiProblem } from '../common/api-problem';
import { AuthSessions } from './auth-sessions';
import type { ProviderUser } from './provider';
import { authConfig } from './auth.config';
import { MarketplaceAuth } from './self-hosted/marketplace-auth';
import type { AppUser, ProfessionalProfile } from '../generated/prisma/client';

export type Principal = {
  user: ProviderUser;
  issuer: string;
  accessToken: string;
  account:
    (AppUser & { professionalProfile: ProfessionalProfile | null }) | null;
  selfHosted?: true;
  linkedAccountId?: string;
};
export type AuthRequest = Request & { principal?: Principal };

// Better Auth bearer tokens are `<session token>.<signature>` (bearer plugin
// with requireSignature); allow only URL-safe token characters.
/**
 * Whether the Cookie header carries the web session cookie, matching names the
 * way the session middleware's parser does (whitespace around the name and
 * before `=` is ignored).
 */
export function hasSessionCookie(header: string | undefined): boolean {
  const name = authConfig().cookieName;
  return Boolean(
    header
      ?.split(';')
      .some(
        (pair) =>
          pair.includes('=') &&
          pair.slice(0, pair.indexOf('=')).trim() === name,
      ),
  );
}
export const bearerPattern = /^Bearer ([A-Za-z0-9._~+/=%-]{16,1024})$/;
const authRequired = () =>
  new ApiProblem('AUTH_REQUIRED', 'Please sign in to continue.', 401);

/**
 * Marketplace authentication (Better Auth only).
 *
 * - Browsers use the opaque HttpOnly session cookie; the Better Auth session
 *   reference stays encrypted server-side and is never sent to the browser.
 * - Native clients (the future Flutter app) send `Authorization: Bearer` with
 *   a session token issued by POST /v1/auth/token. Bearer requests carry no
 *   ambient credentials, so CSRF checks do not apply to them.
 * - Admin sessions can never authenticate marketplace routes, and admin
 *   routes are guarded separately.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: AuthSessions,
    private readonly marketplace: MarketplaceAuth,
  ) {}
  async canActivate(context: ExecutionContext) {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(ADMIN_ROUTE, targets))
      return true;
    const req = context.switchToHttp().getRequest<AuthRequest>();
    if (/^\/v1\/admin(?:\/|$)/i.test(req.path))
      throw new ApiProblem(
        'ADMIN_ACCESS_DENIED',
        'Administrator access is required.',
        403,
      );
    if (this.reflector.getAllAndOverride<boolean>(PUBLIC_ROUTE, targets))
      return true;
    const authorization = req.headers.authorization;
    const cookie = hasSessionCookie(req.headers.cookie);
    if (authorization && cookie)
      throw new ApiProblem(
        'AMBIGUOUS_CREDENTIALS',
        'Use one authentication method per request.',
        400,
      );
    if (authorization) {
      const match = bearerPattern.exec(authorization);
      if (!match) throw authRequired();
      req.principal = await this.marketplace.principal(
        match[1]!,
        undefined,
        false,
        'native',
      );
      return true;
    }
    // Native contact intents are bearer-only; a browser cookie cannot use them.
    if (!cookie || /^\/v1\/contact\/mobile-intents(?:\/|$)/i.test(req.path))
      throw authRequired();
    const tokens = await this.sessions.tokens(req);
    req.principal = await this.marketplace.principal(
      tokens.accessToken,
      tokens.subject,
      false,
      'web',
    );
    return true;
  }
}

@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<AuthRequest>();
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return true;
    if (
      this.reflector.getAllAndOverride<boolean>(ADMIN_ROUTE, [
        context.getHandler(),
        context.getClass(),
      ])
    )
      return true;
    if (!/^\/v1\/(auth|me|contact|studio|admin)(\/|$)/i.test(req.path))
      return true;
    // Native clients use bearer authentication, never ambient browser cookies.
    if (req.principal && req.headers.authorization && !req.headers.cookie)
      return true;
    // The native token exchange carries no ambient credentials, sets no
    // cookie and returns the token only to the caller (CORS keeps it from
    // other origins), so there is no session for a forged request to ride.
    if (
      /^\/v1\/auth\/token(?:\/revoke)?$/i.test(req.path) &&
      !req.headers.cookie
    )
      return true;
    const supplied = req.headers['x-csrf-token'];
    const expected = req.session?.csrf;
    if (
      req.headers.origin !== authConfig().webOrigin ||
      typeof supplied !== 'string' ||
      !expected ||
      Buffer.byteLength(supplied) !== Buffer.byteLength(expected) ||
      !timingSafeEqual(Buffer.from(supplied), Buffer.from(expected))
    )
      throw new ApiProblem(
        'CSRF_REJECTED',
        'Your form session has expired. Refresh this page and try again.',
        403,
      );
    return true;
  }
}
