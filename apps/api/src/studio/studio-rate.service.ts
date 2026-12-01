import { Injectable } from '@nestjs/common';
import type { Principal } from '../auth/auth.guards';
import { requireVerifiedIdentity } from '../auth/identity-policy';
import { ApiProblem } from '../common/api-problem';
import { DatabaseService } from '../database/database.module';
import { Prisma } from '../generated/prisma/client';
import { isPublished } from './product-publication';
import type { StudioRateInputDto } from './studio-rate.dto';
import { dateOnly, rateCalendarDay } from '../rates/rate-policy';
import {
  eligibleRateProduct,
  rateConflict,
  rateProductState,
  rateTerms,
  rateTransaction,
  storedRateTerms,
  type RateTerms,
} from '../rates/rate-review-state';
const businessState = { status: true, publishedAt: true } as const;
const include = {
  product: { select: rateProductState },
  reviews: { orderBy: { version: 'desc' }, take: 1 },
} as const;
type Rate = Prisma.WholesaleRateGetPayload<{ include: typeof include }>;
type Company = { status: string; publishedAt: Date | null };
const editable = (company: Company) =>
  ['DRAFT', 'REJECTED', 'APPROVED'].includes(company.status);
const unavailable = () =>
  new ApiProblem('RATE_NOT_FOUND', 'The business or rate was not found.', 404);
const invalidDates = () =>
  new ApiProblem(
    'RATE_INVALID_VALIDITY',
    'Choose a valid start date and an end date on or after it.',
    422,
  );

function parseDate(value: string) {
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || dateOnly(parsed) !== value)
    throw invalidDates();
  return parsed;
}

async function proposalProduct(
  db: Prisma.TransactionClient,
  organizationId: string,
  productId: string | null,
) {
  return productId
    ? db.teaProduct.findUnique({
        where: { id_organizationId: { id: productId, organizationId } },
        select: rateProductState,
      })
    : null;
}

const feedbackStatus = (status: string | undefined) =>
  status === 'CHANGES_REQUESTED' || status === 'REJECTED' ? status : null;

async function summary(
  db: Prisma.TransactionClient,
  rate: Rate,
  company: Company,
  now = new Date(),
) {
  const review = rate.reviews[0];
  const feedback = feedbackStatus(review?.status);
  const hasPublishedVersion = rate.status === 'APPROVED';
  const proposed =
    hasPublishedVersion &&
    review &&
    (review.status === 'DRAFT' || review.status === 'IN_REVIEW' || feedback)
      ? storedRateTerms(review.proposed)
      : null;
  const terms = proposed ?? {
    productId: rate.productId,
    teaTypeId: rate.teaTypeId,
    gradeId: rate.gradeId,
    sku: rate.sku,
    notes: rate.notes,
    minimumUnit: rate.minimumUnit,
    priceInrPerKg: rate.priceInrPerKg?.toFixed(4) ?? null,
    minimumQuantity: rate.minimumQuantity.toFixed(3),
    validFrom: dateOnly(rate.validFrom),
    validUntil: dateOnly(rate.validUntil),
  };
  const expired = terms.validUntil < rateCalendarDay(now);
  const status = (proposed ? review?.status : rate.status) ?? rate.status;
  const draft = status === 'DRAFT' && !feedback;
  const canEdit =
    rate.status !== 'ARCHIVED' &&
    editable(company) &&
    (draft || Boolean(feedback));
  const product = proposed
    ? await proposalProduct(db, rate.organizationId, proposed.productId)
    : rate.product;
  return {
    ...terms,
    id: rate.id,
    organizationId: rate.organizationId,
    status:
      rate.status === 'ARCHIVED'
        ? 'ARCHIVED'
        : (feedback ?? (expired ? 'EXPIRED' : status)),
    currency: 'INR' as const,
    lastConfirmedAt:
      (proposed ? review?.submittedAt : rate.lastConfirmedAt)?.toISOString() ??
      null,
    createdAt: rate.createdAt.toISOString(),
    updatedAt: rate.updatedAt.toISOString(),
    reviewerReason:
      feedback && rate.status !== 'ARCHIVED' ? (review?.reason ?? null) : null,
    currentApproved: proposed
      ? {
          priceInrPerKg: rate.priceInrPerKg?.toFixed(4) ?? null,
          minimumQuantity: rate.minimumQuantity.toFixed(3),
          minimumUnit: rate.minimumUnit,
          validFrom: dateOnly(rate.validFrom),
          validUntil: dateOnly(rate.validUntil),
          expired: dateOnly(rate.validUntil) < rateCalendarDay(now),
        }
      : null,
    canEdit,
    canRevise: hasPublishedVersion && !proposed && editable(company),
    canSubmit:
      canEdit &&
      draft &&
      !expired &&
      isPublished(company) &&
      eligibleRateProduct(terms, product, now),
    canWithdraw: status === 'IN_REVIEW',
    canArchive: status === 'DRAFT',
    canUnpublish: hasPublishedVersion,
  };
}

@Injectable()
export class StudioRateService {
  constructor(private readonly db: DatabaseService) {}

  private async company(
    db: Prisma.TransactionClient,
    principal: Principal,
    organizationId: string,
  ) {
    requireVerifiedIdentity(principal.user);
    if (!principal.account) throw unavailable();
    const company = await db.organization.findFirst({
      where: {
        id: organizationId,
        isDemo: false,
        memberships: {
          some: {
            userId: principal.account.id,
            role: 'OWNER',
            user: { status: 'ACTIVE' },
          },
        },
      },
      select: businessState,
    });
    if (!company) throw unavailable();
    return company;
  }

  private async validateClassification(
    db: Prisma.TransactionClient,
    organizationId: string,
    {
      productId,
      teaTypeId,
      gradeId,
    }: {
      productId?: string | null;
      teaTypeId: string;
      gradeId?: string | null;
    },
  ) {
    const [type, grade, product] = await Promise.all([
      db.teaType.findFirst({
        where: { id: teaTypeId, isActive: true },
        select: { id: true },
      }),
      gradeId
        ? db.grade.findFirst({
            where: { id: gradeId, isActive: true },
            select: { id: true },
          })
        : null,
      productId
        ? db.teaProduct.findFirst({
            where: {
              id: productId,
              organizationId,
              status: { not: 'ARCHIVED' },
            },
            select: rateProductState,
          })
        : null,
    ]);
    if (!type || (gradeId && !grade))
      throw new ApiProblem(
        'INVALID_TEA_TAXONOMY',
        'Choose an active tea type and grade.',
        422,
      );
    if (
      productId &&
      (!product ||
        product.teaTypeId !== teaTypeId ||
        (gradeId && product.gradeId && gradeId !== product.gradeId))
    )
      throw new ApiProblem(
        'RATE_INVALID_PRODUCT',
        'Choose an active product from this company with matching tea classifications.',
        422,
      );
  }

  private async values(
    db: Prisma.TransactionClient,
    organizationId: string,
    input: StudioRateInputDto,
  ) {
    const validFrom = parseDate(input.validFrom);
    const validUntil = parseDate(input.validUntil);
    if (validFrom > validUntil) throw invalidDates();
    const minimumQuantity = new Prisma.Decimal(input.minimumQuantity);
    if (!minimumQuantity.gt(0))
      throw new ApiProblem(
        'RATE_INVALID_MINIMUM',
        'Enter a minimum quantity greater than zero.',
        422,
      );
    if (input.notes?.includes('\0') || input.sku?.includes('\0'))
      throw new ApiProblem(
        'RATE_INVALID_TERMS',
        'Remove invalid characters from the rate details.',
        422,
      );
    await this.validateClassification(db, organizationId, input);
    return {
      teaTypeId: input.teaTypeId,
      productId: input.productId ?? null,
      gradeId: input.gradeId ?? null,
      sku: input.sku ?? null,
      notes: input.notes ?? null,
      validFrom,
      validUntil,
      priceInrPerKg:
        input.priceInrPerKg == null
          ? null
          : new Prisma.Decimal(input.priceInrPerKg),
      minimumQuantity,
      minimumUnit: input.minimumUnit,
    };
  }

  list(principal: Principal, organizationId: string) {
    return this.db.client.$transaction(
      async (db) => {
        const company = await this.company(db, principal, organizationId);
        const rates = await db.wholesaleRate.findMany({
          where: { organizationId },
          include,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        });
        const now = new Date();
        return Promise.all(
          rates.map((rate) => summary(db, rate, company, now)),
        );
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }

  save(
    principal: Principal,
    organizationId: string,
    input: StudioRateInputDto,
    id?: string,
  ) {
    return rateTransaction(this.db.client, async (db) => {
      const company = await this.company(db, principal, organizationId);
      if (!editable(company)) throw rateConflict();
      const rate = id ? await this.find(db, organizationId, id) : null;
      const review = rate?.reviews[0];
      if (
        rate &&
        rate.status !== 'DRAFT' &&
        (rate.status !== 'APPROVED' || review?.status === 'IN_REVIEW')
      )
        throw rateConflict();
      const values = await this.values(db, organizationId, input);
      if (rate) {
        if (rate.status === 'APPROVED') {
          const proposed = await rateTerms(db, values);
          if (review?.status === 'DRAFT') {
            await db.rateReview.update({
              where: { id: review.id, status: 'DRAFT' },
              data: {
                proposed,
                productTitle: proposed.productTitle,
                submittedById: principal.account!.id,
              },
            });
          } else {
            await this.openReview(db, rate, proposed, principal.account!.id);
          }
          return summary(
            db,
            await this.find(db, organizationId, rate.id),
            company,
          );
        }
        if (feedbackStatus(review?.status)) {
          await this.openReview(
            db,
            rate,
            await rateTerms(db, values),
            principal.account!.id,
          );
        }
      }
      const result = id
        ? await db.wholesaleRate.update({
            where: { id, organizationId, status: 'DRAFT' },
            data: { ...values, lastConfirmedAt: null },
            include,
          })
        : await db.wholesaleRate.create({
            data: { ...values, organizationId },
            include,
          });
      return summary(db, result, company);
    });
  }

  private async find(
    db: Prisma.TransactionClient,
    organizationId: string,
    id: string,
  ) {
    const rate = await db.wholesaleRate.findFirst({
      where: { id, organizationId },
      include,
    });
    if (!rate) throw unavailable();
    return rate;
  }

  private openReview(
    db: Prisma.TransactionClient,
    rate: Rate,
    terms: RateTerms,
    actor: string,
  ) {
    return db.rateReview.create({
      data: {
        organizationId: rate.organizationId,
        rateId: rate.id,
        version: (rate.reviews[0]?.version ?? 0) + 1,
        status: 'DRAFT',
        rateUpdatedAt: rate.updatedAt,
        proposed: terms,
        productTitle: terms.productTitle,
        submittedById: actor,
      },
    });
  }

  changeStatus(
    principal: Principal,
    organizationId: string,
    id: string,
    action: 'submit' | 'withdraw' | 'archive' | 'unpublish',
  ) {
    return rateTransaction(this.db.client, async (db) => {
      const company = await this.company(db, principal, organizationId);
      const rate = await this.find(db, organizationId, id);
      const review = rate.reviews[0];
      const revision = rate.status === 'APPROVED';
      const now = new Date();
      if (action === 'submit') {
        if (
          revision
            ? review?.status !== 'DRAFT'
            : rate.status !== 'DRAFT' || feedbackStatus(review?.status)
        )
          throw rateConflict();
        const proposed =
          revision && review
            ? storedRateTerms(review.proposed)
            : await rateTerms(db, rate);
        if (proposed.validUntil < rateCalendarDay(now))
          throw new ApiProblem(
            'RATE_EXPIRED',
            'Set a current end date before submitting this rate.',
            409,
          );
        const product = revision
          ? await proposalProduct(db, organizationId, proposed.productId)
          : rate.product;
        if (
          !isPublished(company) ||
          !eligibleRateProduct(proposed, product, now)
        )
          throw new ApiProblem(
            'RATE_PUBLICATION_LOCKED',
            'Publish the company and any linked product before submitting this rate.',
            409,
          );
        await this.validateClassification(db, organizationId, proposed);
        const base = revision
          ? rate
          : await db.wholesaleRate.update({
              where: { id, organizationId, status: 'DRAFT' },
              data: { status: 'IN_REVIEW', lastConfirmedAt: now },
            });
        const draft =
          review?.status === 'DRAFT'
            ? review
            : await this.openReview(db, rate, proposed, principal.account!.id);
        await db.rateReview.update({
          where: { id: draft.id, status: 'DRAFT' },
          data: {
            status: 'IN_REVIEW',
            submittedAt: now,
            submittedById: principal.account!.id,
            rateUpdatedAt: base.updatedAt,
            proposed,
            productTitle: proposed.productTitle,
            previous: revision ? await rateTerms(db, rate) : Prisma.DbNull,
          },
        });
      } else if (action === 'withdraw') {
        if (
          revision
            ? review?.status !== 'IN_REVIEW'
            : rate.status !== 'IN_REVIEW'
        )
          throw rateConflict();
        if (review?.status === 'IN_REVIEW') {
          await db.rateReview.update({
            where: { id: review.id, status: 'IN_REVIEW' },
            data: { status: 'WITHDRAWN' },
          });
        }
        if (revision && review) {
          await this.openReview(
            db,
            rate,
            storedRateTerms(review.proposed),
            principal.account!.id,
          );
        } else {
          await db.wholesaleRate.update({
            where: { id, organizationId, status: 'IN_REVIEW' },
            data: { status: 'DRAFT' },
          });
        }
      } else {
        if (
          action === 'archive'
            ? revision
              ? review?.status !== 'DRAFT'
              : rate.status !== 'DRAFT'
            : !revision
        )
          throw rateConflict();
        if (review?.status === 'DRAFT' || review?.status === 'IN_REVIEW') {
          await db.rateReview.update({
            where: { id: review.id, status: review.status },
            data: { status: 'WITHDRAWN' },
          });
        }
        if (!revision || action === 'unpublish') {
          await db.wholesaleRate.update({
            where: { id, organizationId, status: rate.status },
            data: { status: 'ARCHIVED' },
          });
        }
      }
      return summary(db, await this.find(db, organizationId, id), company, now);
    });
  }
}
