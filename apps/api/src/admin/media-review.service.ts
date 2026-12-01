import { Injectable } from '@nestjs/common';
import { ApiProblem } from '../common/api-problem';
import { DatabaseService } from '../database/database.module';
import { lockPublicationCompany } from '../discovery/publication-lock';
import {
  Prisma,
  type MediaAsset,
  type MediaReview,
} from '../generated/prisma/client';
import { MediaStorageRouter } from '../studio/media.storage';
import { PrivateEvidenceStore } from '../studio/private-evidence.store';
import { brochureRelease, stagingBrochureKey } from '../studio/brochure-policy';
import type {
  MediaReviewDecisionDto,
  MediaReviewQueryDto,
} from './media-review.dto';

const publicAsset = { status: 'APPROVED', visibility: 'PUBLIC' } as const;
const attached = {
  organization: {
    select: { publicName: true, status: true, publishedAt: true },
  },
  organizationMedia: true,
  productMedia: {
    include: {
      product: { select: { title: true, status: true, publishedAt: true } },
    },
  },
} as const;
const include = { asset: { include: attached } } as const;
const genuine = {
  asset: {
    provider: { not: null },
    category: { not: null },
    organization: { isDemo: false },
  },
} as const;
type Asset = Prisma.MediaAssetGetPayload<{ include: typeof attached }>;
type Review = Prisma.MediaReviewGetPayload<{ include: typeof include }>;
const missing = () =>
  new ApiProblem('MEDIA_REVIEW_NOT_FOUND', 'Media review not found.', 404);
const stale = () =>
  new ApiProblem(
    'MEDIA_CONFLICT',
    'This media changed. Reload before reviewing.',
    409,
  );
const unavailable = () =>
  new ApiProblem(
    'MEDIA_PUBLICATION_LOCKED',
    'The company, product or replacement is no longer eligible for publication.',
    409,
  );
const live = (row: { status: string; publishedAt: Date | null }) =>
  row.status === 'APPROVED' &&
  Boolean(row.publishedAt && row.publishedAt <= new Date());

function event(row: MediaReview) {
  return {
    id: row.id,
    action: row.action,
    status: row.status,
    submittedAt: row.submittedAt.toISOString(),
    reviewedAt: row.reviewedAt?.toISOString() ?? null,
    reviewerId: row.reviewerId,
    reason: row.reason,
  };
}

function file(row: MediaAsset | null) {
  if (!row) return null;
  return {
    fileName: row.originalFileName ?? '',
    altText: row.altText,
    mimeType: row.mimeType,
    byteSize: row.byteSize,
    width: row.width,
    height: row.height,
  };
}

function summary(row: Review) {
  return {
    ...event(row),
    company: row.asset.organization.publicName,
    category: row.asset.category!,
    product: row.asset.productMedia[0]?.product.title ?? null,
  };
}

function scope(asset: Asset) {
  if (
    asset.category === 'PRODUCT' &&
    asset.productMedia.length === 1 &&
    !asset.organizationMedia.length
  )
    return { product: asset.productMedia[0]!, organization: null };
  if (
    asset.category !== 'PRODUCT' &&
    !asset.productMedia.length &&
    asset.organizationMedia.length === 1 &&
    asset.organizationMedia[0]!.purpose === asset.category
  )
    return { product: null, organization: asset.organizationMedia[0]! };
  throw unavailable();
}

@Injectable()
export class MediaReviewService {
  constructor(
    private readonly db: DatabaseService,
    private readonly storage: MediaStorageRouter,
    private readonly scanner: PrivateEvidenceStore,
  ) {}

  async queue(query: MediaReviewQueryDto) {
    const where = {
      status: query.status ?? 'IN_REVIEW',
      asset: {
        ...genuine.asset,
        category: query.category ?? genuine.asset.category,
        organization: {
          isDemo: false,
          ...(query.search && {
            publicName: {
              contains: query.search,
              mode: 'insensitive' as const,
            },
          }),
        },
      },
    };
    const [rows, total] = await this.db.client.$transaction(
      [
        this.db.client.mediaReview.findMany({
          where,
          include,
          orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }],
          skip: (query.page - 1) * 20,
          take: 20,
        }),
        this.db.client.mediaReview.count({ where }),
      ],
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
    return { items: rows.map(summary), total, page: query.page };
  }

  private async find(db: Prisma.TransactionClient, id: string) {
    const row = await db.mediaReview.findFirst({
      where: { id, ...genuine },
      include,
    });
    if (!row) throw missing();
    return row;
  }

  private async comparison(db: Prisma.TransactionClient, row: Review) {
    if (row.action === 'REMOVE') return row.asset;
    if (!row.asset.replacesAssetId) return null;
    const previous = await db.mediaAsset.findFirst({
      where: {
        id: row.asset.replacesAssetId,
        organizationId: row.organizationId,
        category: row.asset.category,
        provider: { not: null },
      },
      include: attached,
    });
    if (!previous) return null;
    const currentScope = scope(row.asset);
    const priorScope = scope(previous);
    if (currentScope.product?.productId !== priorScope.product?.productId)
      return null;
    return previous;
  }

  async detail(id: string) {
    const row = await this.find(this.db.client, id);
    const current = await this.comparison(this.db.client, row);
    const release = brochureRelease();
    const scanReady =
      row.asset.mimeType !== 'application/pdf' ||
      (release !== null &&
        (release !== 'staging' ||
          (row.asset.provider === 'CLOUDINARY' &&
            row.asset.sha256 &&
            row.asset.storageKey ===
              stagingBrochureKey(
                row.organizationId,
                row.assetId,
                row.asset.sha256,
              ))) &&
        (await this.scanner.reviewAvailable()));
    const location = scope(row.asset);
    const eligible =
      live(row.asset.organization) &&
      (!location.product || live(location.product.product));
    const history = await this.db.client.mediaReview.findMany({
      where: {
        organizationId: row.organizationId,
        assetId: { in: [row.assetId, ...(current ? [current.id] : [])] },
      },
      orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }],
      take: 50,
    });
    const approvalBlock =
      row.action === 'REMOVE'
        ? null
        : !eligible
          ? 'The company and any linked product must be published first.'
          : !scanReady
            ? 'Brochure scanning is unavailable.'
            : row.asset.replacesAssetId &&
                (!current ||
                  current.status !== 'APPROVED' ||
                  current.visibility !== 'PUBLIC' ||
                  current.removalRequestedAt)
              ? 'The previous asset is no longer available for replacement.'
              : null;
    return {
      ...summary(row),
      version: row.assetUpdatedAt.toISOString(),
      current: file(current),
      proposed: row.action === 'PUBLISH' ? file(row.asset) : null,
      approvalAvailable: row.status === 'IN_REVIEW' && !approvalBlock,
      approvalBlock,
      history: history.map(event),
    };
  }

  private async verified(asset: Asset) {
    const data = await this.storage.readVerified(
      asset,
      scope(asset).product?.productId,
    );
    if (data.mimeType === 'application/pdf')
      await this.scanner.requireSafeBrochure(data.bytes);
    return data;
  }

  async content(id: string, target: 'current' | 'proposed') {
    const row = await this.find(this.db.client, id);
    const asset =
      target === 'current'
        ? await this.comparison(this.db.client, row)
        : row.action === 'PUBLISH'
          ? row.asset
          : null;
    if (!asset) throw missing();
    return this.verified(asset);
  }

  private async assertPending(
    db: Prisma.TransactionClient,
    row: Review,
    actor: string,
    version: string,
  ) {
    if (
      row.status !== 'IN_REVIEW' ||
      row.assetUpdatedAt.toISOString() !== version ||
      row.asset.updatedAt.getTime() !== row.assetUpdatedAt.getTime() ||
      (row.action === 'PUBLISH'
        ? row.asset.status !== 'IN_REVIEW' || row.asset.visibility !== 'PRIVATE'
        : row.asset.status !== 'APPROVED' ||
          row.asset.visibility !== 'PUBLIC' ||
          !row.asset.removalRequestedAt)
    )
      throw stale();
    if (
      row.asset.uploadedByUserId === actor ||
      (await db.organizationMembership.findUnique({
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
        'A business member cannot decide their own media submission.',
        403,
      );
    if (
      !(await db.adminAccess.findFirst({
        where: { userId: actor, revokedAt: null, user: { status: 'ACTIVE' } },
        select: { userId: true },
      }))
    )
      throw new ApiProblem(
        'ADMIN_ACCESS_DENIED',
        'Administrator access is required.',
        403,
      );
  }

  private async retire(db: Prisma.TransactionClient, asset: Asset) {
    const changed = await db.mediaAsset.updateMany({
      where: {
        id: asset.id,
        organizationId: asset.organizationId,
        ...publicAsset,
        updatedAt: asset.updatedAt,
      },
      data: {
        status: 'RETIRED',
        visibility: 'PRIVATE',
        removalRequestedAt: null,
      },
    });
    if (!changed.count) throw stale();
  }

  private async publish(db: Prisma.TransactionClient, row: Review) {
    const asset = row.asset;
    const location = scope(asset);
    if (
      !live(asset.organization) ||
      (location.product && !live(location.product.product))
    )
      throw unavailable();
    const previous = await this.comparison(db, row);
    if (
      asset.replacesAssetId &&
      (!previous ||
        previous.status !== 'APPROVED' ||
        previous.visibility !== 'PUBLIC' ||
        previous.removalRequestedAt)
    )
      throw unavailable();
    if (location.product) {
      const { productId, sortOrder, isPrimary } = location.product;
      const siblings = await db.teaProductMedia.findMany({
        where: {
          organizationId: row.organizationId,
          productId,
          mediaAsset: publicAsset,
        },
        orderBy: [{ sortOrder: 'asc' }, { mediaAssetId: 'asc' }],
      });
      const prior = previous?.productMedia[0];
      const primary = prior
        ? prior.isPrimary
        : isPrimary || siblings.length === 0;
      if (primary)
        await db.teaProductMedia.updateMany({
          where: {
            organizationId: row.organizationId,
            productId,
            mediaAsset: publicAsset,
            isPrimary: true,
          },
          data: { isPrimary: false },
        });
      const position = prior
        ? prior.sortOrder
        : Math.min(sortOrder, siblings.length);
      if (!prior) {
        for (const [index, sibling] of siblings.entries())
          await db.teaProductMedia.update({
            where: {
              productId_mediaAssetId: {
                productId,
                mediaAssetId: sibling.mediaAssetId,
              },
            },
            data: { sortOrder: index < position ? index : index + 1 },
          });
      }
      await db.teaProductMedia.update({
        where: {
          productId_mediaAssetId: { productId, mediaAssetId: asset.id },
        },
        data: { sortOrder: position, isPrimary: primary },
      });
    } else {
      const { purpose, sortOrder } = location.organization;
      const siblings = await db.organizationMedia.findMany({
        where: {
          organizationId: row.organizationId,
          purpose,
          mediaAsset: publicAsset,
        },
        orderBy: [{ sortOrder: 'asc' }, { mediaAssetId: 'asc' }],
      });
      if (!previous && ['LOGO', 'COVER'].includes(purpose) && siblings.length)
        throw unavailable();
      const position = previous
        ? previous.organizationMedia[0]!.sortOrder
        : Math.min(sortOrder, siblings.length);
      if (!previous) {
        for (const [index, sibling] of siblings.entries())
          await db.organizationMedia.update({
            where: {
              organizationId_mediaAssetId_purpose: {
                organizationId: row.organizationId,
                purpose,
                mediaAssetId: sibling.mediaAssetId,
              },
            },
            data: { sortOrder: index < position ? index : index + 1 },
          });
      }
      await db.organizationMedia.update({
        where: {
          organizationId_mediaAssetId_purpose: {
            organizationId: row.organizationId,
            purpose,
            mediaAssetId: asset.id,
          },
        },
        data: { sortOrder: position },
      });
    }
    if (previous) await this.retire(db, previous);
    await db.mediaAsset.update({
      where: {
        id: asset.id,
        organizationId: row.organizationId,
        status: 'IN_REVIEW',
        updatedAt: row.assetUpdatedAt,
      },
      data: publicAsset,
    });
  }

  private async remove(db: Prisma.TransactionClient, asset: Asset) {
    const { product } = scope(asset);
    await this.retire(db, asset);
    if (!product?.isPrimary) return;
    const remaining = await db.teaProductMedia.findFirst({
      where: {
        organizationId: asset.organizationId,
        productId: product.productId,
        mediaAsset: publicAsset,
      },
      orderBy: [
        { isPrimary: 'desc' },
        { sortOrder: 'asc' },
        { mediaAssetId: 'asc' },
      ],
    });
    if (remaining && !remaining.isPrimary)
      await db.teaProductMedia.update({
        where: {
          productId_mediaAssetId: {
            productId: product.productId,
            mediaAssetId: remaining.mediaAssetId,
          },
        },
        data: { isPrimary: true },
      });
  }

  async decide(id: string, actor: string, input: MediaReviewDecisionDto) {
    const { decision, version } = input;
    const reason = input.reason?.trim() || null;
    if (decision !== 'APPROVED' && !reason)
      throw new ApiProblem(
        'REVIEW_REASON_REQUIRED',
        'Enter a reason for this decision.',
        422,
      );
    const db = this.db.client;
    const initial = await this.find(db, id);
    await this.assertPending(db, initial, actor, version);
    if (
      decision === 'APPROVED' &&
      initial.action === 'PUBLISH' &&
      !live(initial.asset.organization)
    )
      throw unavailable();
    const content =
      decision === 'APPROVED' && initial.action === 'PUBLISH'
        ? await this.verified(initial.asset)
        : null;
    try {
      await db.$transaction(
        async (tx) => {
          const row = await this.find(tx, id);
          await this.assertPending(tx, row, actor, version);
          if (
            content &&
            (row.asset.sha256 !== initial.asset.sha256 ||
              row.asset.storageKey !== initial.asset.storageKey ||
              row.asset.providerAssetId !== initial.asset.providerAssetId)
          )
            throw stale();
          if (decision === 'APPROVED') {
            if (row.action === 'PUBLISH') {
              await lockPublicationCompany(tx, row.organizationId);
              await this.publish(tx, row);
            } else await this.remove(tx, row.asset);
          } else {
            await tx.mediaAsset.update({
              where: {
                id: row.assetId,
                organizationId: row.organizationId,
                updatedAt: row.assetUpdatedAt,
              },
              data:
                row.action === 'REMOVE'
                  ? { removalRequestedAt: null }
                  : { status: decision, visibility: 'PRIVATE' },
            });
          }
          await tx.mediaReview.update({
            where: {
              id,
              status: 'IN_REVIEW',
              assetUpdatedAt: row.assetUpdatedAt,
            },
            data: {
              status: decision,
              reviewedAt: new Date(),
              reviewerId: actor,
              reason,
              scanAccepted: content?.mimeType === 'application/pdf',
            },
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        ['P2002', 'P2025', 'P2034'].includes(error.code)
      )
        throw stale();
      throw error;
    }
  }
}
