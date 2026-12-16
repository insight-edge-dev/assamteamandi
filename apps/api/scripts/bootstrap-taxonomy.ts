import { resolve } from 'node:path';
import { config } from 'dotenv';
import { createDatabaseClient } from '../src/database/client';
import { bootstrapTaxonomy, type TaxonomyReport } from '../prisma/taxonomy';

/*
 * Production-safe reference taxonomy bootstrap (S81).
 *
 *   pnpm --filter @assam/api db:bootstrap-taxonomy -- --dry-run
 *   pnpm --filter @assam/api db:bootstrap-taxonomy -- --confirm=BOOTSTRAP_TAXONOMY
 *
 * Works on any environment, including staging and production, after
 * `prisma migrate deploy`. It only creates missing classifications, inside one
 * transaction, and never updates or deletes existing rows. It creates no
 * suppliers, teas, users, administrators, passwords, rates or verification
 * records. The database address is read from DATABASE_URL and never printed.
 */

config({ path: resolve(__dirname, '../../../.env'), quiet: true });

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const confirmed = args.includes('--confirm=BOOTSTRAP_TAXONOMY');

function summarise(report: TaxonomyReport, dry: boolean) {
  const lines = [
    `Taxonomy ${report.version}${dry ? ' (dry run, nothing written)' : ''}`,
  ];
  for (const kind of Object.keys(report.created) as Array<
    keyof TaxonomyReport['created']
  >) {
    const created = report.created[kind];
    lines.push(
      `  ${kind}: ${dry ? 'would create' : 'created'} ${created.length}` +
        (created.length ? ` (${created.join(', ')})` : '') +
        `, already present ${report.existing[kind].length}`,
    );
  }
  for (const warning of report.warnings) lines.push(`  warning: ${warning}`);
  return lines.join('\n') + '\n';
}

async function run(): Promise<void> {
  if (!dryRun && !confirmed)
    throw operatorError(
      'Pass --dry-run to preview or --confirm=BOOTSTRAP_TAXONOMY to write.',
    );
  const url = process.env.DATABASE_URL;
  if (!url) throw operatorError('DATABASE_URL is not set.');
  const db = createDatabaseClient(url);
  try {
    const report = await db.$transaction(
      (tx) => bootstrapTaxonomy(tx, { dryRun }),
      { timeout: 30000, isolationLevel: 'Serializable' },
    );
    process.stdout.write(summarise(report, dryRun));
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
  // Report the reason without echoing connection strings.
  const message = safeReason(error);
  process.stderr.write(
    `Taxonomy bootstrap failed; the transaction was rolled back. ${message}\n`,
  );
  process.exitCode = 1;
});
