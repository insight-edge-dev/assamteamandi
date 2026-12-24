import { notifyOrganizationOwners } from '../account/notifications';
import { Injectable } from '@nestjs/common';
import { ApiProblem } from '../common/api-problem';
import { DatabaseService } from '../database/database.module';
import { lockPublicationCompany } from '../discovery/publication-lock';
import { Prisma, type ProductReview } from '../generated/prisma/client';
import {
  isPublished,
  productConflict,
  productTransaction,
  requireActiveTeaTaxonomy,
  storedProductSnapshot,
  type ProductSnapshot,
} from '../studio/product-publication';
import type {
  ProductReviewDecisionDto,
  ProductReviewQueryDto,
} from './product-review.dto';

const include = {
  product: {
    include: {
      organization: {
        select: { publicName: true, status: true, publishedAt: true },
      },
    },
  },
} as const;
type Review = Prisma.ProductReviewGetPayload<{ include: typeof include }>;
const genuine = { product: { organization: { isDemo: false } } } as const;
const submitted = { submittedAt: { not: null } } as const;

function event(row: ProductReview) {
  return {
    id: row.id,
    action: row.action,
    status: row.status,
    version: row.version,
    submittedAt: row.submittedAt!.toISOString(),
    reviewedAt: row.reviewedAt?.toISOString() ?? null,
    reviewerId: row.reviewerId,
    reason: row.reason,
  };
}

function summary(row: Review) {
  return {
    ...event(row),
    company: row.product.organization.publicName,
    title: row.title,
  };
}

function canApprove(row: Review) {
  return (
    row.status === 'IN_REVIEW' &&
    row.productUpdatedAt.getTime() === row.product.updatedAt.getTime() &&
    isPublished(row.product.organization) &&
    (row.previous
      ? isPublished(row.product)
      : row.product.status === 'IN_REVIEW')
  );
}

@Injectable()
export class ProductReviewService {
  constructor(private readonly db: DatabaseService) {}

  async queue(query: ProductReviewQueryDto) {
    const contains = (value: string) => ({
      contains: value.replace(/[\\%_]/g, '\\$&'),
      mode: 'insensitive' as const,
    });
    const where: Prisma.ProductReviewWhereInput = {
      ...submitted,
      status: query.status ?? 'IN_REVIEW',
      product: {
        organization: {
          isDemo: false,
          ...(query.company && { publicName: contains(query.company) }),
        },
      },
      ...(query.product && {
        OR: [
          { title: contains(query.product) },
          { product: { title: contains(query.product) } },
        ],
      }),
    };
    const db = this.db.client;
    const [rows, total] = await db.$transaction(
      [
        db.productReview.findMany({
          where,
          include,
          orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }],
          skip: (query.page - 1) * 20,
          take: 20,
        }),
        db.productReview.count({ where }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    return { items: rows.map(summary), total, page: query.page };
  }

  private async find(tx: Prisma.TransactionClient, id: string) {
    const row = await tx.productReview.findFirst({
      where: { id, ...genuine, ...submitted },
      include,
    });
    if (!row)
      throw new ApiProblem(
        'PRODUCT_REVIEW_NOT_FOUND',
        'Product review not found.',
        404,
      );
    return row;
  }

  private async describe(
    tx: Prisma.TransactionClient,
    fields: ProductSnapshot | null,
  ) {
    if (!fields) return null;
    const { title, description, specifications } = fields;
    const [type, origin, grade, processing] = await Promise.all([
      tx.teaType.findUnique({
        where: { id: fields.teaTypeId },
        select: { name: true },
      }),
      tx.region.findUnique({
        where: { id: fields.originId },
        select: { name: true },
      }),
      fields.gradeId
        ? tx.grade.findUnique({
            where: { id: fields.gradeId },
            select: { name: true },
          })
        : null,
      fields.processingMethodId
        ? tx.processingMethod.findUnique({
            where: { id: fields.processingMethodId },
            select: { name: true },
          })
        : null,
    ]);
    return {
      title,
      description,
      specifications,
      teaType: type?.name ?? 'Unavailable',
      origin: origin?.name ?? 'Unavailable',
      grade: fields.gradeId ? (grade?.name ?? 'Unavailable') : null,
      processingMethod: fields.processingMethodId
        ? (processing?.name ?? 'Unavailable')
        : null,
    };
  }

  async detail(id: string) {
    const db = this.db.client;
    return db.$transaction(
      async (tx) => {
        const row = await this.find(tx, id);
        const [current, proposed, history, links] = await Promise.all([
          this.describe(tx, storedProductSnapshot(row.previous)),
          this.describe(tx, storedProductSnapshot(row.proposed)),
          tx.productReview.findMany({
            where: {
              productId: row.productId,
              organizationId: row.organizationId,
              ...submitted,
            },
            orderBy: { version: 'desc' },
            take: 50,
          }),
          tx.teaProductMedia.findMany({
            where: {
              productId: row.productId,
              organizationId: row.organizationId,
            },
            orderBy: [{ sortOrder: 'asc' }, { mediaAssetId: 'asc' }],
            select: {
              mediaAsset: {
                select: {
                  originalFileName: true,
                  altText: true,
                  status: true,
                  reviews: {
                    orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }],
                    take: 1,
                    select: { id: true, status: true },
                  },
                },
              },
            },
          }),
        ]);
        return {
          ...summary(row),
          current,
          proposed,
          history: history.map(event),
          approvalAvailable: canApprove(row),
          media: links.map(({ mediaAsset: asset }) => ({
            label: asset.originalFileName ?? asset.altText,
            status: asset.status,
            reviewId: asset.reviews[0]?.id ?? null,
            reviewStatus: asset.reviews[0]?.status ?? null,
          })),
        };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }

  async decide(id: string, actor: string, input: ProductReviewDecisionDto) {
    const reason = input.reason?.trim() || null;
    if (input.decision !== 'APPROVED' && !reason)
      throw new ApiProblem(
        'REVIEW_REASON_REQUIRED',
        'Enter a reason for this decision.',
        422,
      );
    return productTransaction(this.db.client, async (tx) => {
      const row = await this.find(tx, id);
      if (
        row.status !== 'IN_REVIEW' ||
        row.version !== input.version ||
        row.product.updatedAt.getTime() !== row.productUpdatedAt.getTime()
      )
        throw productConflict();
      if (
        !(await tx.adminAccess.findFirst({
          where: { userId: actor, revokedAt: null, user: { status: 'ACTIVE' } },
          select: { userId: true },
        }))
      )
        throw new ApiProblem(
          'ADMIN_ACCESS_DENIED',
          'Administrator access is required.',
          403,
        );
      if (
        row.submittedById === actor ||
        (await tx.organizationMembership.findUnique({
          where: {
            organizationId_userId: {
              organizationId: row.organizationId,
              userId: actor,
            },
          },
          select: { userId: true },
        }))
      )
        throw new ApiProblem(
          'REVIEW_CONFLICT_OF_INTEREST',
          'A business member cannot review their own listing.',
          403,
        );
      const reviewedAt = new Date();
      const where = {
        id: row.productId,
        organizationId: row.organizationId,
        updatedAt: row.productUpdatedAt,
      };
      if (input.decision === 'APPROVED') {
        if (!canApprove(row))
          throw new ApiProblem(
            'PRODUCT_PUBLICATION_LOCKED',
            'The company or product is no longer eligible for this decision.',
            409,
          );
        await lockPublicationCompany(tx, row.organizationId);
        if (row.action === 'ARCHIVE') {
          await tx.teaProduct.update({
            where,
            data: { status: 'ARCHIVED', publishedAt: null },
          });
        } else {
          const proposal = storedProductSnapshot(row.proposed);
          if (!proposal) throw productConflict();
          await requireActiveTeaTaxonomy(tx, proposal);
          await tx.teaProduct.update({
            where,
            data: {
              ...proposal,
              status: 'APPROVED',
              publishedAt: row.product.publishedAt ?? reviewedAt,
            },
          });
        }
      } else if (!row.previous && row.product.status === 'IN_REVIEW') {
        await tx.teaProduct.update({
          where,
          data: {
            status: input.decision === 'REJECTED' ? 'REJECTED' : 'DRAFT',
          },
        });
      }
      await tx.productReview.update({
        where: { id, status: 'IN_REVIEW', version: input.version },
        data: { status: input.decision, reviewedAt, reviewerId: actor, reason },
      });
      await notifyOrganizationOwners(tx, row.organizationId, {
        type:
          input.decision === 'APPROVED'
            ? 'PUBLICATION_APPROVED'
            : input.decision === 'REJECTED'
              ? 'PUBLICATION_REJECTED'
              : 'CORRECTION_REQUESTED',
        params: {
          company: row.product.organization.publicName,
          product: row.title,
          reason: reason ?? undefined,
        },
        destination: `/studio/${row.organizationId}/teas`,
        entity: { type: 'ProductReview', id },
        dedupeKey: `product-decision:${id}:${input.version}`,
      });
    });
  }
}
