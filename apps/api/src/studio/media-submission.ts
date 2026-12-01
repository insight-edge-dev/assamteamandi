import type { Prisma } from '../generated/prisma/client';

export async function submitStudioMedia(
  tx: Prisma.TransactionClient,
  organizationId: string,
  submittedAt: Date,
  assetId?: string,
) {
  const where = {
    organizationId,
    status: 'DRAFT' as const,
    visibility: 'PRIVATE' as const,
    provider: { not: null },
    ...(assetId && { id: assetId }),
  };
  const rows = await tx.mediaAsset.findMany({ where, select: { id: true } });
  if (!rows.length) return 0;
  const ids = rows.map(({ id }) => id);
  await tx.mediaAsset.updateMany({
    where: { ...where, id: { in: ids } },
    data: { status: 'IN_REVIEW', updatedAt: submittedAt },
  });
  await tx.mediaReview.createMany({
    data: ids.map((id) => ({
      assetId: id,
      organizationId,
      action: 'PUBLISH',
      assetUpdatedAt: submittedAt,
      submittedAt,
    })),
  });
  return rows.length;
}
