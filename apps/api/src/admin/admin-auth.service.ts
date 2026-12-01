import { Inject, Injectable } from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';
import { ApiProblem } from '../common/api-problem';
import { DatabaseService } from '../database/database.module';
import {
  liveDelivery,
  type SelfHostedDelivery,
} from '../auth/self-hosted/live-delivery';
import {
  adminSessionPrefix,
  createSelfHostedAuth,
} from '../auth/self-hosted/self-hosted-auth';

export const ADMIN_DELIVERY = Symbol('ADMIN_DELIVERY');
export const adminDelivery = {
  provide: ADMIN_DELIVERY,
  useFactory: liveDelivery,
};

const unavailable = () =>
  new ApiProblem(
    'ADMIN_AUTH_UNAVAILABLE',
    'Administrator sign in is temporarily unavailable.',
    503,
  );
const expired = () =>
  new ApiProblem('ADMIN_SESSION_EXPIRED', 'Sign in again to continue.', 401);
const rejected = () =>
  new ApiProblem('ADMIN_AUTH_REJECTED', 'Sign in could not be completed.', 401);
const accessDenied = () =>
  new ApiProblem(
    'ADMIN_ACCESS_DENIED',
    'Administrator access is required.',
    403,
  );
const tokenHeaders = (token: string) =>
  new Headers({ authorization: `Bearer ${token}` });

export function adminToken(request: Request) {
  const token = /^Bearer ([-A-Za-z0-9._%+=/]{1,512})$/.exec(
    request.headers.authorization ?? '',
  )?.[1];
  if (!token) throw expired();
  return token;
}

function bridgeConfiguration() {
  const encodedKey = process.env.ADMIN_API_SHARED_KEY ?? '';
  const key = Buffer.from(encodedKey, 'base64');
  if (key.length !== 32 || key.toString('base64') !== encodedKey) return null;
  try {
    const url = new URL(process.env.ADMIN_BASE_URL ?? '');
    const secure = ['production', 'staging'].includes(
      process.env.DEPLOYMENT_ENV ?? process.env.NODE_ENV ?? '',
    );
    if (
      url.href !== `${url.origin}/` ||
      (url.protocol !== 'https:' &&
        (secure ||
          url.protocol !== 'http:' ||
          !['localhost', '127.0.0.1'].includes(url.hostname)))
    )
      return null;
    return { key, origin: url.origin };
  } catch {
    return null;
  }
}

export function requireAdminBridge(request: Request) {
  const config = bridgeConfiguration();
  if (!config) throw unavailable();
  const supplied = request.headers['x-admin-api-key'];
  if (typeof supplied !== 'string' || !/^[A-Za-z0-9+/]{43}=$/.test(supplied))
    throw expired();
  const credential = Buffer.from(supplied, 'base64');
  if (
    !timingSafeEqual(config.key, credential) ||
    credential.toString('base64') !== supplied
  )
    throw expired();
  if (
    request.headers.cookie !== undefined ||
    request.headers.origin !== config.origin
  )
    throw new ApiProblem(
      'CSRF_REJECTED',
      'This administrator request could not be verified.',
      403,
    );
}

export function auditAdminSession(
  request: Request,
  event: 'admin_sign_in' | 'admin_sign_out',
  outcome: 'success' | 'denied',
  accountId?: string,
) {
  process.stdout.write(
    `${JSON.stringify({
      event,
      outcome,
      request_id: request.res?.getHeader('x-request-id'),
      ...(accountId && { account_id: accountId }),
    })}\n`,
  );
}

@Injectable()
export class AdminAuthService {
  private runtime?: ReturnType<typeof createSelfHostedAuth>;

  constructor(
    private readonly database: DatabaseService,
    @Inject(ADMIN_DELIVERY)
    private readonly delivery: SelfHostedDelivery | null,
  ) {}

  get ready() {
    const secret = process.env.ADMIN_AUTH_SECRET ?? '';
    return Boolean(
      this.delivery &&
      bridgeConfiguration() &&
      secret.length >= 32 &&
      ![
        this.delivery.secret,
        process.env.ADMIN_API_SHARED_KEY,
        process.env.ADMIN_SESSION_ENCRYPTION_KEY,
        process.env.AUTH_SESSION_SECRET,
        process.env.AUTH_TOKEN_ENCRYPTION_KEY,
        process.env.AUTH_PHONE_OTP_KEY,
      ].includes(secret),
    );
  }

  private auth() {
    if (!this.ready || !this.delivery) throw unavailable();
    return (this.runtime ??= createSelfHostedAuth(
      this.database.client,
      this.delivery.email,
      {
        baseURL: this.delivery.baseURL,
        secret: process.env.ADMIN_AUTH_SECRET!,
        admin: true,
      },
    ));
  }

  private async grantedAccount(identityId: string, sessionCreatedAt: Date) {
    const account = await this.database.client.appUser.findFirst({
      where: {
        status: 'ACTIVE',
        adminAccess: {
          is: { revokedAt: null, grantedAt: { lte: sessionCreatedAt } },
        },
        selfHostedIdentity: {
          is: {
            id: identityId,
            emailVerified: true,
            phoneVerifiedAt: { not: null },
            phoneE164: { not: null },
          },
        },
      },
      select: {
        id: true,
        fullName: true,
        emailNormalized: true,
        phoneE164: true,
        selfHostedIdentity: { select: { email: true, phoneE164: true } },
      },
    });
    if (
      !account ||
      account.emailNormalized !== account.selfHostedIdentity?.email ||
      account.phoneE164 !== account.selfHostedIdentity.phoneE164
    )
      throw accessDenied();
    return {
      id: account.id,
      fullName: account.fullName,
      email: account.emailNormalized,
      permissions: ['dashboard:read'],
    };
  }

  private async session(token: string) {
    const auth = await this.auth();
    const value = await auth.api.getSession({ headers: tokenHeaders(token) });
    if (!value?.session.id.startsWith(adminSessionPrefix)) throw expired();
    return value;
  }

  async me(token: string) {
    const { user, session } = await this.session(token);
    return this.grantedAccount(user.id, session.createdAt);
  }

  async login(email: string, password: string) {
    const auth = await this.auth();
    let token: string | null;
    try {
      const result = await auth.api.signInEmail({
        body: { email: email.toLowerCase(), password, rememberMe: true },
        returnHeaders: true,
      });
      token = result.headers.get('set-auth-token');
    } catch (error) {
      if (
        [
          'BAD_REQUEST',
          'UNAUTHORIZED',
          'FORBIDDEN',
          'UNPROCESSABLE_ENTITY',
        ].includes((error as { status?: string } | null)?.status ?? '')
      )
        throw rejected();
      throw unavailable();
    }
    if (!token) throw unavailable();
    const { user, session } = await this.session(token);
    try {
      const account = await this.grantedAccount(user.id, session.createdAt);
      return {
        accessToken: token,
        expiresAt: session.expiresAt.toISOString(),
        accountId: account.id,
      };
    } catch (error) {
      await this.revokeSession(session.id);
      if (error instanceof ApiProblem && [401, 403].includes(error.getStatus()))
        throw rejected();
      throw error;
    }
  }

  async logout(token: string) {
    const { session } = await this.session(token);
    await this.revokeSession(session.id);
  }

  private async revokeSession(id: string) {
    // Confirm deletion in the authoritative store so a database failure
    // cannot be reported as successful logout.
    await this.database.client.selfHostedSession.deleteMany({ where: { id } });
  }
}
