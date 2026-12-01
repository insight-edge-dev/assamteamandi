import { Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import type { Principal } from '../auth/auth.guards';
import { requireVerifiedIdentity } from '../auth/identity-policy';
import { ApiProblem } from '../common/api-problem';
import { DatabaseService } from '../database/database.module';
import { publicTeaSpecifications } from '../discovery/public-policy';
import {
  Prisma,
  type ProductReview,
  type TeaProduct,
} from '../generated/prisma/client';
import {
  isPublished,
  productConflict,
  productSnapshot,
  productTransaction,
  requireActiveTeaTaxonomy,
  storedProductSnapshot,
  type ProductSnapshot,
} from './product-publication';
import type { StudioTeaInputDto } from './studio.dto';

const reviews = { orderBy: { version: 'desc' }, take: 1 } as const;
const editableCompany = ['DRAFT', 'REJECTED', 'APPROVED'];
const missing = () =>
  new ApiProblem('NOT_FOUND', 'Business or product not found.', 404);
const locked = () =>
  new ApiProblem(
    'PUBLICATION_LOCKED',
    'The company or product is unavailable in its current publication state.',
    409,
  );

function summary(product: TeaProduct, review?: ProductReview) {
  const proposed =
    review &&
    product.status === 'APPROVED' &&
    ['DRAFT', 'IN_REVIEW', 'CHANGES_REQUESTED', 'REJECTED'].includes(
      review.status,
    )
      ? storedProductSnapshot(review.proposed)
      : null;
  const { id, organizationId, slug, status } = product;
  return {
    id,
    organizationId,
    slug,
    status,
    ...(proposed ?? productSnapshot(product)),
    ...(review && {
      reviewAction: review.action,
      reviewStatus: review.status,
      reviewReason: review.reason,
    }),
  };
}

@Injectable()
export class StudioProductService {
  constructor(private readonly db: DatabaseService) {}

  private async company(
    tx: Prisma.TransactionClient,
    principal: Principal,
    organizationId: string,
  ) {
    requireVerifiedIdentity(principal.user);
    if (!principal.account) throw missing();
    const organization = await tx.organization.findFirst({
      where: {
        id: organizationId,
        isDemo: false,
        memberships: {
          some: { userId: principal.account.id, user: { status: 'ACTIVE' } },
        },
      },
      select: { status: true, publishedAt: true },
    });
    if (!organization) throw missing();
    return { ...organization, actor: principal.account.id };
  }

  private async find(
    tx: Prisma.TransactionClient,
    organizationId: string,
    id: string,
  ) {
    const product = await tx.teaProduct.findFirst({
      where: { id, organizationId },
      include: { reviews },
    });
    if (!product) throw missing();
    return product;
  }

  private async values(
    tx: Prisma.TransactionClient,
    input: StudioTeaInputDto,
    existing: Prisma.JsonObject = {},
  ): Promise<ProductSnapshot> {
    const { teaTypeId, originId, specifications } = input;
    const title = input.title.trim();
    const description = input.description.trim();
    if (title.length < 2)
      throw new ApiProblem('INVALID_TEA_DETAILS', 'Enter a product name.', 422);
    let nextSpecifications = existing;
    if (specifications !== undefined) {
      const invalid = () =>
        new ApiProblem(
          'INVALID_TEA_SPECIFICATIONS',
          'Use supported specification names and text values up to 500 characters.',
          422,
        );
      if (!specifications) throw invalid();
      const entries = Object.entries(specifications);
      if (
        entries.some(
          ([key, value]) =>
            !publicTeaSpecifications.has(key) ||
            typeof value !== 'string' ||
            value.length > 500 ||
            value.includes('\0'),
        )
      )
        throw invalid();
      const retained = Object.entries(existing).filter(
        ([key]) => !publicTeaSpecifications.has(key),
      );
      const additions = entries
        .map(([key, value]) => [key, value.trim()] as const)
        .filter(([, value]) => Boolean(value));
      nextSpecifications = Object.fromEntries([...retained, ...additions]);
      if (Buffer.byteLength(JSON.stringify(nextSpecifications), 'utf8') > 7000)
        throw invalid();
    }
    await requireActiveTeaTaxonomy(tx, input);
    return {
      title,
      description,
      teaTypeId,
      originId,
      gradeId: input.gradeId ?? null,
      processingMethodId: input.processingMethodId ?? null,
      specifications: nextSpecifications,
    };
  }

  async list(principal: Principal, organizationId: string) {
    const db = this.db.client;
    await this.company(db, principal, organizationId);
    const products = await db.teaProduct.findMany({
      where: { organizationId },
      include: { reviews },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    return products.map((product) => summary(product, product.reviews[0]));
  }

  create(
    principal: Principal,
    organizationId: string,
    input: StudioTeaInputDto,
  ) {
    return productTransaction(this.db.client, async (tx) => {
      const company = await this.company(tx, principal, organizationId);
      if (!editableCompany.includes(company.status)) throw locked();
      const values = await this.values(tx, input);
      const base =
        values.title
          .toLowerCase()
          .normalize('NFKD')
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '')
          .slice(0, 70)
          .replace(/-$/, '') || 'tea';
      return summary(
        await tx.teaProduct.create({
          data: {
            organizationId,
            ...values,
            slug: `${base}-${randomBytes(5).toString('hex')}`,
          },
        }),
      );
    });
  }

  update(
    principal: Principal,
    organizationId: string,
    id: string,
    input: StudioTeaInputDto,
  ) {
    return productTransaction(this.db.client, async (tx) => {
      const company = await this.company(tx, principal, organizationId);
      const product = await this.find(tx, organizationId, id);
      const latest = product.reviews[0];
      if (
        !editableCompany.includes(company.status) ||
        latest?.status === 'IN_REVIEW'
      )
        throw locked();
      if (product.status === 'ARCHIVED')
        throw new ApiProblem(
          'PRODUCT_NOT_EDITABLE',
          'Tea draft not found or locked.',
          404,
        );
      const baseline = productSnapshot(product);
      const draft = latest?.status === 'DRAFT' ? latest : null;
      const previous =
        latest?.action === 'PUBLISH' &&
        ['DRAFT', 'CHANGES_REQUESTED', 'REJECTED'].includes(latest.status)
          ? storedProductSnapshot(latest.proposed)
          : null;
      const values = await this.values(
        tx,
        input,
        previous?.specifications ?? baseline.specifications,
      );
      if (['DRAFT', 'REJECTED'].includes(product.status)) {
        const updated = await tx.teaProduct.update({
          where: { id, organizationId },
          data: { ...values, status: 'DRAFT' },
        });
        return summary(updated, latest);
      }
      if (!isPublished(product) || !isPublished(company)) throw locked();
      const data = {
        title: values.title,
        proposed: values,
        submittedById: company.actor,
        productUpdatedAt: product.updatedAt,
        previous: baseline,
      };
      const revision = draft
        ? await tx.productReview.update({ where: { id: draft.id }, data })
        : await tx.productReview.create({
            data: {
              ...data,
              organizationId,
              productId: id,
              version: (latest?.version ?? 0) + 1,
              action: 'PUBLISH',
              status: 'DRAFT',
            },
          });
      return summary(product, revision);
    });
  }

  submit(principal: Principal, organizationId: string, id: string) {
    return productTransaction(this.db.client, async (tx) => {
      const company = await this.company(tx, principal, organizationId);
      if (!isPublished(company)) throw locked();
      const product = await this.find(tx, organizationId, id);
      const latest = product.reviews[0];
      const submittedAt = new Date();
      if (isPublished(product)) {
        if (
          latest?.status !== 'DRAFT' ||
          latest.productUpdatedAt.getTime() !== product.updatedAt.getTime()
        )
          throw productConflict();
        const proposal = storedProductSnapshot(latest.proposed);
        if (!proposal) throw productConflict();
        await requireActiveTeaTaxonomy(tx, proposal);
        const review = await tx.productReview.update({
          where: { id: latest.id, status: 'DRAFT' },
          data: {
            submittedAt,
            submittedById: company.actor,
            status: 'IN_REVIEW',
          },
        });
        return summary(product, review);
      }
      if (
        !['DRAFT', 'REJECTED'].includes(product.status) ||
        latest?.status === 'IN_REVIEW'
      )
        throw productConflict();
      const proposed = productSnapshot(product);
      await requireActiveTeaTaxonomy(tx, proposed);
      const submitted = await tx.teaProduct.update({
        where: { id, organizationId },
        data: { status: 'IN_REVIEW', updatedAt: submittedAt },
      });
      const review = await tx.productReview.create({
        data: {
          organizationId,
          productId: id,
          action: 'PUBLISH',
          status: 'IN_REVIEW',
          version: (latest?.version ?? 0) + 1,
          productUpdatedAt: submitted.updatedAt,
          proposed,
          title: proposed.title,
          submittedById: company.actor,
          submittedAt,
        },
      });
      return summary(submitted, review);
    });
  }

  archive(principal: Principal, organizationId: string, id: string) {
    return productTransaction(this.db.client, async (tx) => {
      const company = await this.company(tx, principal, organizationId);
      const product = await this.find(tx, organizationId, id);
      const latest = product.reviews[0];
      if (
        !editableCompany.includes(company.status) ||
        latest?.status === 'IN_REVIEW'
      )
        throw locked();
      if (['DRAFT', 'REJECTED'].includes(product.status)) {
        const updated = await tx.teaProduct.update({
          where: { id, organizationId },
          data: { status: 'ARCHIVED', publishedAt: null },
        });
        return summary(updated, latest);
      }
      if (!isPublished(product) || !isPublished(company)) throw locked();
      if (latest?.status === 'DRAFT')
        await tx.productReview.update({
          where: { id: latest.id },
          data: { status: 'WITHDRAWN' },
        });
      const review = await tx.productReview.create({
        data: {
          organizationId,
          productId: id,
          action: 'ARCHIVE',
          status: 'IN_REVIEW',
          version: (latest?.version ?? 0) + 1,
          productUpdatedAt: product.updatedAt,
          previous: productSnapshot(product),
          title: product.title,
          submittedById: company.actor,
          submittedAt: new Date(),
        },
      });
      return summary(product, review);
    });
  }
}
