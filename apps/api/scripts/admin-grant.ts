import { timingSafeEqual } from 'node:crypto';
import { createDatabaseClient } from '../src/database/client';
import { adminSessionPrefix } from '../src/auth/self-hosted/self-hosted-auth';

const uuid = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i;
const safeActor = /^[a-z0-9][a-z0-9.@_-]{2,119}$/i;
const keyPattern = /^[A-Za-z0-9+/]{43}=$/;
const action =
  process.argv[2] === 'revoke'
    ? 'revoke'
    : process.argv[2] === 'reprovision'
      ? 'reprovision'
      : null;
const allowed = new Set([
  'user-id',
  'email',
  'expected-granted-at',
  'operator',
  'reason',
  'confirm',
]);
const args = new Map<string, string>();
let invalidArgs = false;
for (const arg of process.argv.slice(3)) {
  const match = /^--([a-z-]+)=(.*)$/s.exec(arg);
  if (!match || !allowed.has(match[1]!) || args.has(match[1]!))
    invalidArgs = true;
  else args.set(match[1]!, match[2]!);
}

class OperationFailure extends Error {}
const fail = (code: string): never => {
  throw new OperationFailure(code);
};

async function readKey() {
  let input = '';
  for await (const chunk of process.stdin) {
    input += String(chunk);
    if (input.length > 46) return '';
  }
  return input.replace(/\r?\n$/, '');
}

async function run() {
  const operator = process.env.ADMIN_GRANT_OPERATOR_ID ?? '';
  const expectedKey = process.env.ADMIN_GRANT_OPERATOR_KEY ?? '';
  const databaseUrl = process.env.ADMIN_GRANT_OPERATOR_DATABASE_URL;
  if (
    !safeActor.test(operator) ||
    args.get('operator') !== operator ||
    !keyPattern.test(expectedKey) ||
    Buffer.from(expectedKey, 'base64').toString('base64') !== expectedKey ||
    !databaseUrl
  )
    return fail('OPERATOR_UNAUTHORIZED');
  const suppliedKey = await readKey();
  if (
    !keyPattern.test(suppliedKey) ||
    !timingSafeEqual(Buffer.from(suppliedKey), Buffer.from(expectedKey))
  )
    return fail('OPERATOR_UNAUTHORIZED');

  const id = args.get('user-id') ?? '';
  const email = args.get('email')?.trim().toLowerCase() ?? '';
  const expected = args.get('expected-granted-at') ?? '';
  const version = new Date(expected);
  const reason = args.get('reason')?.trim() ?? '';
  const confirmation =
    action === 'revoke' ? 'REVOKE_ADMIN_ACCESS' : 'REPROVISION_ADMIN_ACCESS';
  if (
    !action ||
    invalidArgs ||
    args.get('confirm') !== confirmation ||
    !uuid.test(id) ||
    !/^[^\s@]+@[^\s@]+$/.test(email) ||
    email.length > 254 ||
    Number.isNaN(version.getTime()) ||
    version.toISOString() !== expected ||
    reason.length < 10 ||
    reason.length > 500 ||
    [...reason].some((c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127)
  )
    return fail('INVALID_REQUEST');

  const db = createDatabaseClient(databaseUrl);
  try {
    const result = await db.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<{ databaseActor: string }[]>`
        SELECT session_user::text AS "databaseActor"
        FROM "AdminAccess" g JOIN "AppUser" u ON u.id = g."userId"
        WHERE g."userId" = ${id}::uuid AND u."emailNormalized" = ${email}
        FOR UPDATE OF g FOR SHARE OF u
      `;
      const databaseActor =
        rows[0]?.databaseActor ?? fail('TARGET_GRANT_NOT_FOUND');
      const grant = await tx.adminAccess.findUniqueOrThrow({
        where: { userId: id },
        include: {
          user: {
            include: {
              selfHostedIdentity: {
                select: {
                  id: true,
                  email: true,
                  emailVerified: true,
                  phoneE164: true,
                  phoneVerifiedAt: true,
                },
              },
            },
          },
        },
      });
      if (grant.grantedAt.toISOString() !== expected)
        return fail('GRANT_VERSION_CONFLICT');
      if (action === 'revoke' && grant.revokedAt) return 'ALREADY_REVOKED';
      if (action === 'reprovision' && !grant.revokedAt)
        return fail('GRANT_ALREADY_ACTIVE');
      const occurredAt = new Date(
        Math.max(
          Date.now(),
          grant.grantedAt.getTime() + 1,
          (grant.revokedAt?.getTime() ?? 0) + 1,
        ),
      );
      if (action === 'reprovision') {
        const user = grant.user;
        const identity = user.selfHostedIdentity;
        if (
          user.status !== 'ACTIVE' ||
          !user.emailVerifiedAt ||
          !user.phoneVerifiedAt ||
          !identity?.emailVerified ||
          !identity.phoneVerifiedAt ||
          identity.email !== user.emailNormalized ||
          identity.phoneE164 !== user.phoneE164
        )
          return fail('TARGET_IDENTITY_INELIGIBLE');
        await tx.selfHostedSession.deleteMany({
          where: {
            userId: identity.id,
            id: { startsWith: adminSessionPrefix },
          },
        });
        await tx.adminAccess.update({
          where: { userId: id },
          data: {
            revokedAt: null,
            grantedAt: occurredAt,
            grantedBy: operator,
            reason,
          },
        });
      } else {
        await tx.adminAccess.update({
          where: { userId: id },
          data: { revokedAt: occurredAt },
        });
      }
      await tx.adminGrantEvent.create({
        data: {
          targetId: id,
          action: action === 'revoke' ? 'REVOKED' : 'REPROVISIONED',
          operator,
          databaseActor,
          reason,
          occurredAt,
          previousGrant: {
            grantedAt: expected,
            grantedBy: grant.grantedBy,
            reason: grant.reason,
            revokedAt: grant.revokedAt?.toISOString() ?? null,
          },
        },
      });
      return action === 'revoke' ? 'REVOKED' : 'REPROVISIONED';
    });
    audit(result, id, operator);
  } finally {
    await db.$disconnect();
  }
}

function audit(outcome: string, id?: string, operator?: string) {
  process.stdout.write(
    `${JSON.stringify({ event: 'admin_grant_operation', action, outcome, target_id: id, operator, timestamp: new Date().toISOString() })}\n`,
  );
}

void run().catch((error: unknown) => {
  const outcome =
    error instanceof OperationFailure ? error.message : 'OPERATION_FAILED';
  const id = args.get('user-id');
  const candidate = process.env.ADMIN_GRANT_OPERATOR_ID ?? '';
  audit(
    outcome,
    id && uuid.test(id) ? id : undefined,
    outcome !== 'OPERATOR_UNAUTHORIZED' && safeActor.test(candidate)
      ? candidate
      : undefined,
  );
  process.exitCode = 1;
});
