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
import { JwtVerifier } from './jwt-verifier';
import { AuthSessions } from './auth-sessions';
import { AuthProvider, type ProviderUser } from './provider';
import { AuthIdentityService } from './auth-identity.service';
import { authConfig } from './auth.config';
import { MarketplaceAuth } from './self-hosted/marketplace-auth';

export type Principal = {
  user: ProviderUser;
  issuer: string;
  accessToken: string;
  account: Awaited<ReturnType<AuthIdentityService['find']>>;
  selfHosted?: true;
  linkedAccountId?: string;
};
export type AuthRequest = Request & { principal?: Principal };

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly verifier: JwtVerifier,
    private readonly sessions: AuthSessions,
    private readonly provider: AuthProvider,
    private readonly identities: AuthIdentityService,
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
    const cookie = req.headers.cookie
      ?.split(';')
      .some((value) => value.trim().startsWith(`${authConfig().cookieName}=`));
    if (authorization && cookie)
      throw new ApiProblem(
        'AMBIGUOUS_CREDENTIALS',
        'Use one authentication method per request.',
        400,
      );
    let accessToken: string;
    let expectedSubject: string | undefined;
    if (authorization) {
      if (authConfig().selfHostedMarketplace)
        throw new ApiProblem(
          'AUTH_REQUIRED',
          'Please sign in to continue.',
          401,
        );
      const match = /^Bearer ([A-Za-z0-9_.-]+)$/.exec(authorization);
      if (!match)
        throw new ApiProblem(
          'AUTH_REQUIRED',
          'Please sign in to continue.',
          401,
        );
      accessToken = match[1]!;
    } else {
      if (
        !cookie ||
        (authConfig().selfHostedMarketplace &&
          /^\/v1\/contact\/mobile-intents(?:\/|$)/i.test(req.path))
      )
        throw new ApiProblem(
          'AUTH_REQUIRED',
          'Please sign in to continue.',
          401,
        );
      const tokens = await this.sessions.tokens(req);
      if ('kind' in tokens) {
        req.principal = await this.marketplace.principal(
          tokens.accessToken,
          tokens.subject,
        );
        return true;
      }
      accessToken = tokens.accessToken;
      expectedSubject = tokens.subject;
    }
    const verified = await this.verifier.verify(accessToken);
    if (expectedSubject && verified.subject !== expectedSubject)
      throw new ApiProblem('SESSION_EXPIRED', 'Please sign in again.', 401);
    const account = await this.identities.find(verified.subject);
    const user = await this.provider.getUser(accessToken);
    if (user.id !== verified.subject || user.is_anonymous)
      throw new ApiProblem('AUTH_REQUIRED', 'Please sign in again.', 401);
    req.principal = { user, issuer: verified.issuer, accessToken, account };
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
