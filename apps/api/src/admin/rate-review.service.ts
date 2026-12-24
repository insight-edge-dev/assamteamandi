import { notifyOrganizationOwners } from '../account/notifications';
import { Injectable } from '@nestjs/common';
import { ApiProblem } from '../common/api-problem';
import { DatabaseService } from '../database/database.module';
import { lockPublicationCompany } from '../discovery/publication-lock';
import { Prisma, type RateReview } from '../generated/prisma/client';
import {
  eligibleRateProduct,
  publishedRateValues,
  rateConflict,
  rateProductState,
  rateTermsCurrent,
  rateTransaction,
  storedRateTerms,
} from '../rates/rate-review-state';
import { eligibleBusiness } from '../verification/verification-policy';
import type { ProductReviewDecisionDto } from './product-review.dto';
import type { RateReviewQueryDto } from './rate-review.dto';

const include = {
  rate: {
    include: {
      organization: {
        select: {
          publicName: true,
          status: true,
          publishedAt: true,
          isDemo: true,
        },
      },
    },
  },
} as const;
type Review = Prisma.RateReviewGetPayload<{ include: typeof include }>;
const submitted = { submittedAt: { not: null } };
const genuine = { isDemo: false } as const;
const pageSize = 20;

function event(review: RateReview) {
  return {
    id: review.id,
    version: review.version,
    status: review.status,
    submittedById: review.submittedById,
    submittedAt: review.submittedAt!.toISOString(),
    reviewedAt: review.reviewedAt?.toISOString() ?? null,
    reviewerId: review.reviewerId,
    reason: review.reason,
  };
}

function item(review: Review) {
  const terms = storedRateTerms(review.proposed);
  return {
    ...event(review),
    rateId: review.rateId,
    company: review.rate.organization.publicName,
    title: terms.productTitle ?? terms.teaType,
  };
}

@Injectable()
export class RateReviewService {
  constructor(private readonly db: DatabaseService) {}

  queue({ company, product, page, status = 'IN_REVIEW' }: RateReviewQueryDto) {
    const where: Prisma.RateReviewWhereInput = {
      ...submitted,
      status,
      rate: {
        organization: {
          ...genuine,
          ...(company && {
            publicName: { contains: company, mode: 'insensitive' },
          }),
        },
      },
      ...(product && {
        productTitle: { contains: product, mode: 'insensitive' },
      }),
    };
    const db = this.db.client;
    return db.$transaction(
      async (tx) => {
        const [rows, total] = await Promise.all([
          tx.rateReview.findMany({
            where,
            include,
            orderBy: [{ submittedAt: 'asc' }, { id: 'asc' }],
            skip: (page - 1) * pageSize,
            take: pageSize,
          }),
          tx.rateReview.count({ where }),
        ]);
        return { items: rows.map(item), total, page };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }

  private async find(tx: Prisma.TransactionClient, id: string) {
    const review = await tx.rateReview.findFirst({
      where: { id, ...submitted, rate: { organization: genuine } },
      include,
    });
    if (!review)
      throw new ApiProblem(
        'RATE_REVIEW_NOT_FOUND',
        'Rate submission was not found.',
        404,
      );
    return review;
  }

  private async approvalAvailable(
    tx: Prisma.TransactionClient,
    review: Review,
    now: Date,
  ) {
    const terms = storedRateTerms(review.proposed);
    if (
      !eligibleBusiness(review.rate.organization, now) ||
      !rateTermsCurrent(terms, now)
    )
      return false;
    const [product, type, grade] = await Promise.all([
      terms.productId
        ? tx.teaProduct.findUnique({
            where: {
              id_organizationId: {
                id: terms.productId,
                organizationId: review.organizationId,
              },
            },
            select: rateProductState,
          })
        : null,
      tx.teaType.findFirst({
        where: { id: terms.teaTypeId, isActive: true },
        select: { id: true },
      }),
      terms.gradeId
        ? tx.grade.findFirst({
            where: { id: terms.gradeId, isActive: true },
            select: { id: true },
          })
        : null,
    ]);
    return Boolean(
      type &&
      (!terms.gradeId || grade) &&
      eligibleRateProduct(terms, product, now),
    );
  }

  detail(id: string) {
    return this.db.client.$transaction(
      async (tx) => {
        const review = await this.find(tx, id);
        const history = await tx.rateReview.findMany({
          where: { rateId: review.rateId, ...submitted },
          orderBy: { version: 'desc' },
        });
        return {
          ...item(review),
          current: review.previous ? storedRateTerms(review.previous) : null,
          proposed: storedRateTerms(review.proposed),
          history: history.map(event),
          approvalAvailable:
            review.status === 'IN_REVIEW' &&
            (await this.approvalAvailable(tx, review, new Date())),
        };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }

  decide(id: string, actor: string, input: ProductReviewDecisionDto) {
    const reason = input.reason?.trim() || null;
    if ((input.decision !== 'APPROVED' && !reason) || reason?.includes('\0')) {
      throw new ApiProblem(
        'REVIEW_REASON_REQUIRED',
        'Enter a valid reason for this decision.',
        422,
      );
    }
    return rateTransaction(this.db.client, async (tx) => {
      const grants = await tx.$queryRaw<{ userId: string }[]>`
        SELECT a."userId" FROM "AdminAccess" a JOIN "AppUser" u ON u.id = a."userId"
        WHERE a."userId" = ${actor}::uuid AND a."revokedAt" IS NULL AND u.status = 'ACTIVE'
        FOR SHARE OF a, u
      `;
      if (!grants.length) {
        throw new ApiProblem(
          'ADMIN_ACCESS_DENIED',
          'Administrator access is required.',
          403,
        );
      }
      const review = await this.find(tx, id);
      const expected = review.previous ? 'APPROVED' : 'IN_REVIEW';
      if (
        review.status !== 'IN_REVIEW' ||
        review.version !== input.version ||
        review.rate.status !== expected ||
        review.rate.updatedAt.getTime() !== review.rateUpdatedAt.getTime()
      )
        throw rateConflict();
      if (
        review.submittedById === actor ||
        (await tx.organizationMembership.findUnique({
          where: {
            organizationId_userId: {
              organizationId: review.organizationId,
              userId: actor,
            },
          },
          select: { userId: true },
        }))
      ) {
        throw new ApiProblem(
          'REVIEW_CONFLICT_OF_INTEREST',
          'A business member cannot review their own rate.',
          403,
        );
      }
      const now = new Date();
      if (input.decision === 'APPROVED') {
        if (!(await this.approvalAvailable(tx, review, now))) {
          throw new ApiProblem(
            'RATE_PUBLICATION_LOCKED',
            'The company, linked product or rate dates are ineligible for approval.',
            409,
          );
        }
        await lockPublicationCompany(tx, review.organizationId);
        await tx.wholesaleRate.update({
          where: {
            id: review.rateId,
            organizationId: review.organizationId,
            status: expected,
            updatedAt: review.rateUpdatedAt,
          },
          data: {
            ...publishedRateValues(storedRateTerms(review.proposed)),
            status: 'APPROVED',
            lastConfirmedAt: review.submittedAt!,
            updatedAt: new Date(
              Math.max(now.getTime(), review.rateUpdatedAt.getTime() + 1),
            ),
          },
        });
      } else if (expected === 'IN_REVIEW') {
        await tx.wholesaleRate.update({
          where: {
            id: review.rateId,
            organizationId: review.organizationId,
            status: expected,
            updatedAt: review.rateUpdatedAt,
          },
          data: { status: 'DRAFT' },
        });
      }
      await tx.rateReview.update({
        where: { id, status: 'IN_REVIEW', version: input.version },
        data: {
          status: input.decision,
          reviewerId: actor,
          reviewedAt: now,
          reason,
        },
      });
    });
  }

  /**
   * Removes a published supplier quote from public view (S81). Narrow: only an
   * APPROVED quote moves to ARCHIVED; nothing is deleted, the business keeps
   * its record and can submit a new quote, and a pending revision is
   * withdrawn. Each takedown is stored with the administrator and reason.
   */
  takedown(rateId: string, actor: string, reason: string) {
    return rateTransaction(this.db.client, async (tx) => {
      const grants = await tx.$queryRaw<{ userId: string }[]>`
        SELECT a."userId" FROM "AdminAccess" a JOIN "AppUser" u ON u.id = a."userId"
        WHERE a."userId" = ${actor}::uuid AND a."revokedAt" IS NULL AND u.status = 'ACTIVE'
        FOR SHARE OF a, u
      `;
      if (!grants.length)
        throw new ApiProblem(
          'ADMIN_ACCESS_DENIED',
          'Administrator access is required.',
          403,
        );
      const rate = await tx.wholesaleRate.findFirst({
        where: { id: rateId, organization: genuine },
        select: {
          id: true,
          organizationId: true,
          status: true,
          updatedAt: true,
        },
      });
      if (!rate)
        throw new ApiProblem('RATE_NOT_FOUND', 'Rate was not found.', 404);
      if (rate.status !== 'APPROVED')
        throw new ApiProblem(
          'RATE_NOT_PUBLISHED',
          'Only a published quote can be taken down.',
          409,
        );
      await lockPublicationCompany(tx, rate.organizationId);
      const moved = await tx.wholesaleRate.updateMany({
        where: {
          id: rate.id,
          organizationId: rate.organizationId,
          status: 'APPROVED',
          updatedAt: rate.updatedAt,
        },
        data: {
          status: 'ARCHIVED',
          updatedAt: new Date(
            Math.max(Date.now(), rate.updatedAt.getTime() + 1),
          ),
        },
      });
      if (moved.count !== 1) throw rateConflict();
      // A correction awaiting review is closed with the quote, exactly as the
      // supplier's own unpublish does; the takedown row records the reason.
      await tx.rateReview.updateMany({
        where: {
          rateId: rate.id,
          organizationId: rate.organizationId,
          status: { in: ['DRAFT', 'IN_REVIEW'] },
        },
        data: { status: 'WITHDRAWN' },
      });
      const takedown = await tx.wholesaleRateTakedown.create({
        data: {
          rateId: rate.id,
          organizationId: rate.organizationId,
          actorId: actor,
          reason,
        },
        select: {
          id: true,
          rate: { select: { organization: { select: { publicName: true } } } },
        },
      });
      await notifyOrganizationOwners(tx, rate.organizationId, {
        type: 'SUPPLIER_QUOTE_UNPUBLISHED',
        // The takedown reason is an internal audit field and may hold a
        // reporter's details, so owners get the fixed text (finding 10).
        params: { company: takedown.rate.organization.publicName },
        destination: `/studio/${rate.organizationId}/rates`,
        entity: { type: 'WholesaleRate', id: rate.id },
        dedupeKey: `rate-takedown:${takedown.id}`,
      });
      return { organizationId: rate.organizationId };
    });
  }
}
