import { Injectable } from '@nestjs/common';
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
import type { Prisma } from '../generated/prisma/client';
import { notify } from './notifications';

type Tx = Prisma.TransactionClient;

export const deletionConfirmation = 'DELETE MY ACCOUNT';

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

  private async revokeOthers(tx: Tx, userId: string, keepSessionId?: string) {
    const webSids = await this.webSessions(tx, userId);
    const sessions = await tx.selfHostedSession.findMany({
      where: { userId, NOT: { id: { startsWith: adminSessionPrefix } } },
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
      const count = input.signOutOtherSessions
        ? await this.revokeOthers(tx, user.id, current)
        : 0;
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
    const [sessions, web, events] = await Promise.all([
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
      emailChange: 'unavailable' as const,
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
      if (existing) return;
      await tx.accountDeletionRequest.create({
        data: { userId: account.id },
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
        dedupeKey: 'account-deletion',
      });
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
