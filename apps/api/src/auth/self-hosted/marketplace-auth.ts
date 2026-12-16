import { Inject, Injectable } from '@nestjs/common';
import { DatabaseService } from '../../database/database.module';
import { ApiProblem } from '../../common/api-problem';
import { Prisma } from '../../generated/prisma/client';
import { authUnavailable } from '../auth.config';
import type { Principal } from '../auth.guards';
import type { RegisterDto } from '../auth.dto';
import { liveDelivery, type SelfHostedDelivery } from './live-delivery';
import {
  adminSessionPrefix,
  createSelfHostedAuth,
  type SelfHostedAuth,
  nativeSessionPrefix,
} from './self-hosted-auth';
import { SelfHostedIdentity } from './self-hosted-identity';
import { createHmac } from 'node:crypto';

export const SELF_HOSTED_DELIVERY = Symbol('SELF_HOSTED_DELIVERY');
export const marketplaceDelivery = {
  provide: SELF_HOSTED_DELIVERY,
  useFactory: () => liveDelivery('marketplace'),
};

const issuer = 'urn:assam-tea-mandi:marketplace';
const unavailableIdentity = () =>
  new ApiProblem(
    'IDENTITY_RECONCILIATION_REQUIRED',
    'This account needs a secure identity review before it can continue.',
    409,
  );
const invalidCredentials = () =>
  new ApiProblem('AUTH_REQUIRED', 'Please sign in to continue.', 401);
// Failed sign-ins per account, across web login and native token issuance.
const attemptWindowMs = 15 * 60_000;
const maxFailedSignIns = 10;
const attemptBucket = (delivery: SelfHostedDelivery, email: string) =>
  createHmac('sha256', delivery.otpKey)
    .update(JSON.stringify(['sign-in', email.toLowerCase()]))
    .digest('hex');
const tooManyAttempts = () =>
  new ApiProblem(
    'AUTH_RATE_LIMITED',
    'Too many sign-in attempts. Wait a few minutes or reset your password.',
    429,
  );
const tokenHeaders = (token: string) =>
  new Headers({ authorization: `Bearer ${token}` });
const userInclude = {
  appUser: { include: { professionalProfile: true } },
} as const;

/**
 * `web`: the opaque browser session relays a server-held token.
 * `native`: a bearer token issued to a native client.
 * A token from one channel is never accepted on the other.
 */
export type SessionChannel = 'web' | 'native';

export type SelfHostedTokens = {
  kind: 'better-auth';
  accessToken: string;
  expiresAt: number;
  subject: string;
};

@Injectable()
export class MarketplaceAuth {
  private runtime?: ReturnType<MarketplaceAuth['initialize']>;

  constructor(
    private readonly db: DatabaseService,
    @Inject(SELF_HOSTED_DELIVERY)
    private readonly delivery: SelfHostedDelivery | null,
  ) {}

  get ready() {
    return this.delivery !== null;
  }

  get phoneReady() {
    return this.ready && Boolean(this.delivery?.sms);
  }

  private async initialize(delivery: SelfHostedDelivery) {
    const db = this.db.client;
    // Runs after Better Auth commits the new password.
    const onPasswordReset = async (userId: string) => {
      const user = await db.selfHostedUser.findUnique({
        where: { id: userId },
        select: { email: true },
      });
      await db.$transaction([
        // The opaque web sessions relaying this user's tokens (and their
        // sealed AuthCredential rows, by cascade).
        db.$executeRaw`DELETE FROM "WebSession" WHERE sid IN (SELECT "sessionId" FROM "AuthCredential" WHERE "providerSubject" = ${userId})`,
        // Sessions a sign-in raced into existence during the reset.
        db.selfHostedSession.deleteMany({ where: { userId } }),
        // Every other outstanding reset link for this user (their value is the user id).
        db.selfHostedVerification.deleteMany({ where: { value: userId } }),
        // A recovered account starts with a clean sign-in budget.
        db.authAttemptQuota.deleteMany({
          where: { bucket: attemptBucket(delivery, user?.email ?? '') },
        }),
      ]);
    };
    // A pending, never-verified registration keeps the first registrant's
    // password. A later sign-up for that email sends the inbox owner a reset
    // link instead, so whoever controls the inbox decides the password.
    const onExistingUnverifiedSignUp = async (email: string) => {
      // Runs only on later requests, after `auth` below is initialised.
      await auth.api
        .requestPasswordReset({ body: { email } })
        .catch(() => undefined);
    };
    const auth: SelfHostedAuth = await createSelfHostedAuth(
      db,
      delivery.email,
      {
        ...delivery,
        onPasswordReset,
        onExistingUnverifiedSignUp,
      },
    );
    // Same users, passwords and verification rules; only native session ids
    // differ, so bearer access can be limited to sessions issued for it.
    const nativeAuth = await createSelfHostedAuth(db, delivery.email, {
      ...delivery,
      native: true,
      onPasswordReset,
      onExistingUnverifiedSignUp,
    });
    return {
      auth,
      nativeAuth,
      identity: delivery.sms
        ? new SelfHostedIdentity(db, auth, delivery.sms, delivery.otpKey)
        : null,
    };
  }

  private client() {
    if (!this.ready || !this.delivery) authUnavailable();
    return (this.runtime ??= this.initialize(this.delivery));
  }

  private async authAction<T>(action: () => Promise<T>) {
    try {
      return await action();
    } catch (error) {
      const status = (error as { status?: string } | null)?.status;
      if (status === 'FORBIDDEN')
        throw new ApiProblem(
          'EMAIL_VERIFICATION_REQUIRED',
          'Verify your email first.',
          403,
        );
      if (
        status === 'BAD_REQUEST' ||
        status === 'UNAUTHORIZED' ||
        status === 'UNPROCESSABLE_ENTITY'
      )
        throw new ApiProblem(
          'AUTH_REJECTED',
          'Those details could not be confirmed.',
          400,
        );
      throw new ApiProblem(
        'AUTH_PROVIDER_UNAVAILABLE',
        'Account services are temporarily unavailable.',
        503,
      );
    }
  }

  async signUp(input: RegisterDto) {
    const { auth } = await this.client();
    if (
      this.delivery?.emailOnlyRecipient &&
      input.email.toLowerCase() !== this.delivery.emailOnlyRecipient
    )
      return;
    await this.authAction(() =>
      auth.api.signUpEmail({
        body: {
          name: input.fullName,
          email: input.email.toLowerCase(),
          password: input.password,
        },
      }),
    );
  }

  async signIn(
    email: string,
    password: string,
    channel: SessionChannel = 'web',
  ): Promise<SelfHostedTokens> {
    const runtime = await this.client();
    const auth = channel === 'native' ? runtime.nativeAuth : runtime.auth;
    if (
      this.delivery?.emailOnlyRecipient &&
      email !== this.delivery.emailOnlyRecipient
    )
      throw invalidCredentials();
    const db = this.db.client;
    const bucket = attemptBucket(this.delivery!, email);
    // Reserve one attempt atomically before checking the password, so
    // concurrent attempts can never exceed the allowance. Counted for unknown
    // addresses too, so the limit reveals nothing. Success clears the bucket;
    // a provider failure (not a wrong password) returns the reservation.
    const now = new Date();
    const windowStart = new Date(now.getTime() - attemptWindowMs);
    const reserved = await db.$executeRaw`
      INSERT INTO "AuthAttemptQuota" ("bucket", "windowStart", "failures", "updatedAt")
      VALUES (${bucket}, ${now}, 1, ${now})
      ON CONFLICT ("bucket") DO UPDATE
      SET "failures" = CASE WHEN "AuthAttemptQuota"."windowStart" <= ${windowStart}
                            THEN 1 ELSE "AuthAttemptQuota"."failures" + 1 END,
          "windowStart" = CASE WHEN "AuthAttemptQuota"."windowStart" <= ${windowStart}
                               THEN ${now} ELSE "AuthAttemptQuota"."windowStart" END,
          "updatedAt" = ${now}
      WHERE "AuthAttemptQuota"."windowStart" <= ${windowStart}
         OR "AuthAttemptQuota"."failures" < ${maxFailedSignIns}
    `;
    if (reserved !== 1) throw tooManyAttempts();
    // Only a wrong-password verdict keeps the reserved attempt; any other
    // failure after the reservation (storage, session lookup) gives it back.
    let passwordRejected = false;
    try {
      const credential = () =>
        db.selfHostedAccount.findFirst({
          where: {
            providerId: 'credential',
            user: { email: email.toLowerCase() },
          },
          select: { updatedAt: true },
        });
      const before = await credential();
      const reply = await this.authAction(() =>
        auth.api.signInEmail({
          body: { email, password },
          returnHeaders: true,
        }),
      ).catch((error: unknown) => {
        if (error instanceof ApiProblem && error.code === 'AUTH_REJECTED')
          passwordRejected = true;
        throw error;
      });
      const token = reply.headers.get('set-auth-token');
      if (!token) throw invalidCredentials();
      const session = await auth.api.getSession({
        headers: tokenHeaders(token),
      });
      if (
        !session ||
        session.session.id.startsWith(adminSessionPrefix) ||
        session.user.id !== reply.response.user.id
      )
        throw invalidCredentials();
      // A password reset that committed while this sign-in was checking the old
      // password must not leave this new session alive.
      const after = await credential();
      if (before?.updatedAt.getTime() !== after?.updatedAt.getTime()) {
        await db.selfHostedSession.deleteMany({
          where: { id: session.session.id },
        });
        throw invalidCredentials();
      }
      await db.authAttemptQuota.deleteMany({ where: { bucket } });
      return {
        kind: 'better-auth',
        accessToken: token,
        subject: session.user.id,
        expiresAt: Math.floor(session.session.expiresAt.getTime() / 1000),
      };
    } catch (error) {
      if (!passwordRejected)
        await db.$executeRaw`
          UPDATE "AuthAttemptQuota"
          SET "failures" = GREATEST("failures" - 1, 0)
          WHERE "bucket" = ${bucket} AND "windowStart" <= ${now}
        `.catch(() => undefined);
      throw error;
    }
  }

  async signOut(token: string) {
    const { auth } = await this.client();
    await this.authAction(() =>
      auth.api.signOut({ headers: tokenHeaders(token) }),
    );
  }

  /** Revokes a native device session, whatever the account's status. */
  async revokeNative(token: string) {
    const { auth } = await this.client();
    const session = await auth.api.getSession({ headers: tokenHeaders(token) });
    if (!session?.session.id.startsWith(nativeSessionPrefix))
      throw invalidCredentials();
    await this.authAction(() =>
      auth.api.signOut({ headers: tokenHeaders(token) }),
    );
  }

  async resendEmail(email: string) {
    const { auth } = await this.client();
    if (
      this.delivery?.emailOnlyRecipient &&
      email.toLowerCase() !== this.delivery.emailOnlyRecipient
    )
      return;
    await this.authAction(() =>
      auth.api.sendVerificationEmail({ body: { email: email.toLowerCase() } }),
    );
  }

  async confirmEmail(token: string) {
    const { auth } = await this.client();
    await this.authAction(() => auth.api.verifyEmail({ query: { token } }));
  }

  async requestRecovery(email: string) {
    const { auth } = await this.client();
    if (
      this.delivery?.emailOnlyRecipient &&
      email.toLowerCase() !== this.delivery.emailOnlyRecipient
    )
      return;
    await this.authAction(() =>
      auth.api.requestPasswordReset({ body: { email: email.toLowerCase() } }),
    );
  }

  async resetPassword(token: string, newPassword: string) {
    const { auth } = await this.client();
    await this.authAction(() =>
      auth.api.resetPassword({ body: { token, newPassword } }),
    );
  }

  async requestPhone(token: string, phone: string) {
    const { identity } = await this.client();
    if (!identity) authUnavailable();
    const principal = await this.principal(token);
    const db = this.db.client;
    const legacy = await db.appUser.findUnique({
      where: { emailNormalized: principal.user.email! },
    });
    if (
      legacy &&
      (legacy.id !== principal.linkedAccountId || legacy.phoneE164 !== phone)
    )
      throw unavailableIdentity();
    await identity.requestPhone(token, phone);
  }

  async verifyPhone(token: string, phone: string, code: string) {
    const { identity } = await this.client();
    if (!identity) authUnavailable();
    await identity.verifyPhone(token, phone, code);
    return this.principal(token, undefined, true);
  }

  /**
   * Resolves a Better Auth session to a request principal. Pass `channel` for
   * credentials presented by a client; internal re-checks of an already
   * authenticated principal's own token omit it.
   */
  async principal(
    token: string,
    expectedSubject?: string,
    provision = false,
    channel?: SessionChannel,
  ): Promise<Principal> {
    const { auth } = await this.client();
    const session = await auth.api.getSession({ headers: tokenHeaders(token) });
    const native = session?.session.id.startsWith(nativeSessionPrefix);
    if (
      !session ||
      session.session.id.startsWith(adminSessionPrefix) ||
      (channel === 'native' && !native) ||
      (channel === 'web' && native) ||
      (expectedSubject && session.user.id !== expectedSubject)
    )
      throw invalidCredentials();
    const db = this.db.client;
    let user = await db.selfHostedUser.findUniqueOrThrow({
      where: { id: session.user.id },
      include: userInclude,
    });
    if (!user.emailVerified)
      throw new ApiProblem(
        'EMAIL_VERIFICATION_REQUIRED',
        'Verify your email first.',
        403,
      );
    if (provision && user.phoneVerifiedAt && !user.appUserId) {
      await this.provisionAccount(user.id, session.session.id);
      user = await db.selfHostedUser.findUniqueOrThrow({
        where: { id: user.id },
        include: userInclude,
      });
    }
    const linked = user.appUser;
    if (linked?.status && linked.status !== 'ACTIVE')
      throw new ApiProblem(
        'ACCOUNT_RESTRICTED',
        'This account is restricted.',
        403,
      );
    if (
      linked &&
      (linked.emailNormalized !== user.email ||
        (user.phoneE164 && linked.phoneE164 !== user.phoneE164))
    )
      throw unavailableIdentity();
    return {
      selfHosted: true,
      linkedAccountId: linked?.id,
      issuer: linked?.issuer ?? issuer,
      accessToken: token,
      account: linked && user.phoneVerifiedAt && user.phoneE164 ? linked : null,
      user: {
        id: linked?.providerSubject ?? user.id,
        email: user.email,
        email_confirmed_at: (
          linked?.emailVerifiedAt ?? user.createdAt
        ).toISOString(),
        phone: user.phoneE164 ?? undefined,
        phone_confirmed_at: user.phoneVerifiedAt?.toISOString(),
        user_metadata: { full_name: user.name },
      },
    };
  }

  private async provisionAccount(id: string, sessionId: string) {
    try {
      await this.db.client.$transaction(async (tx) => {
        const live = await tx.$queryRaw<{ id: string }[]>`
          SELECT id FROM "SelfHostedSession"
          WHERE id = ${sessionId} AND "userId" = ${id} AND "expiresAt" > clock_timestamp()
          FOR SHARE
        `;
        if (!live.length) throw invalidCredentials();
        await tx.$queryRaw`SELECT id FROM "SelfHostedUser" WHERE id = ${id} FOR UPDATE`;
        const user = await tx.selfHostedUser.findUniqueOrThrow({
          where: { id },
        });
        if (user.appUserId) return;
        if (!user.emailVerified || !user.phoneVerifiedAt || !user.phoneE164)
          throw unavailableIdentity();
        const existing = await tx.appUser.findFirst({
          where: {
            OR: [
              { emailNormalized: user.email },
              { phoneE164: user.phoneE164 },
            ],
          },
          select: { id: true },
        });
        if (existing) throw unavailableIdentity();
        const account = await tx.appUser.create({
          data: {
            issuer,
            providerSubject: id,
            fullName: user.name,
            emailNormalized: user.email,
            phoneE164: user.phoneE164,
            emailVerifiedAt: user.phoneVerifiedAt,
            phoneVerifiedAt: user.phoneVerifiedAt,
          },
        });
        await tx.selfHostedUser.update({
          where: { id },
          data: { appUserId: account.id },
        });
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      )
        throw unavailableIdentity();
      throw error;
    }
  }
}
