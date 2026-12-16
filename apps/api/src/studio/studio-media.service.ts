import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { ApiProblem } from '../common/api-problem';
import { DatabaseService } from '../database/database.module';
import { Prisma } from '../generated/prisma/client';
import type { MediaCategory } from '../generated/prisma/enums';
import type { Principal } from '../auth/auth.guards';
import { MediaStorageRouter } from './media.storage';
import { inspectMedia, type MediaUploadFile } from './media.validation';
import { StudioService } from './studio.service';
import type { StudioMediaOrderDto } from './studio-media.dto';
import { submitStudioMedia } from './media-submission';
import { brochureRelease } from './brochure-policy';
import { PrivateEvidenceStore } from './private-evidence.store';

const review = {
  orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }],
  take: 1,
} satisfies Prisma.MediaAsset$reviewsArgs;
const mediaLinks = {
  productMedia: true,
  organizationMedia: true,
  reviews: review,
} as const;
const mediaConflict = () =>
  new ApiProblem('MEDIA_CONFLICT', 'Media changed. Reload and try again.', 409);

const categories: MediaCategory[] = [
  'LOGO',
  'COVER',
  'GALLERY',
  'PRODUCT',
  'BROCHURE',
];

@Injectable()
export class StudioMediaService {
  constructor(
    private readonly db: DatabaseService,
    private readonly studio: StudioService,
    private readonly storage: MediaStorageRouter,
    private readonly scanner: PrivateEvidenceStore,
  ) {}

  private async member(principal: Principal, organizationId: string) {
    const company = await this.studio.detail(principal, organizationId);
    if (
      !['DRAFT', 'REJECTED', 'APPROVED', 'IN_REVIEW'].includes(company.status)
    )
      throw new ApiProblem(
        'PUBLICATION_LOCKED',
        'Media is unavailable for this business.',
        409,
      );
    return company;
  }

  private summary(asset: {
    id: string;
    category: MediaCategory | null;
    status: string;
    originalFileName: string | null;
    mimeType: string;
    byteSize: number;
    width: number | null;
    height: number | null;
    altText: string;
    replacesAssetId: string | null;
    removalRequestedAt: Date | null;
    createdAt: Date;
    productMedia: {
      productId: string;
      sortOrder: number;
      isPrimary: boolean;
    }[];
    organizationMedia: { sortOrder: number }[];
    reviews?: { action: string; status: string; reason: string | null }[];
  }) {
    return {
      id: asset.id,
      category: asset.category ?? 'GALLERY',
      productId: asset.productMedia[0]?.productId ?? null,
      replacesAssetId: asset.replacesAssetId,
      status: asset.status,
      originalFileName: asset.originalFileName ?? '',
      mimeType: asset.mimeType,
      byteSize: asset.byteSize,
      width: asset.width,
      height: asset.height,
      altText: asset.altText,
      sortOrder:
        asset.productMedia[0]?.sortOrder ??
        asset.organizationMedia[0]?.sortOrder ??
        0,
      isPrimary: asset.productMedia[0]?.isPrimary ?? false,
      removalRequested: asset.removalRequestedAt !== null,
      ...(asset.reviews?.[0] && {
        reviewAction: asset.reviews[0].action,
        reviewStatus: asset.reviews[0].status,
        reviewReason: asset.reviews[0].reason,
      }),
      createdAt: asset.createdAt.toISOString(),
    };
  }

  async list(principal: Principal, organizationId: string) {
    await this.member(principal, organizationId);
    const rows = await this.db.client.mediaAsset.findMany({
      where: { organizationId, provider: { not: null } },
      include: mediaLinks,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    return rows.map((asset) => this.summary(asset));
  }

  async upload(
    principal: Principal,
    organizationId: string,
    fields: {
      category?: string;
      productId?: string;
      replaceAssetId?: string;
      altText?: string;
      license?: string;
    },
    file: MediaUploadFile | undefined,
  ) {
    const company = await this.member(principal, organizationId);
    if (!['DRAFT', 'REJECTED', 'APPROVED'].includes(company.status))
      throw new ApiProblem(
        'PUBLICATION_LOCKED',
        'Media cannot change during first publication review.',
        409,
      );
    if (!categories.includes(fields.category as MediaCategory))
      throw new ApiProblem(
        'INVALID_MEDIA_CATEGORY',
        'Choose a supported media category.',
        422,
      );
    const category = fields.category as MediaCategory;
    const release = category === 'BROCHURE' ? brochureRelease() : null;
    if (category === 'BROCHURE' && !release)
      throw new ApiProblem(
        'MEDIA_SCAN_UNAVAILABLE',
        'Brochure intake requires verified document scanning.',
        503,
      );
    const altText = fields.altText?.trim() ?? '';
    const license = fields.license?.trim() ?? '';
    if (
      altText.length < 3 ||
      altText.length > 300 ||
      license.length < 3 ||
      license.length > 200
    )
      throw new ApiProblem(
        'INVALID_MEDIA_DETAILS',
        'Describe the asset and supply its usage rights.',
        422,
      );
    if ((category === 'PRODUCT') !== Boolean(fields.productId))
      throw new ApiProblem(
        'INVALID_MEDIA_SCOPE',
        'Product photos require a product in this business.',
        422,
      );
    const inspected = inspectMedia(file, category);
    const product = fields.productId
      ? await this.db.client.teaProduct.findFirst({
          where: {
            id: fields.productId,
            organizationId,
            status: { not: 'ARCHIVED' },
          },
          select: { id: true },
        })
      : null;
    if (fields.productId && !product)
      throw new ApiProblem('NOT_FOUND', 'Product not found.', 404);
    if (fields.replaceAssetId) {
      const previous = await this.db.client.mediaAsset.findFirst({
        where: {
          id: fields.replaceAssetId,
          organizationId,
          category,
          status: 'APPROVED',
          visibility: 'PUBLIC',
          removalRequestedAt: null,
          ...(product
            ? { productMedia: { some: { productId: product.id } } }
            : {
                organizationMedia: {
                  some: {
                    purpose: category as
                      'LOGO' | 'COVER' | 'GALLERY' | 'BROCHURE',
                  },
                },
              }),
        },
      });
      if (!previous)
        throw new ApiProblem(
          'NOT_FOUND',
          'Approved media to replace was not found.',
          404,
        );
    }
    if (release === 'staging')
      await this.scanner.requireSafeBrochure(inspected.bytes);
    const id = randomUUID();
    const stored = await this.storage.put({
      organizationId,
      assetId: id,
      category,
      ...(product ? { productId: product.id } : {}),
      // Metadata-stripped image bytes (brochures are unchanged).
      bytes: inspected.bytes,
      mimeType: inspected.mimeType,
      ...(release === 'staging' && { stagingBrochureDigest: inspected.sha256 }),
    });
    try {
      const row = await this.db.client.$transaction(
        async (tx) => {
          const current = await tx.organization.findFirst({
            where: {
              id: organizationId,
              status: { in: ['DRAFT', 'REJECTED', 'APPROVED'] },
              memberships: { some: { userId: principal.account!.id } },
              isDemo: false,
            },
            select: { id: true },
          });
          if (!current)
            throw new ApiProblem(
              'PUBLICATION_LOCKED',
              'Business state changed. Reload and try again.',
              409,
            );
          if (
            fields.replaceAssetId &&
            !(await tx.mediaAsset.findFirst({
              where: {
                id: fields.replaceAssetId,
                organizationId,
                category,
                status: 'APPROVED',
                visibility: 'PUBLIC',
                removalRequestedAt: null,
                replacements: {
                  none: { status: { in: ['DRAFT', 'IN_REVIEW'] } },
                },
              },
              select: { id: true },
            }))
          )
            throw mediaConflict();
          if (
            (category === 'LOGO' || category === 'COVER') &&
            !fields.replaceAssetId &&
            (await tx.organizationMedia.count({
              where: {
                organizationId,
                purpose: category,
                mediaAsset: {
                  status: { in: ['DRAFT', 'IN_REVIEW', 'APPROVED'] },
                },
              },
            })) > 0
          )
            throw new ApiProblem(
              'MEDIA_CONFLICT',
              'Replace the existing company image or remove its draft first.',
              409,
            );
          if (
            product &&
            !(await tx.teaProduct.findFirst({
              where: {
                id: product.id,
                organizationId,
                status: { not: 'ARCHIVED' },
              },
              select: { id: true },
            }))
          )
            throw new ApiProblem('NOT_FOUND', 'Product not found.', 404);
          const asset = await tx.mediaAsset.create({
            data: {
              id,
              organizationId,
              storageKey: stored.key,
              provider: stored.provider,
              providerAssetId: stored.providerAssetId,
              resourceType: stored.resourceType,
              deliveryType: stored.deliveryType,
              category,
              originalFileName: inspected.originalFileName,
              sha256: inspected.sha256,
              uploadedByUserId: principal.account!.id,
              replacesAssetId: fields.replaceAssetId ?? null,
              mimeType: inspected.mimeType,
              byteSize: inspected.byteSize,
              width: inspected.width,
              height: inspected.height,
              altText,
              license,
              visibility: 'PRIVATE',
              status: 'DRAFT',
            },
          });
          const last = product
            ? await tx.teaProductMedia.findFirst({
                where: {
                  organizationId,
                  productId: product.id,
                  mediaAsset: { status: 'DRAFT' },
                },
                orderBy: { sortOrder: 'desc' },
                select: { sortOrder: true },
              })
            : await tx.organizationMedia.findFirst({
                where: {
                  organizationId,
                  purpose: category as
                    'LOGO' | 'COVER' | 'GALLERY' | 'BROCHURE',
                  mediaAsset: { status: 'DRAFT' },
                },
                orderBy: { sortOrder: 'desc' },
                select: { sortOrder: true },
              });
          const sortOrder = (last?.sortOrder ?? -1) + 1;
          if (product)
            await tx.teaProductMedia.create({
              data: {
                organizationId,
                productId: product.id,
                mediaAssetId: id,
                sortOrder,
              },
            });
          else
            await tx.organizationMedia.create({
              data: {
                organizationId,
                mediaAssetId: id,
                purpose: category as 'LOGO' | 'COVER' | 'GALLERY' | 'BROCHURE',
                sortOrder,
              },
            });
          return { asset, sortOrder };
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
      return this.summary({
        ...row.asset,
        productMedia: product
          ? [
              {
                productId: product.id,
                sortOrder: row.sortOrder,
                isPrimary: false,
              },
            ]
          : [],
        organizationMedia: product ? [] : [{ sortOrder: row.sortOrder }],
      });
    } catch (error) {
      await this.storage.remove(
        stored.provider,
        stored.key,
        inspected.mimeType,
      );
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        ['P2002', 'P2034'].includes(error.code)
      )
        throw new ApiProblem(
          'MEDIA_CONFLICT',
          'The media changed. Reload and try again.',
          409,
        );
      throw error;
    }
  }

  async content(principal: Principal, organizationId: string, assetId: string) {
    await this.member(principal, organizationId);
    const asset = await this.db.client.mediaAsset.findFirst({
      where: {
        id: assetId,
        organizationId,
        provider: { not: null },
        status: { not: 'REJECTED' },
      },
    });
    if (!asset)
      throw new ApiProblem('MEDIA_NOT_FOUND', 'Media not found.', 404);
    if (asset.mimeType === 'application/pdf') {
      const release = brochureRelease();
      if (!release)
        throw new ApiProblem(
          'MEDIA_SCAN_UNAVAILABLE',
          'Document preview is unavailable.',
          503,
        );
      if (release === 'staging') {
        const data = await this.storage.readVerified(asset);
        await this.scanner.requireSafeBrochure(data.bytes);
        return data;
      }
    }
    return {
      mimeType: asset.mimeType,
      bytes: await this.storage.read(
        asset.provider!,
        asset.storageKey,
        asset.mimeType,
      ),
    };
  }

  async remove(principal: Principal, organizationId: string, assetId: string) {
    const company = await this.member(principal, organizationId);
    if (company.status === 'IN_REVIEW')
      throw new ApiProblem(
        'PUBLICATION_LOCKED',
        'Media cannot change during first publication review.',
        409,
      );
    const asset = await this.db.client.mediaAsset.findFirst({
      where: { id: assetId, organizationId, provider: { not: null } },
      include: mediaLinks,
    });
    if (!asset)
      throw new ApiProblem('MEDIA_NOT_FOUND', 'Media not found.', 404);
    if (
      asset.status === 'IN_REVIEW' ||
      asset.status === 'RETIRED' ||
      asset.removalRequestedAt
    )
      throw new ApiProblem(
        'PUBLICATION_LOCKED',
        'Submitted media cannot be removed during review.',
        409,
      );
    const removalRequestedAt = new Date();
    const changed = await this.db.client
      .$transaction(
        async (tx) => {
          if (
            !(await tx.organization.findFirst({
              where: {
                id: organizationId,
                isDemo: false,
                status: { in: ['DRAFT', 'REJECTED', 'APPROVED'] },
                memberships: { some: { userId: principal.account!.id } },
              },
              select: { id: true },
            }))
          )
            throw mediaConflict();
          const updated = await tx.mediaAsset.updateMany({
            where: {
              id: assetId,
              organizationId,
              status: asset.status,
              updatedAt: asset.updatedAt,
              removalRequestedAt: null,
              ...(asset.status === 'APPROVED' && {
                visibility: 'PUBLIC',
                replacements: { none: { status: 'IN_REVIEW' } },
              }),
            },
            data:
              asset.status === 'APPROVED'
                ? { removalRequestedAt, updatedAt: removalRequestedAt }
                : { status: 'REJECTED', visibility: 'PRIVATE' },
          });
          if (!updated.count) throw mediaConflict();
          if (asset.status === 'APPROVED')
            await tx.mediaReview.create({
              data: {
                organizationId,
                assetId,
                action: 'REMOVE',
                assetUpdatedAt: removalRequestedAt,
                submittedAt: removalRequestedAt,
              },
            });
          return tx.mediaAsset.findUniqueOrThrow({
            where: { id: assetId },
            include: mediaLinks,
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      )
      .catch((error: unknown) => {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          ['P2002', 'P2034'].includes(error.code)
        )
          throw mediaConflict();
        throw error;
      });
    if (asset.status === 'DRAFT' && !asset.reviews.length)
      await this.storage.remove(
        asset.provider!,
        asset.storageKey,
        asset.mimeType,
      );
    return this.summary(changed);
  }

  async submit(principal: Principal, organizationId: string, assetId: string) {
    await this.member(principal, organizationId);
    return this.db.client
      .$transaction(
        async (tx) => {
          const organization = await tx.organization.findFirst({
            where: {
              id: organizationId,
              isDemo: false,
              status: 'APPROVED',
              publishedAt: { lte: new Date() },
              memberships: { some: { userId: principal.account!.id } },
            },
            select: { id: true },
          });
          if (!organization)
            throw new ApiProblem(
              'PUBLICATION_LOCKED',
              'Submit the company for publication first.',
              409,
            );
          if (
            !(await submitStudioMedia(tx, organizationId, new Date(), assetId))
          )
            throw mediaConflict();
          return this.summary(
            await tx.mediaAsset.findUniqueOrThrow({
              where: { id: assetId },
              include: mediaLinks,
            }),
          );
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      )
      .catch((error: unknown) => {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          ['P2002', 'P2034'].includes(error.code)
        )
          throw mediaConflict();
        throw error;
      });
  }

  async order(
    principal: Principal,
    organizationId: string,
    assetId: string,
    input: StudioMediaOrderDto,
  ) {
    const company = await this.member(principal, organizationId);
    if (company.status === 'IN_REVIEW')
      throw new ApiProblem(
        'PUBLICATION_LOCKED',
        'Media cannot change during first publication review.',
        409,
      );
    return this.db.client.$transaction(
      async (tx) => {
        const asset = await tx.mediaAsset.findFirst({
          where: {
            id: assetId,
            organizationId,
            status: 'DRAFT',
            provider: { not: null },
          },
          include: { productMedia: true, organizationMedia: true },
        });
        if (!asset)
          throw new ApiProblem(
            'MEDIA_NOT_FOUND',
            'Editable media not found.',
            404,
          );
        const link = asset.productMedia[0];
        if (input.isPrimary !== undefined && !link)
          throw new ApiProblem(
            'INVALID_MEDIA_SCOPE',
            'Only product images have a primary setting.',
            422,
          );
        if (link) {
          const siblings = await tx.teaProductMedia.findMany({
            where: {
              organizationId,
              productId: link.productId,
              mediaAsset: { status: 'DRAFT' },
            },
            orderBy: [{ sortOrder: 'asc' }, { mediaAssetId: 'asc' }],
          });
          const from = siblings.findIndex(
            (item) => item.mediaAssetId === assetId,
          );
          const [moving] = siblings.splice(from, 1);
          siblings.splice(
            Math.min(input.sortOrder, siblings.length),
            0,
            moving!,
          );
          for (const [position, item] of siblings.entries())
            await tx.teaProductMedia.update({
              where: {
                productId_mediaAssetId: {
                  productId: item.productId,
                  mediaAssetId: item.mediaAssetId,
                },
              },
              data: { sortOrder: position },
            });
          if (input.isPrimary)
            await tx.teaProductMedia.updateMany({
              where: {
                organizationId,
                productId: link.productId,
                mediaAsset: { status: 'DRAFT' },
              },
              data: { isPrimary: false },
            });
          await tx.teaProductMedia.update({
            where: {
              productId_mediaAssetId: {
                productId: link.productId,
                mediaAssetId: assetId,
              },
            },
            data: {
              ...(input.isPrimary === undefined
                ? {}
                : { isPrimary: input.isPrimary }),
            },
          });
        } else {
          const purpose = asset.organizationMedia[0]!.purpose;
          const siblings = await tx.organizationMedia.findMany({
            where: { organizationId, purpose, mediaAsset: { status: 'DRAFT' } },
            orderBy: [{ sortOrder: 'asc' }, { mediaAssetId: 'asc' }],
          });
          const from = siblings.findIndex(
            (item) => item.mediaAssetId === assetId,
          );
          const [moving] = siblings.splice(from, 1);
          siblings.splice(
            Math.min(input.sortOrder, siblings.length),
            0,
            moving!,
          );
          for (const [position, item] of siblings.entries())
            await tx.organizationMedia.update({
              where: {
                organizationId_mediaAssetId_purpose: {
                  organizationId,
                  mediaAssetId: item.mediaAssetId,
                  purpose,
                },
              },
              data: { sortOrder: position },
            });
        }
        const updated = await tx.mediaAsset.findUniqueOrThrow({
          where: { id: assetId },
          include: { productMedia: true, organizationMedia: true },
        });
        return this.summary(updated);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }
}
