import { randomBytes, randomUUID } from 'node:crypto';
import { createDatabaseClient } from '../src/database/client';
import { pruneExpiredAuthState } from '../src/auth/auth-retention';

type Db = ReturnType<typeof createDatabaseClient>;

const hour = 60 * 60_000;

describe('expired authentication state cleanup', () => {
  let db: Db;
  const now = new Date();
  const past = new Date(now.getTime() - hour);
  const future = new Date(now.getTime() + hour);
  const old = new Date(now.getTime() - 72 * hour);
  const recent = new Date(now.getTime() - 2 * hour);
  const userId = `retention-${randomUUID()}`;
  const ids = {
    liveSid: `retention-live-${randomUUID()}`,
    expiredSid: `retention-expired-${randomUUID()}`,
    staleCredentialSid: `retention-stale-${randomUUID()}`,
  };

  beforeAll(async () => {
    if (
      !new URL(process.env.TEST_DATABASE_URL!).pathname.startsWith(
        '/assam_tea_mandi_test_',
      )
    )
      throw new Error('Isolated database required');
    db = createDatabaseClient(process.env.TEST_DATABASE_URL!);
    const epoch = (date: Date) => date.getTime() / 1000;
    // Web sessions are written by connect-pg-simple with to_timestamp().
    for (const [sid, expire] of [
      [ids.liveSid, future],
      [ids.expiredSid, past],
      [ids.staleCredentialSid, future],
    ] as const)
      await db.$executeRaw`
        INSERT INTO "WebSession" ("sid", "sess", "expire")
        VALUES (${sid}, '{"cookie":{}}'::json, to_timestamp(${epoch(expire)}))`;
    const credential = (sessionId: string, expiresAt: Date) => ({
      sessionId,
      providerSubject: randomUUID(),
      encryptedTokens: 'synthetic-sealed-fixture',
      accessExpiresAt: expiresAt,
      authenticatedAt: old,
      expiresAt,
    });
    await db.authCredential.createMany({
      data: [
        credential(ids.liveSid, future),
        credential(ids.expiredSid, future),
        credential(ids.staleCredentialSid, past),
      ],
    });
    await db.selfHostedUser.create({
      data: {
        id: userId,
        name: 'Synthetic Retention Fixture',
        email: `${userId}@example.invalid`,
      },
    });
    for (const [suffix, expiresAt] of [
      ['live', future],
      ['expired', past],
    ] as const)
      await db.selfHostedSession.create({
        data: {
          id: `${userId}-${suffix}`,
          token: randomBytes(24).toString('hex'),
          expiresAt,
          userId,
        },
      });
    // Phone challenges are one per user: a second user holds the expired one.
    await db.selfHostedUser.create({
      data: {
        id: `${userId}-second`,
        name: 'Synthetic Retention Fixture',
        email: `${userId}-second@example.invalid`,
      },
    });
    for (const [owner, expiresAt] of [
      [userId, future],
      [`${userId}-second`, past],
    ] as const)
      await db.selfHostedPhoneChallenge.create({
        data: { userId: owner, nonce: randomUUID(), attempts: 0, expiresAt },
      });
    for (const [suffix, expiresAt] of [
      ['live', future],
      ['expired', past],
    ] as const)
      await db.selfHostedVerification.create({
        data: {
          id: `${userId}-${suffix}`,
          identifier: `${userId}-${suffix}`,
          value: userId,
          expiresAt,
        },
      });
    await db.authAttemptQuota.createMany({
      data: [
        {
          bucket: `${userId}-recent`,
          windowStart: recent,
          failures: 3,
          updatedAt: recent,
        },
        {
          bucket: `${userId}-old`,
          windowStart: old,
          failures: 9,
          updatedAt: old,
        },
      ],
    });
    await db.selfHostedPhoneQuota.createMany({
      data: [
        {
          bucket: `${userId}-recent`,
          windowStart: old,
          sentAt: recent,
          sends: 2,
        },
        { bucket: `${userId}-old`, windowStart: old, sentAt: old, sends: 5 },
      ],
    });
  });

  afterAll(async () => {
    await db.webSession.deleteMany({
      where: { sid: { in: Object.values(ids) } },
    });
    await db.selfHostedUser.deleteMany({
      where: { id: { in: [userId, `${userId}-second`] } },
    });
    await db.selfHostedVerification.deleteMany({
      where: { value: userId },
    });
    await db.authAttemptQuota.deleteMany({
      where: { bucket: { startsWith: userId } },
    });
    await db.selfHostedPhoneQuota.deleteMany({
      where: { bucket: { startsWith: userId } },
    });
    await db.$disconnect();
  });

  const remaining = async () => ({
    webSessions: (
      await db.webSession.findMany({
        where: { sid: { in: Object.values(ids) } },
        select: { sid: true },
      })
    )
      .map((row) => row.sid)
      .sort(),
    credentials: (
      await db.authCredential.findMany({
        where: { sessionId: { in: Object.values(ids) } },
        select: { sessionId: true },
      })
    )
      .map((row) => row.sessionId)
      .sort(),
    sessions: (
      await db.selfHostedSession.findMany({
        where: { userId },
        select: { id: true },
      })
    ).map((row) => row.id),
    verifications: (
      await db.selfHostedVerification.findMany({
        where: { value: userId },
        select: { id: true },
      })
    ).map((row) => row.id),
    attemptQuotas: (
      await db.authAttemptQuota.findMany({
        where: { bucket: { startsWith: userId } },
        select: { bucket: true },
      })
    ).map((row) => row.bucket),
    phoneChallenges: (
      await db.selfHostedPhoneChallenge.findMany({
        where: { userId: { startsWith: userId } },
        select: { userId: true },
      })
    ).map((row) => row.userId),
    phoneQuotas: (
      await db.selfHostedPhoneQuota.findMany({
        where: { bucket: { startsWith: userId } },
        select: { bucket: true },
      })
    ).map((row) => row.bucket),
  });

  it('reports what it would remove in a dry run and changes nothing', async () => {
    const before = await remaining();
    const report = await pruneExpiredAuthState(db, { dryRun: true, now });
    expect(report.dryRun).toBe(true);
    expect(report.webSessions).toBeGreaterThanOrEqual(1);
    expect(report.authCredentials).toBeGreaterThanOrEqual(1);
    expect(report.selfHostedSessions).toBeGreaterThanOrEqual(1);
    expect(report.verifications).toBeGreaterThanOrEqual(1);
    expect(report.phoneChallenges).toBeGreaterThanOrEqual(1);
    expect(report.attemptQuotas).toBeGreaterThanOrEqual(1);
    expect(report.phoneQuotas).toBeGreaterThanOrEqual(1);
    expect(await remaining()).toEqual(before);
  });

  it('removes only expired sessions, links and stale quota windows', async () => {
    const report = await pruneExpiredAuthState(db, { now });
    expect(report.dryRun).toBe(false);
    expect(await remaining()).toEqual({
      webSessions: [ids.liveSid, ids.staleCredentialSid].sort(),
      // The expired session's credential goes with it; the credential past
      // its own absolute expiry goes even though its session row is live.
      credentials: [ids.liveSid],
      sessions: [`${userId}-live`],
      verifications: [`${userId}-live`],
      attemptQuotas: [`${userId}-recent`],
      phoneChallenges: [userId],
      phoneQuotas: [`${userId}-recent`],
    });
    // Repeating is harmless.
    const again = await pruneExpiredAuthState(db, { now });
    expect(await remaining()).toEqual({
      webSessions: [ids.liveSid, ids.staleCredentialSid].sort(),
      credentials: [ids.liveSid],
      sessions: [`${userId}-live`],
      verifications: [`${userId}-live`],
      attemptQuotas: [`${userId}-recent`],
      phoneChallenges: [userId],
      phoneQuotas: [`${userId}-recent`],
    });
    expect(again.webSessions).toBe(0);
  });
});
