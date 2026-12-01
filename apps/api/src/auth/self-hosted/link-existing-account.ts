import type { PrismaClient } from '../../generated/prisma/client';
import { ApiProblem } from '../../common/api-problem';

const rejected = () =>
  new ApiProblem(
    'IDENTITY_RECONCILIATION_REQUIRED',
    'The explicit identity mapping could not be confirmed.',
    409,
  );

export async function linkExistingAccount(
  db: PrismaClient,
  mapping: {
    identityId: string;
    appUserId: string;
    legacyIssuer: string;
    legacySubject: string;
  },
) {
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "SelfHostedUser" WHERE id = ${mapping.identityId} FOR UPDATE`;
    await tx.$queryRaw`SELECT id FROM "AppUser" WHERE id = ${mapping.appUserId}::uuid FOR UPDATE`;
    const user = await tx.selfHostedUser.findUnique({
      where: { id: mapping.identityId },
    });
    const existing = await tx.appUser.findUnique({
      where: { id: mapping.appUserId },
      include: { selfHostedIdentity: { select: { id: true } } },
    });
    if (
      !user?.emailVerified ||
      !existing ||
      existing.status !== 'ACTIVE' ||
      existing.issuer !== mapping.legacyIssuer ||
      existing.providerSubject !== mapping.legacySubject ||
      user.email !== existing.emailNormalized ||
      (user.appUserId && user.appUserId !== existing.id) ||
      (existing.selfHostedIdentity &&
        existing.selfHostedIdentity.id !== user.id)
    ) {
      throw rejected();
    }
    if (user.appUserId) {
      if (user.phoneE164 && user.phoneE164 !== existing.phoneE164)
        throw rejected();
      return;
    }
    if (user.phoneVerifiedAt || user.phoneE164) throw rejected();
    await tx.selfHostedUser.update({
      where: { id: user.id },
      data: { appUserId: existing.id },
    });
  });
}
