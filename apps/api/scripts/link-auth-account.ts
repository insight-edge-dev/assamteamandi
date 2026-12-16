import { config } from 'dotenv';
import { resolve } from 'node:path';
import { z } from 'zod';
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
    // The issuer recorded on the existing AppUser row by the removed Supabase
    // relay, e.g. https://<project>.supabase.co/auth/v1. Passed explicitly
    // now that no Supabase configuration exists.
    legacyIssuer: z.url({ protocol: /^https$/ }),
    confirm: z.literal('LINK_VERIFIED_LEGACY_ACCOUNT'),
  })
  .safeParse({
    identityId: option('identity-id'),
    appUserId: option('app-user-id'),
    legacySubject: option('legacy-subject'),
    legacyIssuer: option('legacy-issuer'),
    confirm: option('confirm'),
  });

async function main() {
  if (!mapping.success || !process.env.DATABASE_URL)
    throw new Error('A confirmed mapping with the legacy issuer is required.');
  const db = createDatabaseClient(process.env.DATABASE_URL);
  try {
    const { confirm: _confirm, ...link } = mapping.data;
    void _confirm;
    await linkExistingAccount(db, link);
    process.stdout.write(
      'Explicit account link confirmed. Phone verification is required for marketplace access.\n',
    );
  } finally {
    await db.$disconnect();
  }
}
void main().catch(() => {
  process.stderr.write(
    'Account link failed. Check the explicit mapping and the legacy issuer.\n',
  );
  process.exitCode = 1;
});
