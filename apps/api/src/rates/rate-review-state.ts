import { ApiProblem } from '../common/api-problem';
import type { DatabaseService } from '../database/database.module';
import { Prisma, type WholesaleRate } from '../generated/prisma/client';
import { dateOnly, rateCalendarDay } from './rate-policy';

export const rateProductState = {
  status: true,
  publishedAt: true,
  teaTypeId: true,
  gradeId: true,
} as const;

type StoredTerms = Pick<
  WholesaleRate,
  'productId' | 'teaTypeId' | 'gradeId' | 'sku' | 'notes' | 'minimumUnit'
>;

export type RateTerms = StoredTerms & {
  priceInrPerKg: string | null;
  minimumQuantity: string;
  validFrom: string;
  validUntil: string;
  productTitle: string | null;
  teaType: string;
  grade: string | null;
};

type RateValues = StoredTerms &
  Pick<
    WholesaleRate,
    'priceInrPerKg' | 'minimumQuantity' | 'validFrom' | 'validUntil'
  >;

export async function rateTerms(
  db: Prisma.TransactionClient,
  values: RateValues,
): Promise<RateTerms> {
  const [type, grade, product] = await Promise.all([
    db.teaType.findUniqueOrThrow({
      where: { id: values.teaTypeId },
      select: { name: true },
    }),
    values.gradeId &&
      db.grade.findUniqueOrThrow({
        where: { id: values.gradeId },
        select: { name: true },
      }),
    values.productId &&
      db.teaProduct.findUniqueOrThrow({
        where: { id: values.productId },
        select: { title: true },
      }),
  ]);
  return {
    productId: values.productId,
    teaTypeId: values.teaTypeId,
    gradeId: values.gradeId,
    sku: values.sku,
    notes: values.notes,
    minimumUnit: values.minimumUnit,
    priceInrPerKg: values.priceInrPerKg?.toFixed(4) ?? null,
    minimumQuantity: values.minimumQuantity.toFixed(3),
    validFrom: dateOnly(values.validFrom),
    validUntil: dateOnly(values.validUntil),
    productTitle: product ? product.title : null,
    teaType: type.name,
    grade: grade ? grade.name : null,
  };
}

// Studio writes these snapshots from validated decimal and date fields.
export function storedRateTerms(value: Prisma.JsonValue): RateTerms {
  return value as unknown as RateTerms;
}

export function publishedRateValues(terms: RateTerms) {
  const {
    productId,
    teaTypeId,
    gradeId,
    sku,
    notes,
    minimumUnit,
    priceInrPerKg,
    minimumQuantity,
    validFrom,
    validUntil,
  } = terms;
  return {
    productId,
    teaTypeId,
    gradeId,
    sku,
    notes,
    minimumUnit,
    priceInrPerKg,
    minimumQuantity,
    validFrom: new Date(`${validFrom}T00:00:00.000Z`),
    validUntil: new Date(`${validUntil}T00:00:00.000Z`),
  };
}

export function rateTermsCurrent(
  terms: Pick<RateTerms, 'validFrom' | 'validUntil'>,
  now: Date,
) {
  const today = rateCalendarDay(now);
  return terms.validFrom <= today && today <= terms.validUntil;
}

export function eligibleRateProduct(
  rate: Pick<RateTerms, 'productId' | 'teaTypeId' | 'gradeId'>,
  product: {
    status: string;
    publishedAt: Date | null;
    teaTypeId: string;
    gradeId: string | null;
  } | null,
  now = new Date(),
) {
  return (
    !rate.productId ||
    (product !== null &&
      product.status === 'APPROVED' &&
      product.publishedAt !== null &&
      product.publishedAt <= now &&
      product.teaTypeId === rate.teaTypeId &&
      (!rate.gradeId || !product.gradeId || rate.gradeId === product.gradeId))
  );
}

export function rateConflict() {
  return new ApiProblem(
    'RATE_CONFLICT',
    'The rate changed or is unavailable for that action. Reload and try again.',
    409,
  );
}

export function rateTransaction<T>(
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
        throw rateConflict();
      throw error;
    });
}
