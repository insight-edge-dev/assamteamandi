import { ApiProblem } from '../common/api-problem';
import type { DatabaseService } from '../database/database.module';
import { Prisma, type TeaProduct } from '../generated/prisma/client';

export type ProductSnapshot = Pick<
  TeaProduct,
  | 'title'
  | 'description'
  | 'teaTypeId'
  | 'gradeId'
  | 'originId'
  | 'processingMethodId'
> & { specifications: Prisma.JsonObject };

export function productSnapshot(product: TeaProduct): ProductSnapshot {
  const {
    title,
    description,
    teaTypeId,
    gradeId,
    originId,
    processingMethodId,
  } = product;
  return {
    title,
    description,
    teaTypeId,
    gradeId,
    originId,
    processingMethodId,
    specifications: product.specifications as Prisma.JsonObject,
  };
}

// Snapshots are produced by Studio from validated fields or existing product rows.
export function storedProductSnapshot(
  value: Prisma.JsonValue,
): ProductSnapshot | null {
  return value === null ? null : (value as unknown as ProductSnapshot);
}

export function isPublished(row: { status: string; publishedAt: Date | null }) {
  return (
    row.status === 'APPROVED' &&
    row.publishedAt !== null &&
    row.publishedAt <= new Date()
  );
}

export function productConflict() {
  return new ApiProblem(
    'PRODUCT_REVIEW_CONFLICT',
    'The product review changed. Reload and try again.',
    409,
  );
}

export function productTransaction<T>(
  db: DatabaseService['client'],
  action: (tx: Prisma.TransactionClient) => Promise<T>,
) {
  return db
    .$transaction(action, { isolationLevel: 'Serializable' })
    .catch((error: unknown) => {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        ['P2002', 'P2025', 'P2034'].includes(error.code)
      )
        throw productConflict();
      throw error;
    });
}

export async function requireActiveTeaTaxonomy(
  db: Prisma.TransactionClient,
  fields: Pick<ProductSnapshot, 'teaTypeId' | 'originId'> & {
    gradeId?: string | null;
    processingMethodId?: string | null;
  },
) {
  const active = (id: string) => ({ id, isActive: true });
  const [type, origin, grade, processing] = await Promise.all([
    db.teaType.findFirst({
      where: active(fields.teaTypeId),
      select: { id: true },
    }),
    db.region.findFirst({
      where: active(fields.originId),
      select: { id: true },
    }),
    fields.gradeId
      ? db.grade.findFirst({
          where: active(fields.gradeId),
          select: { id: true },
        })
      : null,
    fields.processingMethodId
      ? db.processingMethod.findFirst({
          where: active(fields.processingMethodId),
          select: { id: true },
        })
      : null,
  ]);
  if (
    !type ||
    !origin ||
    (fields.gradeId && !grade) ||
    (fields.processingMethodId && !processing)
  )
    throw new ApiProblem(
      'INVALID_TEA_TAXONOMY',
      'Choose active tea classifications.',
      422,
    );
}
