import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { notify } from '../src/account/notifications';
import { Prisma, type PrismaClient } from '../src/generated/prisma/client';

/*
 * One-time grant for the initial administrator. Production has no SMS
 * provider, so the phone is proven out of band: a code goes to the candidate's
 * already verified email address, the operator calls the approved number, and
 * the person who answers reads the code back. The operator never sees the code
 * before the call, so a match shows that one person holds both.
 *
 * Nothing in the API imports this file. Normal registration, phone
 * verification and Admin authorization are unchanged.
 */

export const verificationMethod = 'EMAIL_CODE_VOICE_READBACK';
export const codeLifetimeMinutes = 10;
export const maxAttempts = 5;
export const maxRequests = 5;
const issuer = 'urn:assam-tea-mandi:marketplace';

export class OperationFailure extends Error {}
const fail = (code: string): never => {
  throw new OperationFailure(code);
};

export type Candidate = {
  email: string;
  phone: string;
  operator: string;
  reason: string;
};
type Tx = Prisma.TransactionClient;

const digest = (key: Buffer, identityId: string, c: Candidate, code: string) =>
  createHmac('sha256', key)
    .update(
      JSON.stringify(['initial-admin', identityId, c.email, c.phone, code]),
    )
    .digest('hex');

/** Serializes every run and refuses once any administrator has ever existed. */
async function lockUnused(tx: Tx) {
  await tx.$executeRaw`LOCK TABLE "InitialAdminGrant", "AdminAccess" IN SHARE ROW EXCLUSIVE MODE`;
  const row = await tx.initialAdminGrant.findUnique({
    where: { singleton: true },
  });
  if (row?.completedAt) return fail('ALREADY_USED');
  if (await tx.adminAccess.count()) return fail('ADMIN_ALREADY_EXISTS');
  return row;
}

async function eligibleIdentity(tx: Tx, { email, phone }: Candidate) {
  await tx.$queryRaw`SELECT id FROM "SelfHostedUser" WHERE email = ${email} FOR UPDATE`;
  const identity = await tx.selfHostedUser.findUnique({ where: { email } });
  if (
    !identity?.emailVerified ||
    identity.appUserId ||
    identity.phoneE164 ||
    identity.phoneVerifiedAt
  )
    return fail('TARGET_IDENTITY_INELIGIBLE');
  const taken =
    (await tx.selfHostedUser.findUnique({
      where: { phoneE164: phone },
      select: { id: true },
    })) ??
    (await tx.appUser.findFirst({
      where: { OR: [{ emailNormalized: email }, { phoneE164: phone }] },
      select: { id: true },
    }));
  if (taken) return fail('TARGET_IDENTITY_INELIGIBLE');
  return identity;
}

async function databaseActor(tx: Tx) {
  const [row] = await tx.$queryRaw<
    { actor: string }[]
  >`SELECT session_user::text AS actor`;
  return row!.actor;
}

/** Step 1: emails a fresh code. It is stored only as a keyed digest. */
export async function requestInitialAdmin(
  db: PrismaClient,
  candidate: Candidate,
  key: Buffer,
  sendCode: (to: string, code: string) => Promise<void>,
) {
  const code = randomInt(100_000_000).toString().padStart(8, '0');
  const stored = await db.$transaction(async (tx) => {
    const previous = await lockUnused(tx);
    if (previous && previous.requests >= maxRequests)
      return fail('REQUEST_LIMIT_REACHED');
    const identity = await eligibleIdentity(tx, candidate);
    const now = new Date();
    const data = {
      identityId: identity.id,
      digest: digest(key, identity.id, candidate, code),
      attempts: 0,
      requests: (previous?.requests ?? 0) + 1,
      requestedAt: now,
      expiresAt: new Date(now.getTime() + codeLifetimeMinutes * 60_000),
      operator: candidate.operator,
      databaseActor: await databaseActor(tx),
      verificationMethod,
      reason: candidate.reason,
    };
    await tx.initialAdminGrant.upsert({
      where: { singleton: true },
      create: data,
      update: data,
    });
    return data.digest;
  });
  try {
    await sendCode(candidate.email, code);
  } catch {
    await db.initialAdminGrant.updateMany({
      where: { digest: stored },
      data: { digest: null },
    });
    return fail('EMAIL_DELIVERY_FAILED');
  }
  return 'CODE_SENT';
}

/** Step 2: checks the code read back on the call and grants access, once. */
export async function completeInitialAdmin(
  db: PrismaClient,
  candidate: Candidate,
  key: Buffer,
  code: string,
) {
  const result = await db.$transaction(async (tx) => {
    const request = await lockUnused(tx);
    if (!request?.digest || request.expiresAt <= new Date())
      return fail('CODE_INVALID_OR_EXPIRED');
    const identity = await eligibleIdentity(tx, candidate);
    const matches =
      identity.id === request.identityId &&
      /^\d{8}$/.test(code) &&
      timingSafeEqual(
        Buffer.from(request.digest, 'hex'),
        Buffer.from(digest(key, identity.id, candidate, code), 'hex'),
      );
    if (!matches) {
      // Returned, not thrown: the failed attempt must be committed.
      const attempts = request.attempts + 1;
      await tx.initialAdminGrant.update({
        where: { singleton: true },
        data: {
          attempts,
          digest: attempts >= maxAttempts ? null : request.digest,
        },
      });
      return null;
    }
    const now = new Date();
    // Same account shape as the normal path creates after phone verification.
    const account = await tx.appUser.create({
      data: {
        issuer,
        providerSubject: identity.id,
        fullName: identity.name,
        emailNormalized: identity.email,
        phoneE164: candidate.phone,
        emailVerifiedAt: now,
        phoneVerifiedAt: now,
      },
    });
    await tx.selfHostedUser.update({
      where: { id: identity.id },
      data: {
        phoneE164: candidate.phone,
        phoneVerifiedAt: now,
        appUserId: account.id,
      },
    });
    await notify(tx, {
      recipientId: account.id,
      type: 'ACCOUNT_VERIFIED',
      destination: '/account',
      dedupeKey: 'account-verified',
    });
    await tx.adminAccess.create({
      data: {
        userId: account.id,
        grantedAt: now,
        grantedBy: candidate.operator,
        reason: candidate.reason,
      },
    });
    await tx.initialAdminGrant.update({
      where: { singleton: true },
      data: {
        digest: null,
        attempts: request.attempts + 1,
        operator: candidate.operator,
        databaseActor: await databaseActor(tx),
        reason: candidate.reason,
        targetId: account.id,
        completedAt: now,
      },
    });
    return account.id;
  });
  return result ?? fail('CODE_INVALID_OR_EXPIRED');
}

export function initialAdminEmail(code: string) {
  const subject = 'Your Assam Tea Mandi administrator setup code';
  return {
    subject,
    text: `${subject}\n\n${code}\n\nSomeone will call your phone to finish setting up your administrator access. Read this code to them only on that call. It expires in ${codeLifetimeMinutes} minutes and works once.\n\nNever enter it on a website or send it in a message. If you did not expect this, ignore this email.`,
  };
}
