import { notify } from '../../account/notifications';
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
import { createHmac, randomBytes } from 'node:crypto';
import { jwtVerify } from 'jose';
import type { SecurityNotice } from './delivery';
import { emailChangeLinkPath } from './smtp-email';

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

// A well-formed scrypt hash that matches no password: keeps the comparison
// cost the same when an address has no stored credential.
const unusableHash = '00000000000000000000000000000000:' + '0'.repeat(128);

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
        select: { email: true, appUserId: true },
      });
      await db.$transaction([
        // A pending email change dies with the password it was requested
        // under, so recovering an account also undoes a hijacker's change.
        // (An unlinked identity has none; never let a missing id widen the filter.)
        ...(user?.appUserId
          ? [
              db.emailChangeRequest.updateMany({
                where: { userId: user.appUserId, status: 'PENDING' },
                data: { status: 'CANCELLED', resolvedAt: new Date() },
              }),
            ]
          : []),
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
    const { bucket, now } = await this.reserveAttempt(email);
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
      // A password reset or change that committed, or is still committing,
      // while this sign-in was checking the old password must not leave this
      // new session alive. FOR SHARE waits for an in-flight change (which
      // holds the credential row FOR UPDATE) instead of reading around it
      // (S82 checkpoint 1, finding 3).
      const [after] = await db.$queryRaw<{ updatedAt: Date }[]>`
        SELECT a."updatedAt" FROM "SelfHostedAccount" a
        JOIN "SelfHostedUser" u ON u.id = a."userId"
        WHERE a."providerId" = 'credential' AND u.email = ${email.toLowerCase()}
        FOR SHARE OF a
      `;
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
      if (!passwordRejected) await this.releaseAttempt(bucket, now);
      throw error;
    }
  }

  /**
   * Reserves one password attempt for this account (HMAC of the email)
   * atomically, before any password is checked. Shared by sign-in, password
   * change and re-authentication, so the 10-per-15-minute budget covers every
   * place a password is tried. Unknown addresses are counted the same way.
   */
  async reserveAttempt(email: string) {
    await this.client();
    const bucket = attemptBucket(this.delivery!, email.toLowerCase());
    const now = new Date();
    const windowStart = new Date(now.getTime() - attemptWindowMs);
    const reserved = await this.db.client.$executeRaw`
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
    return { bucket, now };
  }

  /** Returns a reserved attempt that did not end in a wrong password. */
  async releaseAttempt(bucket: string, reservedAt: Date) {
    await this.db.client.$executeRaw`
      UPDATE "AuthAttemptQuota"
      SET "failures" = GREATEST("failures" - 1, 0)
      WHERE "bucket" = ${bucket} AND "windowStart" <= ${reservedAt}
    `.catch(() => undefined);
  }

  async clearAttempts(bucket: string) {
    await this.db.client.authAttemptQuota.deleteMany({ where: { bucket } });
  }

  /** Better Auth's own password hasher (scrypt), never a second scheme. */
  async passwords() {
    const { auth } = await this.client();
    return (await auth.$context).password;
  }

  /** The phone verification service, or null when SMS is not configured. */
  async phoneIdentity() {
    return (await this.client()).identity;
  }

  /**
   * Security notice by email after a committed change. Best effort: the
   * in-app notice is the durable record, and failures never reach the user.
   */
  sendSecurityNotice(to: string, notice: SecurityNotice) {
    const send = this.delivery?.email.sendNotice;
    if (!send) return;
    void send.call(this.delivery!.email, { to, notice }).catch(() => undefined);
  }

  /**
   * Sends the link that confirms a new sign-in address (S82), after the
   * caller's transaction commits. Background hand-off, so the response time
   * never depends on the provider; honours the email-only rehearsal recipient.
   */
  sendEmailChangeLink(to: string, token: string) {
    const delivery = this.delivery;
    if (!delivery) return;
    if (delivery.emailOnlyRecipient && to !== delivery.emailOnlyRecipient)
      return;
    const link = new URL(emailChangeLinkPath, delivery.baseURL);
    link.searchParams.set('token', token);
    setImmediate(() => {
      void delivery.email
        .sendLink({ to, link: link.href, purpose: 'change-email' })
        .catch(() =>
          console.error(
            JSON.stringify({
              event: 'auth_email_action_failed',
              purpose: 'change-email',
            }),
          ),
        );
    });
  }

  /**
   * Coarse email readiness: 'not_configured' when no live email delivery
   * exists (local, test), otherwise the transport probe's verdict.
   */
  async emailReadiness(): Promise<'ok' | 'fail' | 'not_configured'> {
    const probe = this.delivery?.email.ready;
    if (!probe) return 'not_configured';
    return (await probe.call(this.delivery!.email).catch(() => false))
      ? 'ok'
      : 'fail';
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

  /**
   * Runs `work` while holding a transaction-scoped advisory lock for one
   * identity. Email confirmation and password reset take it, so they can
   * never interleave for the same account. `work` may use other pooled
   * connections; only the lock lives in this transaction.
   */
  private async withIdentityLock<T>(userId: string, work: () => Promise<T>) {
    return this.db.client.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`identity:${userId}`}, 0))`;
        return work();
      },
      { maxWait: 10_000, timeout: 30_000 },
    );
  }

  /**
   * Called after a registration request. Returns the identity id only when
   * the stored credential is the password this request submitted for an
   * unverified address, so a browser is trusted for the account whose
   * password it chose and never for an earlier registrant's (S82 checkpoint
   * 1, finding 1). Both outcomes cost one hash comparison.
   */
  async registrationProof(email: string, password: string) {
    const { auth } = await this.client();
    const user = await this.db.client.selfHostedUser.findUnique({
      where: { email: email.toLowerCase() },
      select: {
        id: true,
        emailVerified: true,
        accounts: {
          where: { providerId: 'credential' },
          select: { password: true },
        },
      },
    });
    const hash = user?.accounts[0]?.password;
    const hasher = (await auth.$context).password;
    const matches = await hasher
      .verify({ hash: hash ?? unusableHash, password })
      .catch(() => false);
    return user && hash && !user.emailVerified && matches ? user.id : null;
  }

  /**
   * Confirms an email link (S82 fix for S81 finding A, registration
   * pre-hijack). Opening the link proves control of the inbox, not that the
   * inbox owner chose the password: anyone can register someone else's
   * address. A first verification is trusted only in a browser that
   * registered this account with its current password (registrationProof).
   * Anywhere else the registrant's password is replaced and its sessions
   * ended before the address is marked verified, all under the identity
   * lock shared with password reset, and a reset link goes to the inbox.
   */
  async confirmEmail(
    token: string,
    trustedIdentities: readonly string[] | undefined,
  ): Promise<'verified' | 'password-reset-required'> {
    const { auth } = await this.client();
    const context = await auth.$context;
    const claimed = await jwtVerify(
      token,
      new TextEncoder().encode(context.secret),
      { algorithms: ['HS256'] },
    )
      .then(({ payload }) =>
        typeof payload.email === 'string' && payload.updateTo === undefined
          ? payload.email.toLowerCase()
          : null,
      )
      .catch(() => null);
    const user = claimed
      ? await this.db.client.selfHostedUser.findUnique({
          where: { email: claimed },
          select: { id: true },
        })
      : null;
    const verify = () =>
      this.authAction(() => auth.api.verifyEmail({ query: { token } }));
    // Invalid, expired or unknown: Better Auth gives the refusal.
    if (!user) {
      await verify();
      return 'verified';
    }
    const outcome = await this.withIdentityLock(user.id, async () => {
      const current = await this.db.client.selfHostedUser.findUniqueOrThrow({
        where: { id: user.id },
        select: { emailVerified: true },
      });
      if (current.emailVerified || trustedIdentities?.includes(user.id)) {
        await verify();
        return 'verified' as const;
      }
      const unusable = await context.password.hash(
        randomBytes(32).toString('base64url'),
      );
      // Replaced and committed before the verified flag exists, so the
      // registrant's password is never usable on a verified address.
      await this.db.client.$transaction([
        this.db.client.selfHostedAccount.updateMany({
          where: { userId: user.id, providerId: 'credential' },
          data: { password: unusable },
        }),
        this.db.client
          .$executeRaw`DELETE FROM "WebSession" WHERE sid IN (SELECT "sessionId" FROM "AuthCredential" WHERE "providerSubject" = ${user.id})`,
        this.db.client.selfHostedSession.deleteMany({
          where: { userId: user.id },
        }),
      ]);
      await verify();
      return 'password-reset-required' as const;
    });
    if (outcome === 'password-reset-required')
      await this.requestRecovery(claimed!).catch(() => undefined);
    return outcome;
  }

  /**
   * Starts recovery or a verification resend after the response is sent
   * (S82 fix for S81 finding B). Provider availability is still checked
   * first, so an outage answers 503; everything that depends on whether the
   * account exists (token insert, delivery hand-off) runs afterwards, so the
   * response time no longer reveals it. No fixed delay is added.
   */
  async detachedEmailAction(kind: 'recovery' | 'resend', email: string) {
    await this.client();
    setImmediate(() => {
      const task =
        kind === 'recovery'
          ? this.requestRecovery(email)
          : this.resendEmail(email);
      task.catch(() =>
        console.error(
          JSON.stringify({ event: 'auth_email_action_failed', purpose: kind }),
        ),
      );
    });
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
    const context = await auth.$context;
    const pending = await context.internalAdapter
      .findVerificationValue(`reset-password:${token}`)
      .catch(() => null);
    const reset = () =>
      this.authAction(() =>
        auth.api.resetPassword({ body: { token, newPassword } }),
      );
    if (!pending?.value) {
      await reset();
      return;
    }
    // Under the identity lock shared with email confirmation. A used reset
    // link proves control of the inbox, so the address counts as verified
    // and a stale verification link can no longer replace this password.
    await this.withIdentityLock(pending.value, async () => {
      await reset();
      await this.db.client.selfHostedUser.updateMany({
        where: { id: pending.value, emailVerified: false },
        data: { emailVerified: true },
      });
    });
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
        await notify(tx, {
          recipientId: account.id,
          type: 'ACCOUNT_VERIFIED',
          destination: '/account',
          dedupeKey: 'account-verified',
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
