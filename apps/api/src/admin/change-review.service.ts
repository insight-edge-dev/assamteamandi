import { Injectable } from '@nestjs/common';
import { authConfig } from '../auth/auth.config';
import { TokenVault } from '../auth/token-vault';
import { ApiProblem } from '../common/api-problem';
import { contactDestination } from '../contact/destination-policy';
import { DatabaseService } from '../database/database.module';
import { lockPublicationCompany } from '../discovery/publication-lock';
import {
  Prisma,
  type ContactChannelProposal,
  type OrganizationRevision,
} from '../generated/prisma/client';
import { PrivateEvidenceStore } from '../studio/private-evidence.store';
import { ApplicationReviewService } from './application-review.service';
import { ChangeKind, type ChangeDecisionDto } from './change-review.dto';

const pageSize = 20;
const realCompany = { organization: { isDemo: false } } as const;
const reviewStates = [
  'IN_REVIEW',
  'APPROVED',
  'REJECTED',
  'CHANGES_REQUESTED',
  'WITHDRAWN',
] as const;
const links = { evidenceLinks: { include: { evidence: true } } } as const;
const revisionDetails = {
  ...links,
  organization: {
    include: { roles: true, teaTypes: true, processingMethods: true },
  },
} as const;
const missing = () =>
  new ApiProblem('CHANGE_NOT_FOUND', 'Submitted change not found.', 404);
const stale = () =>
  new ApiProblem(
    'CHANGE_CONFLICT',
    'This submission changed. Reload before reviewing.',
    409,
  );
const unsafe = () =>
  new ApiProblem(
    'EVIDENCE_NOT_READY',
    'Required private evidence must be safely reviewed before approval.',
    409,
  );
const invalid = () =>
  new ApiProblem(
    'CHANGE_NOT_APPROVABLE',
    'The submitted values or company are no longer eligible for approval.',
    409,
  );
const eligible = (company: { status: string; publishedAt: Date | null }) =>
  company.status === 'APPROVED' &&
  Boolean(company.publishedAt && company.publishedAt <= new Date());

type Evidence = Prisma.RevisionEvidenceGetPayload<{
  include: { evidence: true };
}>['evidence'];
const submitted = {
  ...realCompany,
  submittedAt: { not: null },
  status: { in: [...reviewStates] },
};
const order = [
  { submittedAt: 'desc' },
  { id: 'desc' },
] satisfies Prisma.OrganizationRevisionOrderByWithRelationInput[];

function history(row: OrganizationRevision | ContactChannelProposal) {
  return {
    id: row.id,
    version:
      'version' in row ? String(row.version) : row.updatedAt.toISOString(),
    status:
      row.status === 'WITHDRAWN' && row.reviewedAt
        ? 'CHANGES_REQUESTED'
        : row.status,
    submittedAt: row.submittedAt?.toISOString() ?? null,
    reviewedAt: row.reviewedAt?.toISOString() ?? null,
    reviewerId: row.reviewedByUserId,
    reason: row.reviewReason,
  };
}

function exactEvidence(assets: Evidence[], ids: string[]) {
  return (
    assets.length === 2 &&
    ids.length === 2 &&
    new Set(assets.map((asset) => asset.kind)).size === 2 &&
    assets.every(
      (asset) => asset.scanStatus === 'ACCEPTED' && ids.includes(asset.id),
    )
  );
}

function destination(
  vault: TokenVault,
  kind: ContactChannelProposal['kind'],
  ciphertext: string,
  context: string,
) {
  const raw = vault.open(ciphertext, context);
  const normalized = contactDestination(kind, raw, '');
  const hint =
    kind === 'WEBSITE'
      ? 'HTTPS website'
      : kind === 'EMAIL'
        ? 'Masked email address'
        : `•••${raw.slice(-2)}`;
  return { raw, normalized, hint };
}

@Injectable()
export class ChangeReviewService {
  constructor(
    private readonly db: DatabaseService,
    private readonly storage: PrivateEvidenceStore,
    private readonly applicationReview: ApplicationReviewService,
  ) {}

  async queue(kind: ChangeKind, page: number) {
    const where = {
      ...realCompany,
      status: 'IN_REVIEW' as const,
      submittedAt: { not: null },
    };
    const options = {
      skip: (page - 1) * pageSize,
      take: pageSize,
      orderBy: order,
      include: { organization: { select: { publicName: true } } },
    };
    const db = this.db.client;
    const [rows, total] =
      kind === ChangeKind.revisions
        ? await db.$transaction([
            db.organizationRevision.findMany({
              ...options,
              where: { ...where, isInitial: false },
            }),
            db.organizationRevision.count({
              where: { ...where, isInitial: false },
            }),
          ])
        : await db.$transaction([
            db.contactChannelProposal.findMany({ ...options, where }),
            db.contactChannelProposal.count({ where }),
          ]);
    return {
      page,
      total,
      items: rows.map((row) => ({
        ...history(row),
        company: row.organization.publicName,
        channel: 'kind' in row ? row.kind : null,
      })),
    };
  }

  private async revision(db: Prisma.TransactionClient, id: string) {
    const row = await db.organizationRevision.findFirst({
      where: { id, ...submitted, isInitial: false },
      include: revisionDetails,
    });
    if (!row) throw missing();
    return row;
  }

  private async proposal(db: Prisma.TransactionClient, id: string) {
    const row = await db.contactChannelProposal.findFirst({
      where: { id, ...submitted },
      include: { organization: true },
    });
    if (!row) throw missing();
    return row;
  }

  private channel(db: Prisma.TransactionClient, row: ContactChannelProposal) {
    return db.contactChannel.findUnique({
      where: {
        organizationId_kind: {
          organizationId: row.organizationId,
          kind: row.kind,
        },
      },
    });
  }

  private async profileEvidence(
    db: Prisma.TransactionClient,
    organizationId: string,
  ) {
    const profile = await db.organizationRevision.findFirst({
      where: {
        organizationId,
        status: 'APPROVED',
        reviewedByUserId: { not: null },
        reviewedAt: { not: null },
      },
      orderBy: { version: 'desc' },
      include: links,
    });
    return {
      assets: profile?.evidenceLinks.map((item) => item.evidence) ?? [],
      ids: profile?.reviewedEvidenceIds ?? [],
    };
  }

  async detail(kind: ChangeKind, id: string) {
    const db = this.db.client;
    const available = await this.storage.reviewAvailable('evidence');
    if (kind === ChangeKind.contacts) {
      const row = await this.proposal(db, id);
      const [live, prior, evidence] = await Promise.all([
        this.channel(db, row),
        db.contactChannelProposal.findMany({
          where: {
            ...submitted,
            organizationId: row.organizationId,
            kind: row.kind,
          },
          orderBy: order,
          take: 50,
        }),
        this.profileEvidence(db, row.organizationId),
      ]);
      let current =
        live?.isActive && live.status === 'APPROVED'
          ? 'Active destination'
          : 'No active destination';
      let proposed = 'Destination unavailable';
      let valid = false;
      try {
        const vault = new TokenVault(authConfig().encryptionKey);
        const target = destination(
          vault,
          row.kind,
          row.encryptedDestination,
          `contact-proposal:${row.id}`,
        );
        const old =
          live?.isActive && live.status === 'APPROVED'
            ? destination(
                vault,
                row.kind,
                live.encryptedDestination,
                `contact:${live.id}`,
              )
            : null;
        if (old) current = old.hint;
        valid = target.normalized !== old?.normalized;
        proposed = `${target.hint} · ${valid ? 'different destination' : 'matches active destination'}`;
      } catch {
        // A malformed or unreadable value is never returned or approvable.
      }
      return {
        ...history(row),
        company: row.organization.publicName,
        channel: row.kind,
        changes: [{ field: row.kind, current, proposed }],
        history: prior.map(history),
        evidence: [],
        approvalAvailable:
          available &&
          eligible(row.organization) &&
          valid &&
          exactEvidence(evidence.assets, evidence.ids),
      };
    }
    const row = await this.revision(db, id);
    const current = row.organization;
    const [prior, regions, roles, teas, methods] = await Promise.all([
      db.organizationRevision.findMany({
        where: {
          ...submitted,
          organizationId: row.organizationId,
          isInitial: false,
        },
        orderBy: { version: 'desc' },
        take: 50,
      }),
      db.region.findMany({
        where: { id: { in: [current.regionId, row.regionId] } },
        select: { id: true, name: true },
      }),
      db.businessRole.findMany({
        where: {
          id: {
            in: [...row.roleIds, ...current.roles.map((item) => item.roleId)],
          },
        },
        select: { id: true, name: true },
      }),
      db.teaType.findMany({
        where: {
          id: {
            in: [
              ...row.teaTypeIds,
              ...current.teaTypes.map((item) => item.teaTypeId),
            ],
          },
        },
        select: { id: true, name: true },
      }),
      db.processingMethod.findMany({
        where: {
          id: {
            in: [
              ...row.processingMethodIds,
              ...current.processingMethods.map(
                (item) => item.processingMethodId,
              ),
            ],
          },
        },
        select: { id: true, name: true },
      }),
    ]);
    const changes: { field: string; current: string; proposed: string }[] = [];
    for (const [field, key] of [
      ['Public name', 'publicName'],
      ['Legal name', 'legalName'],
      ['Description', 'description'],
      ['City', 'city'],
      ['Country', 'countryCode'],
    ] as const) {
      if ((current[key] ?? '') !== row[key])
        changes.push({
          field,
          current: current[key] ?? '',
          proposed: row[key],
        });
    }
    for (const [field, oldIds, newIds, terms] of [
      ['Region', [current.regionId], [row.regionId], regions],
      ['Capabilities', current.capabilities, row.capabilities, []],
      [
        'Business categories',
        current.roles.map((item) => item.roleId),
        row.roleIds,
        roles,
      ],
      [
        'Tea specializations',
        current.teaTypes.map((item) => item.teaTypeId),
        row.teaTypeIds,
        teas,
      ],
      [
        'Processing methods',
        current.processingMethods.map((item) => item.processingMethodId),
        row.processingMethodIds,
        methods,
      ],
    ] as const) {
      if (
        JSON.stringify([...oldIds].sort()) ===
        JSON.stringify([...newIds].sort())
      )
        continue;
      const names = (ids: readonly string[]) =>
        ids
          .map(
            (value) => terms.find((term) => term.id === value)?.name ?? value,
          )
          .join(', ');
      changes.push({ field, current: names(oldIds), proposed: names(newIds) });
    }
    const evidence = row.evidenceLinks.map(
      ({ evidence: { id, kind, scanStatus } }) => ({ id, kind, scanStatus }),
    );
    return {
      ...history(row),
      company: current.publicName,
      channel: null,
      changes,
      history: prior.map(history),
      evidence,
      approvalAvailable:
        available &&
        eligible(current) &&
        exactEvidence(
          row.evidenceLinks.map((item) => item.evidence),
          evidence.map((item) => item.id),
        ),
    };
  }

  async download(id: string, evidenceId: string) {
    const row = await this.revision(this.db.client, id);
    const asset = row.evidenceLinks.find(
      (item) => item.evidenceId === evidenceId,
    )?.evidence;
    if (!asset) throw missing();
    return this.applicationReview.safeBytes(asset);
  }

  private async assertReview(
    db: Prisma.TransactionClient,
    row: OrganizationRevision | ContactChannelProposal,
    actor: string,
    version: string,
  ) {
    if (row.status !== 'IN_REVIEW' || history(row).version !== version)
      throw stale();
    if (
      row.createdByUserId === actor ||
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
        'A business member cannot decide their own change.',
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

  private async approveRevision(
    db: Prisma.TransactionClient,
    row: Awaited<ReturnType<ChangeReviewService['revision']>>,
  ) {
    const [region, roles, teas, methods] = await Promise.all([
      db.region.count({
        where: {
          id: row.regionId,
          countryCode: row.countryCode,
          isActive: true,
        },
      }),
      db.businessRole.count({
        where: { id: { in: row.roleIds }, isActive: true },
      }),
      db.teaType.count({
        where: { id: { in: row.teaTypeIds }, isActive: true },
      }),
      db.processingMethod.count({
        where: { id: { in: row.processingMethodIds }, isActive: true },
      }),
    ]);
    if (
      !eligible(row.organization) ||
      !region ||
      !roles ||
      !teas ||
      roles !== row.roleIds.length ||
      teas !== row.teaTypeIds.length ||
      methods !== row.processingMethodIds.length ||
      [row.publicName, row.legalName, row.city].some(
        (value) => value.trim().length < 2,
      ) ||
      row.description.trim().length < 30
    )
      throw invalid();
    const where = { organizationId: row.organizationId };
    const result = await db.organization.updateMany({
      where: {
        id: row.organizationId,
        isDemo: false,
        status: 'APPROVED',
        publishedAt: { lte: new Date() },
      },
      data: {
        publicName: row.publicName,
        legalName: row.legalName,
        description: row.description,
        capabilities: row.capabilities,
        city: row.city,
        regionId: row.regionId,
        countryCode: row.countryCode,
      },
    });
    if (!result.count) throw invalid();
    await db.organizationRole.deleteMany({ where });
    await db.organizationTeaType.deleteMany({ where });
    await db.organizationProcessingMethod.deleteMany({ where });
    await db.organizationRole.createMany({
      data: row.roleIds.map((roleId) => ({ ...where, roleId })),
    });
    await db.organizationTeaType.createMany({
      data: row.teaTypeIds.map((teaTypeId) => ({ ...where, teaTypeId })),
    });
    await db.organizationProcessingMethod.createMany({
      data: row.processingMethodIds.map((processingMethodId) => ({
        ...where,
        processingMethodId,
      })),
    });
  }

  private async approveContact(
    db: Prisma.TransactionClient,
    row: Awaited<ReturnType<ChangeReviewService['proposal']>>,
  ) {
    if (
      !eligible(row.organization) ||
      !(await db.organizationMembership.findFirst({
        where: {
          organizationId: row.organizationId,
          userId: row.createdByUserId,
          role: 'OWNER',
          user: { status: 'ACTIVE' },
        },
        select: { userId: true },
      }))
    )
      throw invalid();
    const live = await this.channel(db, row);
    if (live && ['SUSPENDED', 'ARCHIVED'].includes(live.status))
      throw invalid();
    const id = live?.id ?? row.id;
    let encryptedDestination: string;
    try {
      const vault = new TokenVault(authConfig().encryptionKey);
      const target = destination(
        vault,
        row.kind,
        row.encryptedDestination,
        `contact-proposal:${row.id}`,
      );
      if (
        live?.isActive &&
        live.status === 'APPROVED' &&
        target.normalized ===
          destination(
            vault,
            row.kind,
            live.encryptedDestination,
            `contact:${live.id}`,
          ).normalized
      )
        throw invalid();
      encryptedDestination = vault.seal(target.raw, `contact:${id}`);
    } catch {
      throw invalid();
    }
    const key = { organizationId: row.organizationId, kind: row.kind };
    const update = {
      encryptedDestination,
      status: 'APPROVED' as const,
      // An approved channel the owner switched off stays off; a new or
      // previously unapproved channel starts on (S82 checkpoint 1, finding 9).
      isActive: live?.status === 'APPROVED' ? live.isActive : true,
      updatedAt: new Date(
        Math.max(Date.now(), (live?.updatedAt.getTime() ?? 0) + 1),
      ),
    };
    await db.contactChannel.upsert({
      where: { organizationId_kind: key },
      create: { id, ...key, ...update },
      update,
    });
  }

  async decide(
    kind: ChangeKind,
    id: string,
    actor: string,
    body: ChangeDecisionDto,
  ) {
    const { decision, version } = body;
    const approving = decision === 'APPROVED';
    const reason = body.reason?.trim() || null;
    if (!approving && !reason)
      throw new ApiProblem(
        'REVIEW_REASON_REQUIRED',
        'Enter a reason for this decision.',
        422,
      );
    const db = this.db.client;
    const evidenceFor = async (tx: Prisma.TransactionClient) => {
      if (kind === ChangeKind.contacts)
        return this.profileEvidence(
          tx,
          (await this.proposal(tx, id)).organizationId,
        );
      const row = await this.revision(tx, id);
      return {
        assets: row.evidenceLinks.map((item) => item.evidence),
        ids: body.reviewedEvidenceIds ?? [],
      };
    };
    const checked = new Map<string, string>();
    if (approving) {
      const row =
        kind === ChangeKind.revisions
          ? await this.revision(db, id)
          : await this.proposal(db, id);
      await this.assertReview(db, row, actor, version);
      if (!eligible(row.organization)) throw invalid();
      const { assets, ids } = await evidenceFor(db);
      if (!exactEvidence(assets, ids)) throw unsafe();
      await Promise.all(
        assets.map((asset) => this.applicationReview.safeBytes(asset)),
      );
      for (const asset of assets) checked.set(asset.id, asset.sha256);
    }
    const audit = {
      status: decision,
      reviewReason: reason,
      reviewedAt: new Date(),
      reviewedByUserId: actor,
    };
    try {
      await db.$transaction(
        async (tx) => {
          if (approving) {
            const { assets, ids } = await evidenceFor(tx);
            if (
              !exactEvidence(assets, ids) ||
              assets.some((asset) => checked.get(asset.id) !== asset.sha256)
            )
              throw unsafe();
          }
          if (kind === ChangeKind.revisions) {
            const row = await this.revision(tx, id);
            await this.assertReview(tx, row, actor, version);
            if (approving) await this.approveRevision(tx, row);
            await tx.organizationRevision.update({
              where: { id, version: row.version, status: 'IN_REVIEW' },
              data: { ...audit, reviewedEvidenceIds: [...checked.keys()] },
            });
          } else {
            const row = await this.proposal(tx, id);
            await this.assertReview(tx, row, actor, version);
            if (approving) {
              await lockPublicationCompany(tx, row.organizationId);
              await this.approveContact(tx, row);
            }
            await tx.contactChannelProposal.update({
              where: { id, updatedAt: row.updatedAt, status: 'IN_REVIEW' },
              data: audit,
            });
          }
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        ['P2002', 'P2034', 'P2025'].includes(error.code)
      )
        throw stale();
      throw error;
    }
  }
}
