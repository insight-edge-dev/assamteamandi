import { Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../database/database.module';
import type { Prisma } from '../generated/prisma/client';
import type { DiscoveryQueryDto } from './query.dto';
import {
  currentVerificationWhere,
  verificationApproval,
} from '../verification/verification-policy';
import {
  isVerified,
  publicMediaWhere,
  publicOrganizationWhere,
  publicProductWhere,
  publicTeaSpecifications,
} from './public-policy';
import type {
  CompanyCardDto,
  CompanyDetailDto,
  CompanyListDto,
  PublicMediaDto,
  SupplierDto,
  TeaCardDto,
  TeaDetailDto,
  TeaListDto,
  TaxonomyDto,
} from './response.dto';

const term = { id: true, slug: true, name: true } as const;
const region = {
  ...term,
  countryCode: true,
  parentId: true,
  description: true,
} as const;
const media = {
  id: true,
  altText: true,
  mimeType: true,
  width: true,
  height: true,
  credit: true,
} as const;
const supplier = {
  id: true,
  slug: true,
  publicName: true,
  city: true,
  region: { select: region },
  isDemo: true,
  status: true,
  publishedAt: true,
  verificationCases: {
    where: verificationApproval,
    orderBy: { version: 'desc' },
    take: 1,
    select: {
      status: true,
      reviewedAt: true,
      expiresAt: true,
      revokedAt: true,
    },
  },
} as const;
const companySelect = () =>
  ({
    ...supplier,
    description: true,
    capabilities: true,
    updatedAt: true,
    roles: {
      select: { role: { select: term } },
      orderBy: { role: { name: 'asc' } },
    },
    teaTypes: {
      select: { teaType: { select: term } },
      orderBy: { teaType: { name: 'asc' } },
    },
    processingMethods: { select: { processingMethod: { select: term } } },
    media: {
      where: { mediaAsset: publicMediaWhere() },
      select: { purpose: true, mediaAsset: { select: media } },
      orderBy: { sortOrder: 'asc' },
    },
    _count: { select: { products: { where: publicProductWhere() } } },
  }) satisfies Prisma.OrganizationSelect;
const teaSelect = () =>
  ({
    id: true,
    slug: true,
    title: true,
    description: true,
    specifications: true,
    updatedAt: true,
    organization: { select: supplier },
    teaType: { select: term },
    processingMethod: { select: term },
    grade: { select: term },
    origin: { select: region },
    media: {
      where: { mediaAsset: publicMediaWhere() },
      select: { mediaAsset: { select: media } },
      orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }],
    },
  }) satisfies Prisma.TeaProductSelect;
type SupplierRow = Prisma.OrganizationGetPayload<{ select: typeof supplier }>;
type CompanyRow = Prisma.OrganizationGetPayload<{
  select: ReturnType<typeof companySelect>;
}>;
type TeaRow = Prisma.TeaProductGetPayload<{
  select: ReturnType<typeof teaSelect>;
}>;
type MediaRow = Prisma.MediaAssetGetPayload<{ select: typeof media }>;

function publicSupplier(row: SupplierRow): SupplierDto {
  return {
    id: row.id,
    slug: row.slug,
    publicName: row.publicName,
    city: row.city,
    region: row.region,
    isDemo: row.isDemo,
    verified: isVerified(row),
  };
}
function publicAsset(row: MediaRow): PublicMediaDto {
  return {
    ...row,
    url: `${process.env.API_BASE_URL ?? 'http://localhost:4000'}/v1/media/${row.id}`,
  };
}
function publicCompany(row: CompanyRow): CompanyCardDto {
  return {
    ...publicSupplier(row),
    excerpt: row.description.slice(0, 180),
    roles: row.roles.map((x) => x.role),
    teaTypes: row.teaTypes.map((x) => x.teaType),
    processingMethods: row.processingMethods.map((x) => x.processingMethod),
    media: row.media.map((x) => ({
      ...publicAsset(x.mediaAsset),
      purpose: x.purpose,
    })),
    productCount: row._count.products,
  };
}
function publicTea(row: TeaRow): TeaCardDto {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    excerpt: row.description.slice(0, 180),
    supplier: publicSupplier(row.organization),
    teaType: row.teaType,
    processingMethod: row.processingMethod,
    grade: row.grade,
    origin: row.origin,
    media: row.media.map((x) => publicAsset(x.mediaAsset)),
  };
}
function literal(value: string): string {
  return value.trim().replace(/[\\%_]/g, '\\$&');
}

@Injectable()
export class DiscoveryService {
  constructor(private readonly database: DatabaseService) {}

  async taxonomy(): Promise<TaxonomyDto> {
    const db = this.database.client;
    const orderBy = [{ sortOrder: 'asc' }, { name: 'asc' }] as const;
    const query = {
      where: { isActive: true },
      select: term,
      orderBy: [...orderBy],
    };
    const [roles, teaTypes, processingMethods, grades, regions] =
      await Promise.all([
        db.businessRole.findMany(query),
        db.teaType.findMany({
          ...query,
          select: { ...term, description: true },
        }),
        db.processingMethod.findMany(query),
        db.grade.findMany(query),
        db.region.findMany({ ...query, select: region }),
      ]);
    return { roles, teaTypes, processingMethods, grades, regions };
  }

  private async descendants(slug: string): Promise<string[]> {
    const regions = await this.database.client.region.findMany({
      where: { isActive: true },
      select: { id: true, slug: true, parentId: true },
    });
    const start = regions.find((r) => r.slug === slug);
    if (!start) return [];
    const ids = new Set([start.id]);
    for (let changed = true; changed;) {
      changed = false;
      for (const r of regions)
        if (r.parentId && ids.has(r.parentId) && !ids.has(r.id)) {
          ids.add(r.id);
          changed = true;
        }
    }
    return [...ids];
  }

  private verificationFilter(
    query: DiscoveryQueryDto,
  ): Prisma.OrganizationWhereInput {
    if (query.verified === undefined) return {};
    const valid: Prisma.OrganizationWhereInput = {
      isDemo: false,
      verificationCases: { some: currentVerificationWhere() },
    };
    return query.verified === 'true' ? valid : { NOT: valid };
  }

  async companies(query: DiscoveryQueryDto): Promise<CompanyListDto> {
    const where: Prisma.OrganizationWhereInput = {
      AND: [publicOrganizationWhere(), this.verificationFilter(query)],
      ...(query.q
        ? { publicName: { contains: literal(query.q), mode: 'insensitive' } }
        : {}),
      ...(query.location
        ? {
            OR: [
              {
                city: {
                  contains: literal(query.location),
                  mode: 'insensitive',
                },
              },
              {
                region: {
                  name: {
                    contains: literal(query.location),
                    mode: 'insensitive',
                  },
                },
              },
            ],
          }
        : {}),
      ...(query.region
        ? { regionId: { in: await this.descendants(query.region) } }
        : {}),
      ...(query.role
        ? { roles: { some: { role: { slug: query.role, isActive: true } } } }
        : {}),
      ...(query.specialization || query.type
        ? {
            teaTypes: {
              some: {
                teaType: {
                  slug: query.specialization ?? query.type,
                  isActive: true,
                },
              },
            },
          }
        : {}),
      ...(query.processing
        ? {
            processingMethods: {
              some: {
                processingMethod: { slug: query.processing, isActive: true },
              },
            },
          }
        : {}),
    };
    const db = this.database.client;
    const orderBy: Prisma.OrganizationOrderByWithRelationInput[] =
      query.sort === 'recent'
        ? [{ updatedAt: 'desc' }, { id: 'asc' }]
        : [{ publicName: 'asc' }, { id: 'asc' }];
    const [rows, total] = await db.$transaction(
      async (tx) => {
        const rows = await tx.organization.findMany({
          where,
          select: companySelect(),
          orderBy,
          skip: (query.page - 1) * query.limit,
          take: query.limit,
        });
        const total = await tx.organization.count({ where });
        return [rows, total] as const;
      },
      { isolationLevel: 'RepeatableRead' },
    );
    return {
      items: rows.map(publicCompany),
      total,
      page: query.page,
      limit: query.limit,
      pages: Math.max(1, Math.ceil(total / query.limit)),
    };
  }

  async company(slug: string): Promise<CompanyDetailDto> {
    const record = await this.database.client.organizationSlug.findFirst({
      where: { slug, organization: publicOrganizationWhere() },
      select: { organization: { select: companySelect() } },
    });
    if (!record) throw new NotFoundException();
    const row = record.organization;
    const products = await this.database.client.teaProduct.findMany({
      where: { AND: [publicProductWhere(), { organizationId: row.id }] },
      select: teaSelect(),
      orderBy: [{ title: 'asc' }, { id: 'asc' }],
      take: 6,
    });
    return {
      ...publicCompany(row),
      description: row.description,
      capabilities: row.capabilities,
      products: products.map(publicTea),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async teas(query: DiscoveryQueryDto): Promise<TeaListDto> {
    const organization: Prisma.OrganizationWhereInput = {
      AND: [publicOrganizationWhere(), this.verificationFilter(query)],
      ...(query.company ? { slugs: { some: { slug: query.company } } } : {}),
      ...(query.role
        ? { roles: { some: { role: { slug: query.role } } } }
        : {}),
    };
    const where: Prisma.TeaProductWhereInput = {
      AND: [publicProductWhere(), { organization }],
      ...(query.q
        ? {
            OR: [
              { title: { contains: literal(query.q), mode: 'insensitive' } },
              {
                organization: {
                  publicName: {
                    contains: literal(query.q),
                    mode: 'insensitive',
                  },
                },
              },
            ],
          }
        : {}),
      ...(query.type ? { teaType: { slug: query.type, isActive: true } } : {}),
      ...(query.processing
        ? { processingMethod: { slug: query.processing, isActive: true } }
        : {}),
      ...(query.grade ? { grade: { slug: query.grade, isActive: true } } : {}),
      ...(query.origin || query.region
        ? {
            originId: {
              in: await this.descendants(query.origin ?? query.region!),
            },
          }
        : {}),
    };
    const db = this.database.client;
    const orderBy: Prisma.TeaProductOrderByWithRelationInput[] =
      query.sort === 'recent'
        ? [{ updatedAt: 'desc' }, { id: 'asc' }]
        : [{ title: 'asc' }, { id: 'asc' }];
    const [rows, total] = await db.$transaction(
      async (tx) => {
        const rows = await tx.teaProduct.findMany({
          where,
          select: teaSelect(),
          orderBy,
          skip: (query.page - 1) * query.limit,
          take: query.limit,
        });
        const total = await tx.teaProduct.count({ where });
        return [rows, total] as const;
      },
      { isolationLevel: 'RepeatableRead' },
    );
    return {
      items: rows.map(publicTea),
      total,
      page: query.page,
      limit: query.limit,
      pages: Math.max(1, Math.ceil(total / query.limit)),
    };
  }

  async tea(companySlug: string, productSlug: string): Promise<TeaDetailDto> {
    const record = await this.database.client.teaProductSlug.findFirst({
      where: {
        slug: productSlug,
        product: {
          AND: [
            publicProductWhere(),
            { organization: { slugs: { some: { slug: companySlug } } } },
          ],
        },
      },
      select: { product: { select: teaSelect() } },
    });
    if (!record) throw new NotFoundException();
    const row = record.product;
    const specifications = Object.fromEntries(
      Object.entries(row.specifications as Record<string, unknown>).filter(
        ([key, value]) =>
          publicTeaSpecifications.has(key) &&
          typeof value === 'string' &&
          value.length <= 500,
      ),
    ) as Record<string, string>;
    return {
      ...publicTea(row),
      description: row.description,
      specifications,
      updatedAt: row.updatedAt.toISOString(),
    };
  }
}
