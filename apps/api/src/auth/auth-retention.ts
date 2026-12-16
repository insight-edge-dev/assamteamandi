import type { PrismaClient } from '../generated/prisma/client';

/**
 * Removes authentication state that can no longer be used. Nothing prunes it
 * otherwise: the web session store runs with `pruneSessionInterval: false`
 * and Better Auth deletes expired rows only when it happens to read them.
 *
 * Run by `pnpm --filter @assam/api auth:prune-expired` (see the script).
 * Only rows past their own expiry, or quota windows long finished, are
 * removed; live sessions, pending links and active rate limits are kept.
 * Accounts, contact intents and audit records are never touched.
 */

/**
 * Quota buckets are kept for twice the longest window (the 24 h phone-code
 * window; sign-in attempts use 15 min), so pruning never resets a limit that
 * is still counting.
 */
export const quotaRetentionMs = 48 * 60 * 60_000;

export type AuthRetentionReport = {
  dryRun: boolean;
  /** Expired web sessions; their sealed credentials cascade with them. */
  webSessions: number;
  /** Credentials past their absolute expiry whose session row survives. */
  authCredentials: number;
  /** Expired Better Auth sessions (marketplace web relay, native, admin). */
  selfHostedSessions: number;
  /** Expired email-verification and password-reset links. */
  verifications: number;
  /** Expired phone-code challenges. */
  phoneChallenges: number;
  attemptQuotas: number;
  phoneQuotas: number;
};

export async function pruneExpiredAuthState(
  db: PrismaClient,
  options: { dryRun?: boolean; now?: Date } = {},
): Promise<AuthRetentionReport> {
  const dryRun = options.dryRun ?? false;
  const now = options.now ?? new Date();
  const quotaCutoff = new Date(now.getTime() - quotaRetentionMs);
  // connect-pg-simple writes "expire" (timestamp without time zone) with
  // to_timestamp(); compare the same way it does when it prunes.
  const epoch = now.getTime() / 1000;
  const expired = { expiresAt: { lt: now } };
  const staleAttempts = { updatedAt: { lt: quotaCutoff } };
  const stalePhone = {
    windowStart: { lt: quotaCutoff },
    sentAt: { lt: quotaCutoff },
  };

  if (dryRun) {
    const [web] = await db.$queryRaw<{ count: number }[]>`
      SELECT count(*)::int AS count FROM "WebSession"
      WHERE "expire" < to_timestamp(${epoch})`;
    const [credentials] = await db.$queryRaw<{ count: number }[]>`
      SELECT count(*)::int AS count FROM "AuthCredential" c
      JOIN "WebSession" s ON s."sid" = c."sessionId"
      WHERE c."expiresAt" < ${now} AND s."expire" >= to_timestamp(${epoch})`;
    return {
      dryRun,
      webSessions: web?.count ?? 0,
      authCredentials: credentials?.count ?? 0,
      selfHostedSessions: await db.selfHostedSession.count({ where: expired }),
      verifications: await db.selfHostedVerification.count({ where: expired }),
      phoneChallenges: await db.selfHostedPhoneChallenge.count({
        where: expired,
      }),
      attemptQuotas: await db.authAttemptQuota.count({ where: staleAttempts }),
      phoneQuotas: await db.selfHostedPhoneQuota.count({ where: stalePhone }),
    };
  }

  const webSessions = await db.$executeRaw`
    DELETE FROM "WebSession" WHERE "expire" < to_timestamp(${epoch})`;
  const authCredentials = (
    await db.authCredential.deleteMany({ where: expired })
  ).count;
  return {
    dryRun,
    webSessions,
    authCredentials,
    selfHostedSessions: (
      await db.selfHostedSession.deleteMany({ where: expired })
    ).count,
    verifications: (
      await db.selfHostedVerification.deleteMany({ where: expired })
    ).count,
    phoneChallenges: (
      await db.selfHostedPhoneChallenge.deleteMany({ where: expired })
    ).count,
    attemptQuotas: (
      await db.authAttemptQuota.deleteMany({ where: staleAttempts })
    ).count,
    phoneQuotas: (
      await db.selfHostedPhoneQuota.deleteMany({ where: stalePhone })
    ).count,
  };
}
