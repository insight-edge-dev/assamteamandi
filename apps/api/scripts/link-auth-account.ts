import { config } from 'dotenv';
import { resolve } from 'node:path';
import { z } from 'zod';
import { authConfig } from '../src/auth/auth.config';
import { createDatabaseClient } from '../src/database/client';
import { linkExistingAccount } from '../src/auth/self-hosted/link-existing-account';

config({ path: resolve(__dirname, '../../../.env'), quiet: true });
const option = (name: string) =>
  process.argv
    .find((value) => value.startsWith(`--${name}=`))
    ?.slice(name.length + 3);
const mapping = z
  .object({
    identityId: z.uuid(),
    appUserId: z.uuid(),
    legacySubject: z.uuid(),
    confirm: z.literal('LINK_VERIFIED_LEGACY_ACCOUNT'),
  })
  .safeParse({
    identityId: option('identity-id'),
    appUserId: option('app-user-id'),
    legacySubject: option('legacy-subject'),
    confirm: option('confirm'),
  });

async function main() {
  const { issuer, url } = authConfig();
  if (!mapping.success || !url || !process.env.DATABASE_URL)
    throw new Error(
      'A confirmed mapping and the legacy issuer configuration are required.',
    );
  const db = createDatabaseClient(process.env.DATABASE_URL);
  try {
    await linkExistingAccount(db, { ...mapping.data, legacyIssuer: issuer });
    process.stdout.write(
      'Explicit account link confirmed. Phone verification is required for marketplace access.\n',
    );
  } finally {
    await db.$disconnect();
  }
}
void main().catch(() => {
  process.stderr.write(
    'Account link failed. Check the explicit mapping and the configured legacy issuer.\n',
  );
  process.exitCode = 1;
});
