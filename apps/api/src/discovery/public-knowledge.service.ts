import { Injectable, NotFoundException } from '@nestjs/common';
import { publicKnowledgeWhere } from '../admin/knowledge.service';
import { DatabaseService } from '../database/database.module';
import type { Prisma } from '../generated/prisma/client';
import { MediaStorageRouter } from '../studio/media.storage';
import { servablePublicImage } from '../studio/image-metadata';
import { publicOrganizationWhere, publicProductWhere } from './public-policy';
import type {
  PublicKnowledgeArticleDto,
  PublicKnowledgeQueryDto,
} from './public-knowledge.dto';

function eligible(now = new Date()): Prisma.KnowledgeArticleWhereInput {
  return {
    ...publicKnowledgeWhere,
    publishedAt: { lte: now },
    lastReviewedAt: { lte: now },
  };
}

/**
 * Owner decision (S81): every Knowledge Hub article is written by platform
 * editors in Admin, so the public byline is the editorial team. The revision
 * author and reviewer stay recorded internally and are never published.
 * Named public authors, guest contributors and expert reviewers are a later
 * Admin feature.
 */
export const editorialByline = {
  name: 'Assam Tea Mandi Editorial Team',
  kind: 'EDITORIAL_TEAM',
} as const;

const term = { name: true, slug: true } as const;
const coverFields = {
  id: true,
  altText: true,
  width: true,
  height: true,
} as const;
const revisionFields = {
  title: true,
  summary: true,
  category: { select: term },
  cover: { select: coverFields },
} as const;
const articleFields = {
  slug: true,
  publishedAt: true,
  lastReviewedAt: true,
  published: { select: revisionFields },
} as const;
const detailFields = {
  ...articleFields,
  published: {
    select: {
      ...revisionFields,
      blocks: true,
      sources: true,
      tags: {
        orderBy: [{ tag: { name: 'asc' } }, { tag: { slug: 'asc' } }],
        select: { tag: { select: term } },
      },
    },
  },
} as const satisfies Prisma.KnowledgeArticleSelect;
type ArticleRow = Prisma.KnowledgeArticleGetPayload<{
  select: typeof articleFields;
}>;
const order = [{ publishedAt: 'desc' }, { slug: 'asc' }] as const;

function coverWhere(now: Date): Prisma.MediaAssetWhereInput {
  return {
    status: 'APPROVED',
    visibility: 'PUBLIC',
    mimeType: { in: ['image/jpeg', 'image/png'] },
    provider: { not: null },
    deliveryType: 'authenticated',
    resourceType: 'image',
    category: { in: ['LOGO', 'COVER', 'GALLERY', 'PRODUCT'] },
    sha256: { not: null },
    width: { gt: 0 },
    height: { gt: 0 },
    organization: { ...publicOrganizationWhere(now), isDemo: false },
    OR: [
      { category: { not: 'PRODUCT' } },
      { productMedia: { some: { product: publicProductWhere(now) } } },
    ],
  };
}

function card(row: ArticleRow, covers: Set<string>) {
  const { category, title, summary, cover } = row.published!;
  return {
    slug: row.slug,
    title,
    summary,
    category,
    publishedAt: row.publishedAt!.toISOString(),
    lastReviewedAt: row.lastReviewedAt!.toISOString(),
    cover:
      cover && covers.has(cover.id)
        ? { alt: cover.altText, width: cover.width!, height: cover.height! }
        : null,
  };
}

function blocks(value: Prisma.JsonValue): PublicKnowledgeArticleDto['blocks'] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((row) => {
    if (!row || typeof row !== 'object' || Array.isArray(row)) return [];
    const { kind, text } = row;
    if (
      (kind !== 'heading' && kind !== 'paragraph') ||
      typeof text !== 'string'
    )
      return [];
    return [{ kind, text }];
  });
}

function sources(
  value: Prisma.JsonValue,
): PublicKnowledgeArticleDto['sources'] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((row) => {
    if (!row || typeof row !== 'object' || Array.isArray(row)) return [];
    const { label, url } = row;
    if (
      typeof label !== 'string' ||
      typeof url !== 'string' ||
      !/^https?:\/\//i.test(url) ||
      url.includes('\\') ||
      url.includes('\0')
    )
      return [];
    try {
      const safe = new URL(url);
      return !safe.username && !safe.password && safe.href.length <= 1000
        ? [{ label, url: safe.href }]
        : [];
    } catch {
      return [];
    }
  });
}

@Injectable()
export class PublicKnowledgeService {
  constructor(
    private readonly db: DatabaseService,
    private readonly storage: MediaStorageRouter,
  ) {}

  private async covers(
    tx: Prisma.TransactionClient,
    rows: ArticleRow[],
    now: Date,
  ) {
    const ids = rows.flatMap((row) =>
      row.published?.cover ? [row.published.cover.id] : [],
    );
    const matches = ids.length
      ? await tx.mediaAsset.findMany({
          where: { id: { in: ids }, ...coverWhere(now) },
          select: { id: true },
        })
      : [];
    return new Set(matches.map(({ id }) => id));
  }

  list(query: PublicKnowledgeQueryDto) {
    const now = new Date();
    const publication = eligible(now);
    const search = query.q?.trim().replace(/[\\%_]/g, '\\$&');
    const text = { contains: search, mode: 'insensitive' as const };
    const where: Prisma.KnowledgeArticleWhereInput = {
      AND: [
        publication,
        {
          published: {
            is: {
              ...(query.category && { category: { slug: query.category } }),
              ...(query.tag && {
                tags: { some: { tag: { slug: query.tag } } },
              }),
              ...(search && { OR: [{ title: text }, { summary: text }] }),
            },
          },
        },
      ],
    };
    const publicRevision = { publicationOf: { is: publication } };
    const termOrder = [{ name: 'asc' as const }, { slug: 'asc' as const }];
    return this.db.client.$transaction(
      async (tx) => {
        const rows = await tx.knowledgeArticle.findMany({
          where,
          select: articleFields,
          skip: (query.page - 1) * query.limit,
          take: query.limit,
          orderBy: [...order],
        });
        const total = await tx.knowledgeArticle.count({ where });
        const categories = await tx.knowledgeCategory.findMany({
          where: { revisions: { some: publicRevision } },
          select: term,
          orderBy: termOrder,
        });
        const tags = await tx.knowledgeTag.findMany({
          where: { revisions: { some: { revision: publicRevision } } },
          select: term,
          orderBy: termOrder,
        });
        const covers = await this.covers(tx, rows, now);
        return {
          items: rows.map((row) => card(row, covers)),
          total,
          categories,
          tags,
          page: query.page,
          limit: query.limit,
          pages: Math.max(1, Math.ceil(total / query.limit)),
        };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }

  detail(slug: string) {
    const now = new Date();
    const publication = eligible(now);
    return this.db.client.$transaction(
      async (tx): Promise<PublicKnowledgeArticleDto> => {
        const row = await tx.knowledgeArticle.findFirst({
          where: { slug, ...publication },
          select: detailFields,
        });
        if (!row?.published) throw new NotFoundException();
        const related = await tx.knowledgeArticle.findMany({
          where: {
            AND: [
              publication,
              {
                slug: { not: slug },
                published: {
                  is: { category: { slug: row.published.category.slug } },
                },
              },
            ],
          },
          select: articleFields,
          orderBy: [...order],
          take: 3,
        });
        const covers = await this.covers(tx, [row, ...related], now);
        return {
          ...card(row, covers),
          author: editorialByline,
          tags: row.published.tags.map(({ tag }) => tag),
          blocks: blocks(row.published.blocks),
          sources: sources(row.published.sources),
          related: related.map((item) => card(item, covers)),
        };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }

  async sitemap() {
    const rows = await this.db.client.knowledgeArticle.findMany({
      where: eligible(),
      select: { slug: true, lastReviewedAt: true },
      orderBy: { slug: 'asc' },
    });
    return rows.map(({ slug, lastReviewedAt }) => ({
      slug,
      lastReviewedAt: lastReviewedAt!.toISOString(),
    }));
  }

  async cover(slug: string) {
    const now = new Date();
    const where = (at: Date): Prisma.MediaAssetWhereInput => ({
      ...coverWhere(at),
      knowledgeCovers: {
        some: { publicationOf: { is: { slug, ...eligible(at) } } },
      },
    });
    const db = this.db.client;
    const asset = await db.mediaAsset.findFirst({
      where: where(now),
      include: {
        productMedia: {
          where: { product: publicProductWhere(now) },
          select: { productId: true },
          take: 1,
          orderBy: { productId: 'asc' },
        },
      },
    });
    if (!asset) throw new NotFoundException();
    const productId =
      asset.category === 'PRODUCT'
        ? asset.productMedia[0]?.productId
        : undefined;
    const image = await this.storage.readVerified(asset, productId);
    if (
      !(await db.mediaAsset.count({
        where: {
          id: asset.id,
          updatedAt: asset.updatedAt,
          ...where(new Date()),
        },
      }))
    )
      throw new NotFoundException();
    // Legacy covers may predate upload-time stripping; same rule as /media.
    const bytes = servablePublicImage(asset.id, image.mimeType, image.bytes);
    if (!bytes) throw new NotFoundException();
    return { ...image, bytes };
  }
}
