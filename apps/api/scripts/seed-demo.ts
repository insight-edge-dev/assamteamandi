import { resolve } from 'node:path';
import { config } from 'dotenv';
import { createDatabaseClient } from '../src/database/client';
import { seedDemo } from '../prisma/demo';

config({ path: resolve(__dirname, '../../../.env'), quiet: true });

async function run(): Promise<void> {
  const address = new URL(process.env.DATABASE_URL ?? '');
  if (
    !['localhost', '127.0.0.1', '[::1]'].includes(address.hostname) ||
    process.env.NODE_ENV === 'production' ||
    process.env.DEPLOYMENT_ENV === 'production'
  )
    throw new Error('Demo seed requires a local non-production database.');
  const db = createDatabaseClient(address.toString());
  try {
    await db.$transaction((tx) => seedDemo(tx), { timeout: 30000 });
    process.stdout.write(
      'Demo seed complete: fictional, unverified suppliers only.\n',
    );
  } finally {
    await db.$disconnect();
  }
}
void run().catch(() => {
  process.stderr.write(
    'Demo seed failed safely; no real supplier records were overwritten.\n',
  );
  process.exitCode = 1;
});
