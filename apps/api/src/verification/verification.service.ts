import { notifyOrganizationOwners } from '../account/notifications';
import { Injectable } from '@nestjs/common';
import type { Principal } from '../auth/auth.guards';
import { requireVerifiedIdentity } from '../auth/identity-policy';
import { ApiProblem } from '../common/api-problem';
import { DatabaseService } from '../database/database.module';
import { lockPublicationCompany } from '../discovery/publication-lock';
import {
  Prisma,
  type BusinessEvidenceAsset,
  type BusinessVerification,
} from '../generated/prisma/client';
import { PrivateEvidenceStore } from '../studio/private-evidence.store';
import type {
  VerificationDecisionDto,
  VerificationQueryDto,
} from './verification.dto';
import {
  currentVerificationWhere,
  eligibleBusiness,
  verificationApproval,
  verificationState,
} from './verification-policy';

const evidenceLinks = {
  include: { evidence: true },
  orderBy: { evidenceId: 'asc' },
} as const;
const company = {
  select: { publicName: true, status: true, publishedAt: true, isDemo: true },
} as const;
const include = {
  organization: company,
  submittedBy: { select: { fullName: true, emailNormalized: true } },
  evidence: evidenceLinks,
} as const;
const missing = () =>
  new ApiProblem('VERIFICATION_NOT_FOUND', 'Verification case not found.', 404);
const stale = () =>
  new ApiProblem(
    'VERIFICATION_CONFLICT',
    'The verification state changed. Reload and try again.',
    409,
  );
const ineligible = () =>
  new ApiProblem(
    'VERIFICATION_INELIGIBLE',
    'A published business is required.',
    409,
  );
const unsafe = () =>
  new ApiProblem(
    'EVIDENCE_NOT_READY',
    'Both documents must be available and pass safety checks.',
    409,
  );

function outcome(row: BusinessVerification, now = new Date()) {
  return {
    id: row.id,
    version: row.version,
    status: verificationState(row, now),
    submittedAt: row.submittedAt.toISOString(),
    reviewedAt: row.reviewedAt?.toISOString() ?? null,
    expiresAt: row.expiresAt?.toISOString() ?? null,
    reason: row.reason,
    revokedAt: row.revokedAt?.toISOString() ?? null,
    revocationReason: row.revocationReason,
  };
}

function document(asset: BusinessEvidenceAsset) {
  const {
    id,
    kind,
    originalFileName,
    mimeType,
    byteSize,
    scanStatus,
    createdAt,
  } = asset;
  return {
    id,
    kind,
    originalFileName,
    mimeType,
    byteSize,
    scanStatus,
    createdAt: createdAt.toISOString(),
  };
}

function requiredEvidence(assets: BusinessEvidenceAsset[]) {
  return (
    assets.length === 2 &&
    assets.some((asset) => asset.kind === 'BUSINESS_IDENTITY') &&
    assets.some((asset) => asset.kind === 'REPRESENTATIVE_AUTHORITY') &&
    assets[0]?.sha256 !== assets[1]?.sha256
  );
}

function queueItem(
  row: BusinessVerification & {
    organization: { publicName: string; status: string };
  },
  now: Date,
) {
  return {
    ...outcome(row, now),
    company: row.organization.publicName,
    publicationStatus: row.organization.status,
  };
}

@Injectable()
export class VerificationService {
  constructor(
    private readonly db: DatabaseService,
    private readonly storage: PrivateEvidenceStore,
  ) {}

  private transaction<T>(action: (tx: Prisma.TransactionClient) => Promise<T>) {
    return this.db.client
      .$transaction(action, { isolationLevel: 'Serializable' })
      .catch((error: unknown) => {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          ['P2002', 'P2025', 'P2034'].includes(error.code)
        )
          throw stale();
        throw error;
      });
  }

  private async owned(
    tx: Prisma.TransactionClient,
    principal: Principal,
    id: string,
  ) {
    requireVerifiedIdentity(principal.user);
    if (!principal.account) throw missing();
    const org = await tx.organization.findFirst({
      where: {
        id,
        isDemo: false,
        memberships: {
          some: {
            userId: principal.account.id,
            role: 'OWNER',
            user: { status: 'ACTIVE' },
          },
        },
      },
      ...company,
    });
    if (!org) throw missing();
    return org;
  }

  async status(principal: Principal, id: string) {
    return this.db.client.$transaction(
      async (tx) => {
        const org = await this.owned(tx, principal, id);
        const latest = await tx.businessVerification.findFirst({
          where: { organizationId: id },
          orderBy: { version: 'desc' },
          include: { evidence: evidenceLinks },
        });
        return {
          eligible: eligibleBusiness(org),
          latest: latest ? outcome(latest) : null,
          evidence:
            latest?.evidence.map((item) => document(item.evidence)) ?? [],
        };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }

  submit(principal: Principal, id: string, ids: string[]) {
    return this.transaction(async (tx) => {
      const org = await this.owned(tx, principal, id);
      if (!eligibleBusiness(org)) throw ineligible();
      const latest = await tx.businessVerification.findFirst({
        where: { organizationId: id },
        orderBy: { version: 'desc' },
      });
      if (
        latest &&
        ['IN_REVIEW', 'VERIFIED'].includes(verificationState(latest))
      )
        throw stale();
      const assets = await tx.businessEvidenceAsset.findMany({
        where: { organizationId: id, id: { in: ids } },
      });
      if (
        !requiredEvidence(assets) ||
        assets.some((asset) => asset.scanStatus === 'REJECTED')
      )
        throw new ApiProblem(
          'VERIFICATION_EVIDENCE_REQUIRED',
          'Select a distinct private document for each required category.',
          422,
        );
      const row = await tx.businessVerification.create({
        data: {
          organizationId: id,
          version: (latest?.version ?? 0) + 1,
          submittedById: principal.account!.id,
        },
      });
      await tx.verificationEvidence.createMany({
        data: assets.map((asset) => ({
          verificationId: row.id,
          organizationId: id,
          evidenceId: asset.id,
        })),
      });
      return {
        eligible: true,
        latest: outcome(row),
        evidence: assets.map(document),
      };
    });
  }

  async queue(query: VerificationQueryDto) {
    const now = new Date();
    const status = query.status ?? 'IN_REVIEW';
    const states: Record<
      NonNullable<VerificationQueryDto['status']>,
      Prisma.BusinessVerificationWhereInput
    > = {
      IN_REVIEW: { status: 'IN_REVIEW' },
      VERIFIED: currentVerificationWhere(now),
      EXPIRED: { ...verificationApproval, expiresAt: { lte: now } },
      REVOKED: { status: 'APPROVED', revokedAt: { not: null } },
      CHANGES_REQUESTED: { status: 'CHANGES_REQUESTED' },
      REJECTED: { status: 'REJECTED' },
    };
    const where: Prisma.BusinessVerificationWhereInput = {
      ...states[status],
      organization: {
        isDemo: false,
        ...(query.company && {
          publicName: {
            contains: query.company.replace(/[\\%_]/g, '\\$&'),
            mode: 'insensitive',
          },
        }),
      },
    };
    const db = this.db.client;
    const [rows, total] = await db.$transaction(
      [
        db.businessVerification.findMany({
          where,
          include: { organization: company },
          skip: (query.page - 1) * 20,
          take: 20,
          orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }],
        }),
        db.businessVerification.count({ where }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    return {
      page: query.page,
      total,
      items: rows.map((row) => queueItem(row, now)),
    };
  }

  private async find(tx: Prisma.TransactionClient, id: string) {
    const row = await tx.businessVerification.findFirst({
      where: { id, organization: { isDemo: false } },
      include,
    });
    if (!row) throw missing();
    return row;
  }

  async detail(id: string) {
    const db = this.db.client;
    const row = await this.find(db, id);
    const assets = row.evidence.map((item) => item.evidence);
    const history = await db.businessVerification.findMany({
      where: { organizationId: row.organizationId },
      orderBy: { version: 'desc' },
      take: 50,
    });
    const now = new Date();
    return {
      ...queueItem(row, now),
      ownerName: row.submittedBy.fullName,
      ownerEmail: row.submittedBy.emailNormalized,
      evidence: assets.map(document),
      history: history.map((item) => ({
        ...outcome(item, now),
        reviewerId: item.reviewerId,
        revokedById: item.revokedById,
      })),
      approvalAvailable:
        row.status === 'IN_REVIEW' &&
        eligibleBusiness(row.organization, now) &&
        requiredEvidence(assets) &&
        assets.every((asset) => asset.scanStatus === 'ACCEPTED') &&
        (await this.storage.reviewAvailable('evidence')),
      canRevoke: row.status === 'APPROVED' && row.revokedAt === null,
    };
  }

  async download(id: string, evidenceId: string) {
    const row = await this.find(this.db.client, id);
    const asset = row.evidence.find(
      (item) => item.evidenceId === evidenceId,
    )?.evidence;
    if (!asset) throw missing();
    return this.storage.readAccepted(asset);
  }

  private async reviewer(
    tx: Prisma.TransactionClient,
    actor: string,
    organizationId: string,
    submitterId: string,
  ) {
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
      actor === submitterId ||
      (await tx.organizationMembership.findUnique({
        where: { organizationId_userId: { organizationId, userId: actor } },
        select: { userId: true },
      }))
    )
      throw new ApiProblem(
        'REVIEW_CONFLICT_OF_INTEREST',
        'A business member cannot decide their own verification.',
        403,
      );
  }

  async decide(id: string, actor: string, input: VerificationDecisionDto) {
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
    if (
      initial.version !== version ||
      (decision === 'REVOKED'
        ? initial.status !== 'APPROVED' || initial.revokedAt !== null
        : initial.status !== 'IN_REVIEW')
    )
      throw stale();
    await this.reviewer(
      db,
      actor,
      initial.organizationId,
      initial.submittedById,
    );
    const verified = new Map<string, string>();
    if (decision === 'APPROVED') {
      if (!eligibleBusiness(initial.organization)) throw ineligible();
      const assets = initial.evidence.map((item) => item.evidence);
      const reviewed = new Set(input.reviewedEvidenceIds);
      if (
        !requiredEvidence(assets) ||
        reviewed.size !== assets.length ||
        !assets.every((asset) => reviewed.has(asset.id))
      )
        throw unsafe();
      for (const asset of assets) {
        await this.storage.readAccepted(asset);
        verified.set(asset.id, asset.sha256);
      }
    }
    return this.transaction(async (tx) => {
      const row = await this.find(tx, id);
      await this.reviewer(tx, actor, row.organizationId, row.submittedById);
      const now = new Date();
      // Owners are told the status changed; the review reason stays in Admin
      // and Studio's own verification view.
      const tell = () =>
        notifyOrganizationOwners(tx, row.organizationId, {
          type: 'BUSINESS_VERIFICATION_UPDATED',
          params: { company: row.organization.publicName },
          destination: `/studio/${row.organizationId}`,
          entity: { type: 'BusinessVerification', id },
          dedupeKey: `verification-decision:${id}:${version}:${decision}`,
        });
      if (decision === 'REVOKED') {
        await tx.businessVerification.update({
          where: { id, version, status: 'APPROVED', revokedAt: null },
          data: {
            revokedAt: now,
            revokedById: actor,
            revocationReason: reason,
          },
        });
        await tell();
        return;
      }
      if (decision === 'APPROVED') {
        if (!eligibleBusiness(row.organization, now)) throw ineligible();
        await lockPublicationCompany(tx, row.organizationId);
        if (
          row.evidence.length !== verified.size ||
          row.evidence.some(
            ({ evidence }) =>
              evidence.scanStatus !== 'ACCEPTED' ||
              verified.get(evidence.id) !== evidence.sha256,
          )
        )
          throw stale();
      }
      await tx.businessVerification.update({
        where: { id, version, status: 'IN_REVIEW' },
        data: {
          status: decision,
          reviewedAt: now,
          reviewerId: actor,
          reason,
          ...(decision === 'APPROVED' && {
            expiresAt: new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000),
          }),
        },
      });
      await tell();
    });
  }
}
