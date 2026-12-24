import { notifyOrganizationOwners } from '../account/notifications';
import { Injectable } from '@nestjs/common';
import { ApiProblem } from '../common/api-problem';
import { DatabaseService } from '../database/database.module';
import { Prisma } from '../generated/prisma/client';
import type {
  CompanyLifecycleInputDto,
  CompanyLifecycleQueryDto,
} from './company-lifecycle.dto';

const selectable = () =>
  ({
    isDemo: false,
    publishedAt: { lte: new Date() },
    status: { in: ['APPROVED', 'SUSPENDED'] },
  }) satisfies Prisma.OrganizationWhereInput;
const fields = {
  id: true,
  publicName: true,
  slug: true,
  status: true,
} as const;
const missing = () =>
  new ApiProblem(
    'COMPANY_LIFECYCLE_NOT_FOUND',
    'The company is unavailable for lifecycle management.',
    404,
  );
const conflict = () =>
  new ApiProblem(
    'COMPANY_LIFECYCLE_CONFLICT',
    'The company state changed. Reload and review it before acting.',
    409,
  );

@Injectable()
export class CompanyLifecycleService {
  constructor(private readonly db: DatabaseService) {}

  async list({ page, q }: CompanyLifecycleQueryDto) {
    const search = q?.replace(/[\\%_]/g, '\\$&');
    const where: Prisma.OrganizationWhereInput = {
      ...selectable(),
      ...(search && { publicName: { contains: search, mode: 'insensitive' } }),
    };
    const db = this.db.client;
    const [items, total] = await db.$transaction(
      [
        db.organization.findMany({
          where,
          select: fields,
          orderBy: [{ publicName: 'asc' }, { id: 'asc' }],
          skip: (page - 1) * 20,
          take: 20,
        }),
        db.organization.count({ where }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    return { items, total, page };
  }

  async detail(id: string) {
    const company = await this.db.client.organization.findFirst({
      where: { id, ...selectable() },
      select: {
        ...fields,
        updatedAt: true,
        publishedAt: true,
        lifecycleEvents: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] },
      },
    });
    if (!company) throw missing();
    const { updatedAt, lifecycleEvents, ...result } = company;
    return {
      ...result,
      version: updatedAt,
      history: lifecycleEvents.map(
        ({
          id,
          actorId,
          previousStatus,
          resultingStatus,
          reason,
          createdAt,
        }) => ({
          id,
          actorId,
          previousStatus,
          resultingStatus,
          reason,
          createdAt,
        }),
      ),
    };
  }

  async transition(
    id: string,
    actor: string,
    action: 'suspend' | 'reactivate',
    input: CompanyLifecycleInputDto,
  ) {
    const previousStatus = action === 'suspend' ? 'APPROVED' : 'SUSPENDED';
    const resultingStatus = action === 'suspend' ? 'SUSPENDED' : 'APPROVED';
    if (input.expectedStatus !== previousStatus) throw conflict();
    if (!input.reason || input.reason.includes('\0'))
      throw new ApiProblem(
        'COMPANY_LIFECYCLE_REASON',
        'Enter a valid reason.',
        422,
      );
    return this.db.client.$transaction(async (tx) => {
      const grant = await tx.$queryRaw<{ userId: string }[]>`
        SELECT a."userId" FROM "AdminAccess" a JOIN "AppUser" u ON u.id = a."userId"
        WHERE a."userId" = ${actor}::uuid AND a."revokedAt" IS NULL AND u.status = 'ACTIVE'
        FOR SHARE OF a, u
      `;
      if (!grant.length)
        throw new ApiProblem(
          'ADMIN_ACCESS_DENIED',
          'Administrator access is required.',
          403,
        );
      await tx.$queryRaw`SELECT id FROM "Organization" WHERE id = ${id}::uuid FOR UPDATE`;
      const company = await tx.organization.findFirst({
        where: { id, ...selectable() },
        select: { status: true, updatedAt: true, publicName: true },
      });
      if (!company) throw missing();
      if (
        company.status !== previousStatus ||
        company.updatedAt.toISOString() !== input.version
      )
        throw conflict();
      // Preserve the original publication and invalidate only this company's still-usable intents.
      const now = new Date();
      const version = new Date(
        Math.max(now.getTime(), company.updatedAt.getTime() + 1),
      );
      await tx.organization.update({
        where: { id },
        data: { status: resultingStatus, updatedAt: version },
      });
      if (action === 'suspend') {
        await tx.contactIntent.updateMany({
          where: {
            organizationId: id,
            cancelledAt: null,
            expiresAt: { gt: now },
          },
          data: { cancelledAt: now },
        });
      }
      await tx.companyLifecycleEvent.create({
        data: {
          organizationId: id,
          actorId: actor,
          previousStatus,
          resultingStatus,
          reason: input.reason,
          createdAt: version,
        },
      });
      // The internal lifecycle reason stays with Admin; owners see the change.
      await notifyOrganizationOwners(tx, id, {
        type: 'ORGANIZATION_STATUS_CHANGED',
        params: { company: company.publicName },
        destination: `/studio/${id}`,
        entity: { type: 'Organization', id },
        dedupeKey: `company-lifecycle:${id}:${version.toISOString()}`,
      });
    });
  }
}
