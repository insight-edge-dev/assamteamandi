import { resolve } from 'node:path';
import { config } from 'dotenv';
import { createDatabaseClient } from '../src/database/client';
import {
  pruneExpiredAuthState,
  type AuthRetentionReport,
} from '../src/auth/auth-retention';

/*
 * Expired authentication state cleanup (S81).
 *
 *   pnpm --filter @assam/api auth:prune-expired -- --dry-run
 *   pnpm --filter @assam/api auth:prune-expired -- --confirm=PRUNE_EXPIRED_AUTH
 *
 * Removes web sessions, sealed credentials, Better Auth sessions, email and
 * reset links and phone-code challenges that are past their expiry, plus
 * rate-limit buckets whose window ended more than 48 hours ago. It never
 * touches accounts, contact intents, audit records or anything still valid.
 *
 * Nothing schedules it: run it from the host's existing scheduler or by hand
 * (daily is plenty). The database address comes from DATABASE_URL and is
 * never printed; the output contains counts only.
 */

config({ path: resolve(__dirname, '../../../.env'), quiet: true });

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const confirmed = args.includes('--confirm=PRUNE_EXPIRED_AUTH');

const labels: Record<Exclude<keyof AuthRetentionReport, 'dryRun'>, string> = {
  webSessions: 'expired web sessions (with their credentials)',
  authCredentials: 'credentials past absolute expiry',
  selfHostedSessions: 'expired sign-in sessions (web relay, native, admin)',
  verifications: 'expired email and reset links',
  phoneChallenges: 'expired phone-code challenges',
  attemptQuotas: 'finished sign-in attempt windows',
  phoneQuotas: 'finished phone-code send windows',
};

async function run(): Promise<void> {
  if (dryRun === confirmed)
    throw operatorError(
      'Pass exactly one of --dry-run or --confirm=PRUNE_EXPIRED_AUTH.',
    );
  const url = process.env.DATABASE_URL;
  if (!url) throw operatorError('DATABASE_URL is not set.');
  const db = createDatabaseClient(url);
  try {
    const report = await pruneExpiredAuthState(db, { dryRun });
    const verb = dryRun ? 'would remove' : 'removed';
    const lines = [
      `Expired authentication state${dryRun ? ' (dry run, nothing deleted)' : ''}`,
      ...Object.entries(labels).map(
        ([key, label]) =>
          `  ${verb} ${report[key as keyof typeof labels]} ${label}`,
      ),
    ];
    process.stdout.write(lines.join('\n') + '\n');
  } finally {
    await db.$disconnect();
  }
}

/** Prisma error code (e.g. P1000) or the script's own guard message; never driver text, which can name the database user. */
function safeReason(error: unknown): string {
  const code = (error as { code?: unknown } | null)?.code;
  if (typeof code === 'string' && /^P\d{4}$/.test(code))
    return `Database error ${code}.`;
  if (error instanceof Error && error.name === 'OperatorInputError')
    return error.message;
  return 'See the database server logs.';
}
function operatorError(message: string): Error {
  const error = new Error(message);
  error.name = 'OperatorInputError';
  return error;
}

void run().catch((error: unknown) => {
  const message = safeReason(error);
  process.stderr.write(`Authentication state cleanup failed. ${message}\n`);
  process.exitCode = 1;
});
