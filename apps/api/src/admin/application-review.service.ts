import { notifyOrganizationOwners } from '../account/notifications';
import { Injectable } from '@nestjs/common';
import { ApiProblem } from '../common/api-problem';
import { DatabaseService } from '../database/database.module';
import { Prisma } from '../generated/prisma/client';
import { PrivateEvidenceStore } from '../studio/private-evidence.store';
import {
  applicationStates,
  type ApplicationDecisionDto,
  type ApplicationQueryDto,
} from './application-review.dto';

const include = {
  organization: { select: { status: true, publishedAt: true } },
  evidenceLinks: { include: { evidence: true } },
} as const;
type Application = Prisma.OrganizationRevisionGetPayload<{
  include: typeof include;
}>;
type Evidence = Application['evidenceLinks'][number]['evidence'];
const initial = {
  isInitial: true,
  submittedAt: { not: null },
  organization: { isDemo: false },
} as const;
const missing = () =>
  new ApiProblem('APPLICATION_NOT_FOUND', 'Application not found.', 404);
const stale = () =>
  new ApiProblem(
    'APPLICATION_CONFLICT',
    'This submission has changed. Reload before reviewing it.',
    409,
  );
const unsafe = () =>
  new ApiProblem(
    'EVIDENCE_NOT_READY',
    'Both private documents must pass safety checks and be reviewed before approval.',
    409,
  );

function history(
  row: Pick<
    Application,
    | 'id'
    | 'version'
    | 'status'
    | 'initialDecision'
    | 'submittedAt'
    | 'reviewedAt'
    | 'reviewReason'
    | 'reviewedByUserId'
  >,
) {
  return {
    id: row.id,
    version: row.version,
    status: row.initialDecision ?? row.status,
    submittedAt: row.submittedAt?.toISOString() ?? null,
    reviewedAt: row.reviewedAt?.toISOString() ?? null,
    reason: row.reviewReason,
    reviewerId: row.reviewedByUserId,
  };
}

function readiness(evidence: Evidence[]) {
  if (
    evidence.length !== 2 ||
    new Set(evidence.map((item) => item.kind)).size !== 2
  )
    return 'MISSING';
  if (evidence.some((item) => item.scanStatus === 'REJECTED'))
    return 'REJECTED';
  return evidence.every((item) => item.scanStatus === 'ACCEPTED')
    ? 'ACCEPTED'
    : 'PENDING';
}

@Injectable()
export class ApplicationReviewService {
  constructor(
    private readonly db: DatabaseService,
    private readonly storage: PrivateEvidenceStore,
  ) {}

  private async labels(rows: Application[]) {
    const [regions, roles] = await Promise.all([
      this.db.client.region.findMany({
        where: { id: { in: rows.map((row) => row.regionId) } },
        select: { id: true, name: true },
      }),
      this.db.client.businessRole.findMany({
        where: { id: { in: rows.flatMap((row) => row.roleIds) } },
        select: { id: true, name: true },
      }),
    ]);
    const regionNames = new Map(regions.map((item) => [item.id, item.name]));
    const roleNames = new Map(roles.map((item) => [item.id, item.name]));
    return rows.map((row) => ({
      ...history(row),
      organizationId: row.organizationId,
      publicName: row.publicName,
      ownerId: row.createdByUserId,
      city: row.city,
      countryCode: row.countryCode,
      region: regionNames.get(row.regionId) ?? '',
      categories: row.roleIds.flatMap((id) => roleNames.get(id) ?? []),
      evidenceStatus: readiness(row.evidenceLinks.map((link) => link.evidence)),
    }));
  }

  async queue(query: ApplicationQueryDto) {
    const { page, pageSize, search } = query;
    const where: Prisma.OrganizationRevisionWhereInput = {
      ...initial,
      ...(!query.status || query.status === 'IN_REVIEW'
        ? { status: 'IN_REVIEW' }
        : { initialDecision: query.status }),
      ...(search && {
        OR: ['publicName', 'legalName', 'city'].map((field) => ({
          [field]: { contains: search, mode: 'insensitive' },
        })),
      }),
    };
    const [rows, total] = await this.db.client.$transaction(
      [
        this.db.client.organizationRevision.findMany({
          where,
          include,
          orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }],
          skip: (page - 1) * pageSize,
          take: pageSize,
        }),
        this.db.client.organizationRevision.count({ where }),
      ],
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
    return { items: await this.labels(rows), total, page, pageSize };
  }

  private async find(
    id: string,
    db: Prisma.TransactionClient = this.db.client,
  ) {
    const row = await db.organizationRevision.findFirst({
      where: {
        id,
        ...initial,
        status: { in: [...applicationStates, 'WITHDRAWN'] },
      },
      include,
    });
    if (!row) throw missing();
    return row;
  }

  async detail(id: string) {
    const row = await this.find(id);
    const [
      summary,
      teaTypes,
      processingMethods,
      channels,
      submissions,
      reviewAvailable,
    ] = await Promise.all([
      this.labels([row]),
      this.db.client.teaType.findMany({
        where: { id: { in: row.teaTypeIds } },
        select: { name: true },
      }),
      this.db.client.processingMethod.findMany({
        where: { id: { in: row.processingMethodIds } },
        select: { name: true },
      }),
      this.db.client.contactChannel.findMany({
        where: { organizationId: row.organizationId },
        select: { kind: true, status: true, isActive: true },
      }),
      this.db.client.organizationRevision.findMany({
        where: { ...initial, organizationId: row.organizationId },
        orderBy: { version: 'desc' },
        take: 50,
        select: {
          id: true,
          version: true,
          status: true,
          initialDecision: true,
          submittedAt: true,
          reviewedAt: true,
          reviewReason: true,
          reviewedByUserId: true,
        },
      }),
      this.storage.reviewAvailable('evidence'),
    ]);
    return {
      ...summary[0]!,
      legalName: row.legalName,
      description: row.description,
      capabilities: row.capabilities,
      teaTypes: teaTypes.map((item) => item.name),
      processingMethods: processingMethods.map((item) => item.name),
      publicationStatus: row.organization.status,
      reviewAvailable,
      channels,
      history: submissions.map(history),
      evidence: row.evidenceLinks.map(({ evidence }) => ({
        id: evidence.id,
        kind: evidence.kind,
        originalFileName: evidence.originalFileName,
        mimeType: evidence.mimeType,
        byteSize: evidence.byteSize,
        scanStatus: evidence.scanStatus,
        createdAt: evidence.createdAt.toISOString(),
      })),
    };
  }

  async safeBytes(asset: Evidence) {
    return this.storage.readAccepted(asset);
  }

  async download(id: string, evidenceId: string) {
    const row = await this.find(id);
    const asset = row.evidenceLinks.find(
      (item) => item.evidenceId === evidenceId,
    )?.evidence;
    if (!asset) throw missing();
    return this.safeBytes(asset);
  }

  private async assertDecision(
    db: Prisma.TransactionClient,
    id: string,
    version: number,
    reviewerId: string,
  ) {
    const row = await this.find(id, db);
    if (
      row.version !== version ||
      row.status !== 'IN_REVIEW' ||
      row.organization.status !== 'IN_REVIEW' ||
      row.organization.publishedAt ||
      (await db.organizationRevision.count({
        where: {
          organizationId: row.organizationId,
          isInitial: true,
          version: { gt: version },
        },
      }))
    )
      throw stale();
    const member = await db.organizationMembership.findUnique({
      where: {
        organizationId_userId: {
          organizationId: row.organizationId,
          userId: reviewerId,
        },
      },
      select: { userId: true },
    });
    if (member || row.createdByUserId === reviewerId)
      throw new ApiProblem(
        'REVIEW_CONFLICT_OF_INTEREST',
        'A business member cannot decide their own application.',
        403,
      );
    const reviewer = await db.adminAccess.findFirst({
      where: {
        userId: reviewerId,
        revokedAt: null,
        user: { status: 'ACTIVE' },
      },
      select: { userId: true },
    });
    if (!reviewer)
      throw new ApiProblem(
        'ADMIN_ACCESS_DENIED',
        'Administrator access is required.',
        403,
      );
    return row;
  }

  async decide(id: string, reviewerId: string, body: ApplicationDecisionDto) {
    const { decision, version } = body;
    const reason = body.reason?.trim() || null;
    if (decision !== 'APPROVED' && !reason)
      throw new ApiProblem(
        'REVIEW_REASON_REQUIRED',
        'Enter a reason for this decision.',
        422,
      );
    let checked = new Map<string, string>();
    if (decision === 'APPROVED') {
      const row = await this.assertDecision(
        this.db.client,
        id,
        version,
        reviewerId,
      );
      const assets = row.evidenceLinks.map((link) => link.evidence);
      const reviewed = body.reviewedEvidenceIds ?? [];
      if (
        readiness(assets) !== 'ACCEPTED' ||
        reviewed.length !== 2 ||
        assets.some((asset) => !reviewed.includes(asset.id))
      )
        throw unsafe();
      await Promise.all(assets.map((asset) => this.safeBytes(asset)));
      checked = new Map(assets.map((asset) => [asset.id, asset.sha256]));
    }
    try {
      return await this.db.client.$transaction(
        async (tx) => {
          const row = await this.assertDecision(tx, id, version, reviewerId);
          const where = { organizationId: row.organizationId };
          const now = new Date();
          if (decision === 'APPROVED') {
            const current = row.evidenceLinks.map((link) => link.evidence);
            if (
              readiness(current) !== 'ACCEPTED' ||
              current.some((asset) => checked.get(asset.id) !== asset.sha256)
            )
              throw unsafe();
            await tx.organizationRole.deleteMany({ where });
            await tx.organizationTeaType.deleteMany({ where });
            await tx.organizationProcessingMethod.deleteMany({ where });
            await tx.organizationRole.createMany({
              data: row.roleIds.map((roleId) => ({ ...where, roleId })),
            });
            await tx.organizationTeaType.createMany({
              data: row.teaTypeIds.map((teaTypeId) => ({
                ...where,
                teaTypeId,
              })),
            });
            await tx.organizationProcessingMethod.createMany({
              data: row.processingMethodIds.map((processingMethodId) => ({
                ...where,
                processingMethodId,
              })),
            });
          } else {
            await tx.contactChannel.updateMany({
              where: { ...where, status: 'IN_REVIEW' },
              data: { status: 'DRAFT', isActive: false },
            });
            await tx.mediaReview.updateMany({
              where: { ...where, status: 'IN_REVIEW', action: 'PUBLISH' },
              data: {
                status: 'WITHDRAWN',
                reviewedAt: now,
                reviewerId,
                reason,
              },
            });
            await tx.mediaAsset.updateMany({
              where: { ...where, status: 'IN_REVIEW' },
              data: { status: 'DRAFT', visibility: 'PRIVATE' },
            });
          }
          const changed = await tx.organization.updateMany({
            where: {
              id: row.organizationId,
              status: 'IN_REVIEW',
              isDemo: false,
              publishedAt: null,
            },
            data:
              decision === 'APPROVED'
                ? {
                    status: 'APPROVED',
                    publishedAt: now,
                    publicName: row.publicName,
                    legalName: row.legalName,
                    city: row.city,
                    regionId: row.regionId,
                    countryCode: row.countryCode,
                    description: row.description,
                    capabilities: row.capabilities,
                  }
                : { status: decision === 'REJECTED' ? 'REJECTED' : 'DRAFT' },
          });
          if (!changed.count) throw stale();
          const review = await tx.organizationRevision.update({
            where: { id, version, status: 'IN_REVIEW' },
            data: {
              status: decision,
              initialDecision: decision,
              reviewedByUserId: reviewerId,
              reviewedAt: now,
              reviewReason: reason,
              reviewedEvidenceIds: [...checked.keys()],
            },
          });
          await notifyOrganizationOwners(tx, row.organizationId, {
            type:
              decision === 'APPROVED'
                ? 'PUBLICATION_APPROVED'
                : decision === 'REJECTED'
                  ? 'PUBLICATION_REJECTED'
                  : 'CORRECTION_REQUESTED',
            params: { company: row.publicName, reason: reason ?? undefined },
            destination: `/studio/${row.organizationId}`,
            entity: { type: 'OrganizationRevision', id },
            dedupeKey: `revision-decision:${id}:${version}`,
          });
          return history(review);
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        ['P2034', 'P2025'].includes(error.code)
      )
        throw stale();
      throw error;
    }
  }
}
