import { config } from 'dotenv';
import { resolve } from 'node:path';
import { createDatabaseClient } from '../src/database/client';

if (!process.env.DATABASE_URL)
  config({ path: resolve(__dirname, '../../../.env'), quiet: true });
const option = (name: string) =>
  process.argv
    .find((value) => value.startsWith(`--${name}=`))
    ?.slice(name.length + 3);
const userId = option('user-id');
const operator = option('operator');
const reason = option('reason');
if (
  option('confirm') !== 'GRANT_ADMIN_ACCESS' ||
  !userId ||
  !/^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(userId) ||
  !operator ||
  operator.trim().length < 3 ||
  operator.length > 120 ||
  !reason ||
  reason.trim().length < 10 ||
  reason.length > 500 ||
  !process.env.DATABASE_URL
) {
  throw new Error(
    'Explicit --user-id, --operator, --reason and --confirm=GRANT_ADMIN_ACCESS are required.',
  );
}
async function main() {
  const database = createDatabaseClient(process.env.DATABASE_URL!);
  const targetUserId = userId!;
  const recordedOperator = operator!.trim();
  const recordedReason = reason!.trim();
  try {
    await database.$transaction(async (tx) => {
      const user = await tx.appUser.findUnique({
        where: { id: targetUserId },
        select: { status: true, emailVerifiedAt: true, phoneVerifiedAt: true },
      });
      if (
        !user ||
        user.status !== 'ACTIVE' ||
        !user.emailVerifiedAt ||
        !user.phoneVerifiedAt
      ) {
        throw new Error(
          'The target must be an existing, active, fully verified application account.',
        );
      }
      await tx.adminAccess.create({
        data: {
          userId: targetUserId,
          grantedBy: recordedOperator,
          reason: recordedReason,
        },
      });
    });
    process.stdout.write('Explicit administrator grant recorded.\n');
  } finally {
    await database.$disconnect();
  }
}
void main();
