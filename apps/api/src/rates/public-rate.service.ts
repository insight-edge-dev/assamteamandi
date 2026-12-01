import { Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../database/database.module';
import type { Prisma } from '../generated/prisma/client';
import type { PublicRateDto, RateQueryDto } from './public-rate.dto';
import { dateOnly, publicRateWhere } from './rate-policy';

const term = { id: true, slug: true, name: true } as const;
const fields = {
  id: true,
  sku: true,
  notes: true,
  priceInrPerKg: true,
  minimumQuantity: true,
  minimumUnit: true,
  validFrom: true,
  validUntil: true,
  lastConfirmedAt: true,
  organization: {
    select: {
      id: true,
      slug: true,
      publicName: true,
      city: true,
      region: { select: term },
    },
  },
  product: {
    select: { id: true, slug: true, title: true, origin: { select: term } },
  },
  teaType: { select: term },
  grade: { select: term },
} as const satisfies Prisma.WholesaleRateSelect;

function publicRate(
  rate: Prisma.WholesaleRateGetPayload<{ select: typeof fields }>,
): PublicRateDto {
  return {
    id: rate.id,
    title: rate.product?.title ?? rate.teaType.name,
    supplier: rate.organization,
    product: rate.product,
    teaType: rate.teaType,
    grade: rate.grade,
    sku: rate.sku,
    notes: rate.notes,
    currency: 'INR',
    priceInrPerKg: rate.priceInrPerKg?.toFixed(4) ?? null,
    minimumQuantity: rate.minimumQuantity.toFixed(3),
    minimumUnit: rate.minimumUnit,
    validFrom: dateOnly(rate.validFrom),
    validUntil: dateOnly(rate.validUntil),
    lastConfirmedAt: rate.lastConfirmedAt!.toISOString(),
  };
}

const order: Record<
  RateQueryDto['sort'],
  Prisma.WholesaleRateOrderByWithRelationInput
> = {
  recent: { lastConfirmedAt: 'desc' },
  expiring: { validUntil: 'asc' },
  price: { priceInrPerKg: { sort: 'asc', nulls: 'last' } },
};

@Injectable()
export class PublicRateService {
  constructor(private readonly db: DatabaseService) {}

  async list(query: RateQueryDto) {
    const termSearch = query.q?.trim().replace(/[\\%_]/g, '\\$&');
    const search = { contains: termSearch, mode: 'insensitive' as const };
    const filters: Prisma.WholesaleRateWhereInput = {
      ...(query.type && { teaType: { slug: query.type } }),
      ...(query.grade && { grade: { slug: query.grade } }),
      ...(query.origin && { product: { origin: { slug: query.origin } } }),
      ...((query.company || query.region) && {
        organization: {
          ...(query.company && { slug: query.company }),
          ...(query.region && { region: { slug: query.region } }),
        },
      }),
      ...(query.priced && {
        priceInrPerKg: query.priced === 'true' ? { not: null } : null,
      }),
      ...(termSearch && {
        OR: [
          { sku: search },
          { organization: { publicName: search } },
          { product: { title: search } },
          { teaType: { name: search } },
          { grade: { name: search } },
        ],
      }),
    };
    const where = { AND: [publicRateWhere(), filters] };
    const [rows, total] = await this.db.client.$transaction(
      [
        this.db.client.wholesaleRate.findMany({
          where,
          select: fields,
          skip: (query.page - 1) * query.limit,
          take: query.limit,
          orderBy: [order[query.sort], { id: 'asc' }],
        }),
        this.db.client.wholesaleRate.count({ where }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    return {
      items: rows.map(publicRate),
      total,
      page: query.page,
      limit: query.limit,
      pages: Math.max(1, Math.ceil(total / query.limit)),
    };
  }

  async detail(id: string) {
    const rate = await this.db.client.wholesaleRate.findFirst({
      where: { AND: [{ id }, publicRateWhere()] },
      select: fields,
    });
    if (!rate) throw new NotFoundException();
    return publicRate(rate);
  }
}
