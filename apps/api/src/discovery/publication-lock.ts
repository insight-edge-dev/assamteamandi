import type { Prisma } from '../generated/prisma/client';

// Hold through the existing decision transaction so company suspension and approval serialize.
export async function lockPublicationCompany(
  tx: Prisma.TransactionClient,
  id: string,
) {
  await tx.$queryRaw`SELECT id FROM "Organization" WHERE id = ${id}::uuid FOR SHARE`;
}
