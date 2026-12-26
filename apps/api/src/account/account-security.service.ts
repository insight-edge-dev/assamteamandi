import { Injectable } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { DatabaseService } from '../database/database.module';
import { ApiProblem } from '../common/api-problem';
import { authConfig } from '../auth/auth.config';
import { TokenVault } from '../auth/token-vault';
import type { Principal } from '../auth/auth.guards';
import {
  adminSessionPrefix,
  nativeSessionPrefix,
} from '../auth/self-hosted/self-hosted-auth';
import { MarketplaceAuth } from '../auth/self-hosted/marketplace-auth';
import { authUnavailable } from '../auth/auth.config';
import { emailSchema } from '../auth/identity-policy';
import { emailChangeLifetimeMinutes } from '../auth/self-hosted/delivery';
import { Prisma } from '../generated/prisma/client';
import { notify } from './notifications';

type Tx = Prisma.TransactionClient;

export const deletionConfirmation = 'DELETE MY ACCOUNT';
/** Email-change requests one account may start in 24 hours. */
export const emailChangeDailyLimit = 5;

/** Only this digest of an email-change link token is ever stored. */
export const emailChangeTokenHash = (token: string) =>
  createHash('sha256').update(token).digest('hex');

const invalidChangeLink = () =>
  new ApiProblem(
    'EMAIL_CHANGE_LINK_INVALID',
    'This link is invalid, expired or already used. Request a new email change from your account.',
    400,
  );
const unavailableAddress = () =>
  new ApiProblem(
    'EMAIL_CHANGE_UNAVAILABLE',
    'This email address cannot be used for your account. Request a change to a different address.',
    409,
  );

const rejected = () =>
  new ApiProblem(
    'AUTH_REJECTED',
    'Your current password was not recognised.',
    400,
  );

/** The Better Auth session token inside a signed bearer value. */
const sessionToken = (accessToken: string) =>
  decodeURIComponent(accessToken).split('.')[0] ?? '';

/**
 * S82 account security. Every sensitive step re-confirms the current password
 * (counted in the same per-account attempt budget as sign-in), runs in one
 * transaction with the security event and notice, and sends the email notice
 * only after commit. Passwords are hashed by Better Auth's own hasher.
 */
@Injectable()
export class AccountSecurityService {
  constructor(
    private readonly database: DatabaseService,
    private readonly marketplace: MarketplaceAuth,
  ) {}

  private get db() {
    return this.database.client;
  }

  /** The verified account behind a request, or a 403/409 problem. */
  static account(principal: Principal) {
    if (!principal.account)
      throw new ApiProblem(
        'IDENTITY_RECONCILIATION_REQUIRED',
        'This account needs a secure identity review.',
        409,
      );
    return principal.account;
  }

  private async identity(principal: Principal) {
    const account = AccountSecurityService.account(principal);
    const user = await this.db.selfHostedUser.findUnique({
      where: { appUserId: account.id },
      select: { id: true, email: true },
    });
    if (!user) authUnavailable();
    return { account, user };
  }

  /** Current Better Auth session id for this request's credential. */
  private async currentSessionId(principal: Principal) {
    const row = await this.db.selfHostedSession.findUnique({
      where: { token: sessionToken(principal.accessToken) },
      select: { id: true },
    });
    if (!row)
      throw new ApiProblem(
        'SESSION_EXPIRED',
        'Your session has expired. Please sign in again.',
        401,
      );
    return row.id;
  }

  /**
   * Checks a password against the stored hash. When `tx` is given the
   * credential row is locked first, so two concurrent changes cannot both
   * pass with the same old password.
   */
  private async checkPassword(
    email: string,
    userId: string,
    password: string,
    tx?: Tx,
  ) {
    const { bucket, now } = await this.marketplace.reserveAttempt(email);
    let wrong = false;
    try {
      const db = tx ?? this.db;
      if (tx)
        await tx.$queryRaw`SELECT id FROM "SelfHostedAccount" WHERE "userId" = ${userId} AND "providerId" = 'credential' FOR UPDATE`;
      const credential = await db.selfHostedAccount.findFirst({
        where: { userId, providerId: 'credential' },
        select: { id: true, password: true },
      });
      const hasher = await this.marketplace.passwords();
      const ok =
        !!credential?.password &&
        (await hasher.verify({ hash: credential.password, password }));
      if (!ok) {
        wrong = true;
        throw rejected();
      }
      await this.marketplace.clearAttempts(bucket);
      return credential!;
    } catch (error) {
      if (!wrong) await this.marketplace.releaseAttempt(bucket, now);
      throw error;
    }
  }

  /** Recent authentication for sensitive actions: the current password. */
  async confirmPassword(principal: Principal, password: string) {
    const { user } = await this.identity(principal);
    await this.checkPassword(user.email, user.id, password);
  }

  private async revokeOthers(
    tx: Tx,
    userId: string,
    keepSessionId?: string,
    { includeAdmin = false } = {},
  ) {
    const webSids = await this.webSessions(tx, userId);
    const sessions = await tx.selfHostedSession.findMany({
      where: {
        userId,
        ...(!includeAdmin && {
          NOT: { id: { startsWith: adminSessionPrefix } },
        }),
      },
      select: { id: true, token: true },
    });
    const removed = sessions.filter((session) => session.id !== keepSessionId);
    if (!removed.length) return 0;
    await tx.selfHostedSession.deleteMany({
      where: { id: { in: removed.map((session) => session.id) } },
    });
    const tokens = new Set(removed.map((session) => session.token));
    const sids = webSids
      .filter((web) => tokens.has(web.token))
      .map((web) => web.sid);
    if (sids.length)
      await tx.webSession.deleteMany({ where: { sid: { in: sids } } });
    return removed.length;
  }

  /** Ends this identity's Admin sessions (bearer only, no web relay). */
  private async revokeAdminSessions(tx: Tx, userId: string) {
    const { count } = await tx.selfHostedSession.deleteMany({
      where: { userId, id: { startsWith: adminSessionPrefix } },
    });
    return count;
  }

  /** Browser sessions relaying this user's Better Auth sessions. */
  private async webSessions(
    db: Tx | DatabaseService['client'],
    userId: string,
  ) {
    const rows = await db.authCredential.findMany({
      where: { providerSubject: userId },
      select: {
        sessionId: true,
        encryptedTokens: true,
        authenticatedAt: true,
        expiresAt: true,
        session: { select: { expire: true } },
      },
    });
    const vault = new TokenVault(authConfig().encryptionKey);
    return rows.flatMap((row) => {
      try {
        const tokens = JSON.parse(
          vault.open(row.encryptedTokens, row.sessionId),
        ) as { accessToken?: unknown };
        if (typeof tokens.accessToken !== 'string') return [];
        return [
          {
            sid: row.sessionId,
            token: sessionToken(tokens.accessToken),
            authenticatedAt: row.authenticatedAt,
            expiresAt: row.expiresAt,
            idleExpire: row.session.expire,
          },
        ];
      } catch {
        return [];
      }
    });
  }

  async changePassword(
    principal: Principal,
    input: {
      currentPassword: string;
      newPassword: string;
      signOutOtherSessions: boolean;
    },
  ) {
    if (input.currentPassword === input.newPassword)
      throw new ApiProblem(
        'PASSWORD_UNCHANGED',
        'Choose a new password that differs from the current one.',
        422,
      );
    const { account, user } = await this.identity(principal);
    const current = await this.currentSessionId(principal);
    const hasher = await this.marketplace.passwords();
    // Hash outside the lock; scrypt is deliberately slow.
    const hash = await hasher.hash(input.newPassword);
    const signedOut = await this.db.$transaction(async (tx) => {
      const credential = await this.checkPassword(
        user.email,
        user.id,
        input.currentPassword,
        tx,
      );
      await tx.selfHostedAccount.update({
        where: { id: credential.id },
        data: { password: hash },
      });
      // Outstanding reset links would let an old inbox reset undo this.
      await tx.selfHostedVerification.deleteMany({ where: { value: user.id } });
      // A phone-change code requested under the old password dies with it
      // (S82 checkpoint 1, finding 7).
      await tx.selfHostedPhoneChallenge.deleteMany({
        where: { userId: user.id },
      });
      // So does an email change requested under it.
      await this.cancelPendingEmailChange(tx, account.id);
      // Admin sessions opened with the old password always end (S82
      // security review): an administrator whose password leaked must not
      // keep Admin access after changing it. Buyer sessions follow the choice.
      const count = input.signOutOtherSessions
        ? await this.revokeOthers(tx, user.id, current, { includeAdmin: true })
        : await this.revokeAdminSessions(tx, user.id);
      await tx.accountSecurityEvent.create({
        data: { userId: account.id, type: 'PASSWORD_CHANGED' },
      });
      if (count)
        await tx.accountSecurityEvent.create({
          data: { userId: account.id, type: 'OTHER_SESSIONS_REVOKED' },
        });
      await notify(tx, {
        recipientId: account.id,
        type: 'PASSWORD_CHANGED',
        destination: '/account/security',
      });
      return count;
    });
    this.marketplace.sendSecurityNotice(user.email, 'password-changed');
    return {
      ok: true,
      message: signedOut
        ? `Password changed. ${signedOut} other session${signedOut === 1 ? ' was' : 's were'} signed out.`
        : 'Password changed.',
    };
  }

  private cancelPendingEmailChange(tx: Tx, accountId: string) {
    return tx.emailChangeRequest.updateMany({
      where: { userId: accountId, status: 'PENDING' },
      data: { status: 'CANCELLED', resolvedAt: new Date() },
    });
  }

  /**
   * Starts a sign-in email change (S82). The current address stays in use;
   * the new one takes over only when the link sent to it is opened
   * (confirmEmailChange). A new request supersedes any pending one. Whether
   * the new address already belongs to an account never changes the
   * response: a taken address gets a request that can never be confirmed,
   * and no link is sent to it.
   */
  async requestEmailChange(
    principal: Principal,
    input: { currentPassword: string; newEmail: string },
  ) {
    const parsed = emailSchema.safeParse(input.newEmail);
    if (!parsed.success)
      throw new ApiProblem(
        'EMAIL_INVALID',
        'Enter a valid email address.',
        422,
      );
    const newEmail = parsed.data;
    const { account, user } = await this.identity(principal);
    if (newEmail === user.email)
      throw new ApiProblem(
        'EMAIL_UNCHANGED',
        'This is already your sign-in email.',
        422,
      );
    const current = await this.currentSessionId(principal);
    await this.confirmPassword(principal, input.currentPassword);
    const token = randomBytes(32).toString('base64url');
    const now = new Date();
    const deliverable = await this.db.$transaction(async (tx) => {
      const live = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM "AppUser" WHERE id = ${account.id}::uuid AND status = 'ACTIVE' FOR UPDATE
      `;
      if (!live.length)
        throw new ApiProblem(
          'ACCOUNT_RESTRICTED',
          'This account is restricted.',
          403,
        );
      const recent = await tx.emailChangeRequest.count({
        where: {
          userId: account.id,
          createdAt: { gt: new Date(now.getTime() - 24 * 3600_000) },
        },
      });
      if (recent >= emailChangeDailyLimit)
        throw new ApiProblem(
          'EMAIL_CHANGE_RATE_LIMITED',
          'Too many email change requests today. Try again tomorrow.',
          429,
        );
      const [identities, accounts] = await Promise.all([
        tx.selfHostedUser.count({ where: { email: newEmail } }),
        tx.appUser.count({ where: { emailNormalized: newEmail } }),
      ]);
      await tx.emailChangeRequest.updateMany({
        where: { userId: account.id, status: 'PENDING' },
        data: { status: 'SUPERSEDED', resolvedAt: now },
      });
      await tx.emailChangeRequest.create({
        data: {
          userId: account.id,
          newEmailNormalized: newEmail,
          tokenHash: emailChangeTokenHash(token),
          requestedSessionId: current,
          expiresAt: new Date(
            now.getTime() + emailChangeLifetimeMinutes * 60_000,
          ),
        },
      });
      await tx.accountSecurityEvent.create({
        data: { userId: account.id, type: 'EMAIL_CHANGE_REQUESTED' },
      });
      return identities === 0 && accounts === 0;
    });
    if (deliverable) this.marketplace.sendEmailChangeLink(newEmail, token);
    this.marketplace.sendSecurityNotice(user.email, 'email-change-requested');
    return {
      ok: true,
      message: `If ${newEmail} can be used for an account, a confirmation link is on its way to it. It expires in ${emailChangeLifetimeMinutes} minutes. Your current email stays in use until you confirm.`,
    };
  }

  async cancelEmailChange(principal: Principal) {
    const { account } = await this.identity(principal);
    const { count } = await this.db.$transaction((tx) =>
      this.cancelPendingEmailChange(tx, account.id),
    );
    return {
      ok: true,
      message: count
        ? 'The pending email change was cancelled.'
        : 'No email change was pending.',
    };
  }

  /**
   * Completes an email change from the link sent to the new address. Needs
   * no session: opening the link proves control of the new inbox, and the
   * request itself was made after password re-confirmation. One transaction,
   * under the identity lock shared with email confirmation and password
   * reset, moves the address in both identity records, so they never
   * disagree. The account id, ownership, admin access, saved items and
   * contact history are keyed by id and stay as they are. Outstanding reset
   * links (sent to the old inbox) and every other session end; the session
   * that asked for the change stays signed in.
   */
  async confirmEmailChange(token: string) {
    const found = await this.db.emailChangeRequest.findUnique({
      where: { tokenHash: emailChangeTokenHash(token) },
      select: {
        id: true,
        userId: true,
        user: { select: { selfHostedIdentity: { select: { id: true } } } },
      },
    });
    const identityId = found?.user.selfHostedIdentity?.id;
    if (!found || !identityId) throw invalidChangeLink();
    const attempt = () =>
      this.db.$transaction(
        async (tx) => {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`identity:${identityId}`}, 0))`;
          const [request] = await tx.$queryRaw<
            {
              status: string;
              expiresAt: Date;
              newEmailNormalized: string;
              requestedSessionId: string | null;
            }[]
          >`
            SELECT status, "expiresAt", "newEmailNormalized", "requestedSessionId"
            FROM "EmailChangeRequest" WHERE id = ${found.id}::uuid FOR UPDATE
          `;
          const now = new Date();
          if (request?.status !== 'PENDING' || request.expiresAt <= now)
            return { outcome: 'invalid' as const };
          const [person] = await tx.$queryRaw<
            { status: string; emailNormalized: string }[]
          >`SELECT status, "emailNormalized" FROM "AppUser" WHERE id = ${found.userId}::uuid FOR UPDATE`;
          const [identity] = await tx.$queryRaw<{ email: string }[]>`
            SELECT email FROM "SelfHostedUser" WHERE id = ${identityId} FOR UPDATE
          `;
          const close = (status: 'CANCELLED') =>
            tx.emailChangeRequest.update({
              where: { id: found.id },
              data: { status, resolvedAt: now },
            });
          if (
            person?.status !== 'ACTIVE' ||
            !identity ||
            person.emailNormalized !== identity.email
          ) {
            await close('CANCELLED');
            return { outcome: 'invalid' as const };
          }
          const newEmail = request.newEmailNormalized;
          const [identities, accounts] = await Promise.all([
            tx.selfHostedUser.count({ where: { email: newEmail } }),
            tx.appUser.count({ where: { emailNormalized: newEmail } }),
          ]);
          if (identities || accounts) {
            await close('CANCELLED');
            return { outcome: 'unavailable' as const };
          }
          await tx.selfHostedUser.update({
            where: { id: identityId },
            data: { email: newEmail, emailVerified: true },
          });
          await tx.appUser.update({
            where: { id: found.userId },
            data: { emailNormalized: newEmail, emailVerifiedAt: now },
          });
          await tx.emailChangeRequest.update({
            where: { id: found.id },
            data: { status: 'COMPLETED', resolvedAt: now },
          });
          // Reset links went to the old inbox; they must not outlive it.
          await tx.selfHostedVerification.deleteMany({
            where: { value: identityId },
          });
          const keep = request.requestedSessionId ?? undefined;
          const signedOut = await this.revokeOthers(tx, identityId, keep, {
            includeAdmin: true,
          });
          await tx.accountSecurityEvent.create({
            data: { userId: found.userId, type: 'EMAIL_CHANGED' },
          });
          if (signedOut)
            await tx.accountSecurityEvent.create({
              data: { userId: found.userId, type: 'OTHER_SESSIONS_REVOKED' },
            });
          await notify(tx, {
            recipientId: found.userId,
            type: 'EMAIL_CHANGED',
            destination: '/account/security',
          });
          return { outcome: 'changed' as const, previous: identity.email };
        },
        { maxWait: 10_000, timeout: 30_000 },
      );
    let result: Awaited<ReturnType<typeof attempt>>;
    try {
      result = await attempt();
    } catch (error) {
      // Another account took the address between the check and the write.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        await this.db.emailChangeRequest.updateMany({
          where: { id: found.id, status: 'PENDING' },
          data: { status: 'CANCELLED', resolvedAt: new Date() },
        });
        throw unavailableAddress();
      }
      throw error;
    }
    if (result.outcome === 'invalid') throw invalidChangeLink();
    if (result.outcome === 'unavailable') throw unavailableAddress();
    this.marketplace.sendSecurityNotice(result.previous, 'email-changed');
    return {
      ok: true,
      message: 'Email address changed. Use it the next time you sign in.',
    };
  }

  async requestPhoneChange(
    principal: Principal,
    input: { currentPassword: string; phone: string },
  ) {
    const identity = await this.marketplace.phoneIdentity();
    if (!identity) authUnavailable();
    await this.confirmPassword(principal, input.currentPassword);
    await identity.requestPhoneChange(principal.accessToken, input.phone);
    return {
      ok: true,
      message:
        'A code was sent to the new number. Your current number stays active until you confirm it.',
    };
  }

  async verifyPhoneChange(
    principal: Principal,
    input: { phone: string; code: string },
  ) {
    const identity = await this.marketplace.phoneIdentity();
    if (!identity) authUnavailable();
    const { user } = await this.identity(principal);
    await identity.verifyPhoneChange(
      principal.accessToken,
      input.phone,
      input.code,
      async (tx, appUserId) => {
        await tx.accountSecurityEvent.create({
          data: { userId: appUserId, type: 'PHONE_CHANGED' },
        });
        await notify(tx, {
          recipientId: appUserId,
          type: 'PHONE_CHANGED',
          destination: '/account/security',
        });
      },
    );
    this.marketplace.sendSecurityNotice(user.email, 'phone-changed');
    return { ok: true, message: 'Phone number changed.' };
  }

  async overview(principal: Principal) {
    const { account, user } = await this.identity(principal);
    const current = await this.currentSessionId(principal);
    const now = new Date();
    const [sessions, web, events, pending] = await Promise.all([
      this.db.selfHostedSession.findMany({
        where: {
          userId: user.id,
          expiresAt: { gt: now },
          NOT: { id: { startsWith: adminSessionPrefix } },
        },
        orderBy: [{ createdAt: 'desc' }],
        select: { id: true, token: true, createdAt: true, expiresAt: true },
      }),
      this.webSessions(this.db, user.id),
      this.db.accountSecurityEvent.findMany({
        where: { userId: account.id },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 10,
        select: { type: true, createdAt: true },
      }),
      this.db.emailChangeRequest.findFirst({
        where: {
          userId: account.id,
          status: 'PENDING',
          expiresAt: { gt: now },
        },
        select: { newEmailNormalized: true, expiresAt: true },
      }),
    ]);
    const byToken = new Map(web.map((item) => [item.token, item]));
    const idleMs = authConfig().idleMs;
    const items = sessions.flatMap((session) => {
      const native = session.id.startsWith(nativeSessionPrefix);
      const browser = byToken.get(session.token);
      // A browser session whose cookie session has ended cannot be used again.
      if (
        !native &&
        (!browser || browser.idleExpire <= now || browser.expiresAt <= now)
      )
        return [];
      const expiresAt = browser
        ? new Date(
            Math.min(
              session.expiresAt.getTime(),
              browser.expiresAt.getTime(),
              browser.idleExpire.getTime(),
            ),
          )
        : session.expiresAt;
      return [
        {
          id: session.id,
          kind: native ? ('app' as const) : ('browser' as const),
          current: session.id === current,
          createdAt: session.createdAt.toISOString(),
          // The browser session's idle deadline moves with each request, so
          // it gives the last request time; app sessions do not record one.
          lastActiveAt: browser
            ? new Date(browser.idleExpire.getTime() - idleMs).toISOString()
            : null,
          expiresAt: expiresAt.toISOString(),
        },
      ];
    });
    return {
      emailVerified: true,
      phoneVerified: Boolean(account.phoneVerifiedAt),
      passwordSet: true,
      emailChange: 'available' as const,
      pendingEmailChange: pending
        ? {
            email: pending.newEmailNormalized,
            expiresAt: pending.expiresAt.toISOString(),
          }
        : null,
      sessions: items,
      events: events.map((event) => ({
        type: event.type,
        createdAt: event.createdAt.toISOString(),
      })),
    };
  }

  async revokeSession(principal: Principal, id: string) {
    const { account, user } = await this.identity(principal);
    const current = await this.currentSessionId(principal);
    if (id === current)
      throw new ApiProblem(
        'CURRENT_SESSION',
        'Use Sign out to end the session you are using.',
        409,
      );
    await this.db.$transaction(async (tx) => {
      const session = await tx.selfHostedSession.findFirst({
        where: {
          id,
          userId: user.id,
          NOT: { id: { startsWith: adminSessionPrefix } },
        },
        select: { id: true, token: true },
      });
      // Another account's session is indistinguishable from a missing one.
      if (!session)
        throw new ApiProblem(
          'SESSION_NOT_FOUND',
          'This session has already ended.',
          404,
        );
      const web = (await this.webSessions(tx, user.id)).filter(
        (item) => item.token === session.token,
      );
      await tx.selfHostedSession.delete({ where: { id: session.id } });
      if (web.length)
        await tx.webSession.deleteMany({
          where: { sid: { in: web.map((item) => item.sid) } },
        });
      await tx.accountSecurityEvent.create({
        data: { userId: account.id, type: 'SESSION_REVOKED' },
      });
      await notify(tx, {
        recipientId: account.id,
        type: 'SESSIONS_REVOKED',
        destination: '/account/security',
      });
    });
    return { ok: true, message: 'That session was signed out.' };
  }

  async revokeOtherSessions(principal: Principal) {
    const { account, user } = await this.identity(principal);
    const current = await this.currentSessionId(principal);
    const count = await this.db.$transaction(async (tx) => {
      const removed = await this.revokeOthers(tx, user.id, current);
      if (removed) {
        await tx.accountSecurityEvent.create({
          data: { userId: account.id, type: 'OTHER_SESSIONS_REVOKED' },
        });
        await notify(tx, {
          recipientId: account.id,
          type: 'SESSIONS_REVOKED',
          destination: '/account/security',
        });
      }
      return removed;
    });
    return {
      ok: true,
      message: count
        ? `${count} other session${count === 1 ? ' was' : 's were'} signed out.`
        : 'No other sessions were active.',
    };
  }

  async deletionStatus(principal: Principal) {
    const account = AccountSecurityService.account(principal);
    const [owned, admin] = await Promise.all([
      this.db.organizationMembership.count({
        where: { userId: account.id },
      }),
      this.db.adminAccess.count({
        where: { userId: account.id, revokedAt: null },
      }),
    ]);
    return {
      eligible: owned === 0 && admin === 0,
      blockers: [
        ...(owned ? (['ORGANIZATION_MEMBERSHIP'] as const) : []),
        ...(admin ? (['ADMIN_ACCESS'] as const) : []),
      ],
      confirmation: deletionConfirmation,
    };
  }

  /**
   * Records a deletion request and ends access. Not an immediate erasure:
   * final removal of personal data waits for the owner's retention decision
   * (docs/96). Business memberships and administrator access block the request
   * so no organization is orphaned and no audit trail loses its actor.
   */
  async requestDeletion(
    principal: Principal,
    input: { currentPassword: string; confirmation: string },
  ) {
    if (input.confirmation !== deletionConfirmation)
      throw new ApiProblem(
        'DELETION_CONFIRMATION_REQUIRED',
        `Type ${deletionConfirmation} to confirm.`,
        422,
      );
    const { account, user } = await this.identity(principal);
    await this.confirmPassword(principal, input.currentPassword);
    await this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "AppUser" WHERE id = ${account.id}::uuid FOR UPDATE`;
      const [memberships, admin, existing] = await Promise.all([
        tx.organizationMembership.count({ where: { userId: account.id } }),
        tx.adminAccess.count({
          where: { userId: account.id, revokedAt: null },
        }),
        tx.accountDeletionRequest.findUnique({
          where: { userId: account.id },
        }),
      ]);
      if (memberships)
        throw new ApiProblem(
          'ACCOUNT_HAS_ORGANIZATION',
          'This account belongs to a business in Manufacturer Studio. Contact platform support to transfer or close the business first.',
          409,
        );
      if (admin)
        throw new ApiProblem(
          'ACCOUNT_HAS_ADMIN_ACCESS',
          'Administrator access must be revoked before this account can be deleted.',
          409,
        );
      // One request per account: an open one is never duplicated; a
      // rejected or cancelled one is reopened with its history kept.
      if (existing && !['REJECTED', 'CANCELLED'].includes(existing.status))
        return;
      const now = new Date();
      const request = existing
        ? await tx.accountDeletionRequest.update({
            where: { id: existing.id },
            data: {
              status: 'REQUESTED',
              requestedAt: now,
              assignedAdminId: null,
              processedAt: null,
              updatedAt: now,
            },
          })
        : await tx.accountDeletionRequest.create({
            data: { userId: account.id, requestedAt: now, updatedAt: now },
          });
      await tx.accountDeletionReviewEvent.create({
        data: {
          requestId: request.id,
          actorId: account.id,
          action: 'REQUESTED',
          previousStatus: existing?.status ?? null,
          resultingStatus: 'REQUESTED',
          createdAt: now,
        },
      });
      await tx.appUser.update({
        where: { id: account.id },
        data: { status: 'DELETION_PENDING' },
      });
      // Nothing is erased while the request is pending: saved items,
      // preferences, the professional profile and contact clicks stay intact
      // and unreachable (the account is restricted), so support can still
      // cancel a mistaken request. Erasure happens at final processing under
      // the owner's retention decision (docs/96; S82 checkpoint 1, finding 5).
      await tx.accountSecurityEvent.create({
        data: { userId: account.id, type: 'DELETION_REQUESTED' },
      });
      await notify(tx, {
        recipientId: account.id,
        type: 'ACCOUNT_DELETION_REQUESTED',
        dedupeKey: `account-deletion:${now.toISOString()}`,
      });
      await this.cancelPendingEmailChange(tx, account.id);
      // Access ends everywhere, including this session.
      await this.revokeOthers(tx, user.id);
    });
    this.marketplace.sendSecurityNotice(
      user.email,
      'account-deletion-requested',
    );
    return {
      ok: true,
      message:
        'Your deletion request was recorded and you have been signed out everywhere.',
    };
  }
}
