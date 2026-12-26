import { Injectable } from '@nestjs/common';
import { notify } from '../account/notifications';
import { MarketplaceAuth } from '../auth/self-hosted/marketplace-auth';
import type { SecurityNotice } from '../auth/self-hosted/delivery';
import { ApiProblem } from '../common/api-problem';
import { DatabaseService } from '../database/database.module';
import type { Prisma } from '../generated/prisma/client';
import type {
  AccountDeletionDecisionDto,
  AccountDeletionQueryDto,
  DeletionStatus,
} from './account-deletion.dto';

type Tx = Prisma.TransactionClient;
type Decision = AccountDeletionDecisionDto['decision'];

const openStatuses: DeletionStatus[] = [
  'REQUESTED',
  'UNDER_REVIEW',
  'APPROVED_PENDING_PROCESSING',
];
/** Where each decision may start, and where it leads. */
const transitions: Record<
  Decision,
  { from: DeletionStatus[]; to: DeletionStatus; notice: SecurityNotice }
> = {
  approve: {
    from: ['UNDER_REVIEW'],
    to: 'APPROVED_PENDING_PROCESSING',
    notice: 'account-deletion-approved',
  },
  reject: {
    from: ['UNDER_REVIEW'],
    to: 'REJECTED',
    notice: 'account-deletion-rejected',
  },
  cancel: {
    from: ['UNDER_REVIEW', 'APPROVED_PENDING_PROCESSING'],
    to: 'CANCELLED',
    notice: 'account-deletion-cancelled',
  },
};
const actions = {
  approve: 'APPROVED',
  reject: 'REJECTED',
  cancel: 'CANCELLED',
} as const;

const outcomes = {
  approve: 'approved',
  reject: 'rejected',
  cancel: 'cancelled',
} as const;

const missing = () =>
  new ApiProblem(
    'ACCOUNT_DELETION_NOT_FOUND',
    'The deletion request is unavailable.',
    404,
  );
const conflict = () =>
  new ApiProblem(
    'ACCOUNT_DELETION_CONFLICT',
    'The deletion request changed. Reload and review it before acting.',
    409,
  );
const denied = () =>
  new ApiProblem(
    'ADMIN_ACCESS_DENIED',
    'Administrator access is required.',
    403,
  );

/**
 * S82 minimal administrator review of account deletion requests. Review
 * only: approval records the decision and keeps the account closed; it does
 * not erase anything. Final processing (status COMPLETED) needs the owner's
 * retention policy (docs/97) and has no endpoint, so no response can claim
 * data was deleted. Every step is an append-only history row with a reason.
 */
@Injectable()
export class AccountDeletionService {
  constructor(
    private readonly database: DatabaseService,
    private readonly marketplace: MarketplaceAuth,
  ) {}

  private get db() {
    return this.database.client;
  }

  async list({ page, status }: AccountDeletionQueryDto) {
    const where: Prisma.AccountDeletionRequestWhereInput = {
      status: status === 'open' ? { in: openStatuses } : status,
    };
    const [rows, total] = await this.db.$transaction(
      [
        this.db.accountDeletionRequest.findMany({
          where,
          orderBy: [{ requestedAt: 'asc' }, { id: 'asc' }],
          skip: (page - 1) * 20,
          take: 20,
          select: {
            id: true,
            status: true,
            requestedAt: true,
            assignedAdminId: true,
            assignedAdmin: { select: { fullName: true } },
            user: { select: { fullName: true, emailNormalized: true } },
          },
        }),
        this.db.accountDeletionRequest.count({ where }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    return {
      items: rows.map((row) => ({
        id: row.id,
        status: row.status,
        requestedAt: row.requestedAt.toISOString(),
        accountName: row.user.fullName,
        accountEmail: row.user.emailNormalized,
        assignedAdminId: row.assignedAdminId,
        assignedAdminName: row.assignedAdmin?.fullName ?? null,
      })),
      total,
      page,
    };
  }

  /** Everything tied to the account, and how final processing must treat it. */
  private async impact(userId: string, providerSubject: string) {
    const counts = await this.db.appUser.findUniqueOrThrow({
      where: { id: userId },
      select: {
        professionalProfile: { select: { userId: true } },
        notificationPreference: { select: { userId: true } },
        adminAccess: { select: { revokedAt: true } },
        _count: {
          select: {
            memberships: true,
            adminGrantEvents: true,
            securityEvents: true,
            deletionReviewEvents: true,
            notifications: true,
            savedSuppliers: true,
            savedTeaProducts: true,
            contactEvents: true,
            contactChannelEvents: true,
            emailChangeRequests: true,
            createdRevisions: true,
            reviewedRevisions: true,
            uploadedEvidence: true,
            submittedVerifications: true,
            reviewedVerifications: true,
            revokedVerifications: true,
            uploadedMedia: true,
            reviewedMedia: true,
            submittedProductReviews: true,
            reviewedProducts: true,
            submittedRateReviews: true,
            reviewedRates: true,
            rateTakedowns: true,
            authoredKnowledge: true,
            submittedKnowledge: true,
            reviewedKnowledge: true,
            archivedKnowledge: true,
            companyLifecycleEvents: true,
            contactProposals: true,
            reviewedContactProposals: true,
            createdReferenceRates: true,
            updatedReferenceRates: true,
            referenceRateEvents: true,
            referenceRateImports: true,
          },
        },
      },
    });
    const c = counts._count;
    const contactSelections = await this.db.contactIntent.count({
      where: { ownerSubject: providerSubject },
    });
    const activeAdmin = counts.adminAccess && !counts.adminAccess.revokedAt;
    const lines = [
      {
        key: 'memberships',
        label: 'Business memberships (Manufacturer Studio)',
        count: c.memberships,
        handling: 'blocks' as const,
      },
      {
        key: 'adminAccess',
        label: 'Active administrator access',
        count: activeAdmin ? 1 : 0,
        handling: 'blocks' as const,
      },
      {
        key: 'businessRecords',
        label:
          'Business, verification and moderation records this account created or reviewed',
        count:
          c.createdRevisions +
          c.reviewedRevisions +
          c.uploadedEvidence +
          c.submittedVerifications +
          c.reviewedVerifications +
          c.revokedVerifications +
          c.uploadedMedia +
          c.reviewedMedia +
          c.submittedProductReviews +
          c.reviewedProducts +
          c.submittedRateReviews +
          c.reviewedRates +
          c.rateTakedowns +
          c.authoredKnowledge +
          c.submittedKnowledge +
          c.reviewedKnowledge +
          c.archivedKnowledge +
          c.companyLifecycleEvents +
          c.contactProposals +
          c.reviewedContactProposals +
          c.createdReferenceRates +
          c.updatedReferenceRates +
          c.referenceRateEvents +
          c.referenceRateImports +
          c.contactChannelEvents,
        handling: 'retain' as const,
      },
      {
        key: 'auditTrail',
        label: 'Security, access-grant and deletion-review history',
        count: c.securityEvents + c.adminGrantEvents + c.deletionReviewEvents,
        handling: 'retain' as const,
      },
      {
        key: 'contactActivity',
        label: 'Supplier contact clicks and selections',
        count: c.contactEvents + contactSelections,
        handling: 'erase-later' as const,
      },
      {
        key: 'savedItems',
        label: 'Saved suppliers and teas',
        count: c.savedSuppliers + c.savedTeaProducts,
        handling: 'erase-later' as const,
      },
      {
        key: 'notifications',
        label: 'In-app notifications',
        count: c.notifications,
        handling: 'erase-later' as const,
      },
      {
        key: 'profile',
        label: 'Professional profile and notification preferences',
        count:
          (counts.professionalProfile ? 1 : 0) +
          (counts.notificationPreference ? 1 : 0),
        handling: 'erase-later' as const,
      },
      {
        key: 'emailChanges',
        label: 'Email change requests',
        count: c.emailChangeRequests,
        handling: 'erase-later' as const,
      },
    ];
    const blockers = lines
      .filter((line) => line.handling === 'blocks' && line.count > 0)
      .map((line) =>
        line.key === 'memberships' ? 'ORGANIZATION_MEMBERSHIP' : 'ADMIN_ACCESS',
      );
    return { lines, blockers };
  }

  async detail(id: string, actorId: string) {
    const request = await this.db.accountDeletionRequest.findUnique({
      where: { id },
      include: {
        assignedAdmin: { select: { fullName: true } },
        user: {
          select: {
            id: true,
            fullName: true,
            emailNormalized: true,
            status: true,
            createdAt: true,
            providerSubject: true,
          },
        },
        events: {
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          include: { actor: { select: { fullName: true } } },
        },
      },
    });
    if (!request) throw missing();
    const { lines, blockers } = await this.impact(
      request.userId,
      request.user.providerSubject,
    );
    const own = request.userId === actorId;
    const assignedToActor = request.assignedAdminId === actorId;
    const allowedDecisions = own
      ? []
      : (Object.keys(transitions) as Decision[]).filter(
          (decision) =>
            transitions[decision].from.includes(request.status) &&
            assignedToActor &&
            !(decision === 'approve' && blockers.length),
        );
    return {
      id: request.id,
      status: request.status,
      requestedAt: request.requestedAt.toISOString(),
      accountName: request.user.fullName,
      accountEmail: request.user.emailNormalized,
      assignedAdminId: request.assignedAdminId,
      assignedAdminName: request.assignedAdmin?.fullName ?? null,
      version: request.updatedAt.toISOString(),
      accountStatus: request.user.status,
      accountCreatedAt: request.user.createdAt.toISOString(),
      impact: lines,
      blockers,
      allowedDecisions,
      canAssign:
        !own &&
        ['REQUESTED', 'UNDER_REVIEW'].includes(request.status) &&
        !assignedToActor,
      processingAvailable: false,
      history: request.events.map((event) => ({
        id: event.id,
        action: event.action,
        previousStatus: event.previousStatus,
        resultingStatus: event.resultingStatus,
        actorId: event.actorId,
        actorName: event.actor.fullName,
        byAccountHolder: event.actorId === request.userId,
        reason: event.reason,
        createdAt: event.createdAt.toISOString(),
      })),
    };
  }

  /** Locks the actor's live grant and the request; checks the version. */
  private async lockForAction(
    tx: Tx,
    id: string,
    actorId: string,
    version: string,
  ) {
    const grant = await tx.$queryRaw<{ userId: string }[]>`
      SELECT a."userId" FROM "AdminAccess" a JOIN "AppUser" u ON u.id = a."userId"
      WHERE a."userId" = ${actorId}::uuid AND a."revokedAt" IS NULL AND u.status = 'ACTIVE'
      FOR SHARE OF a, u
    `;
    if (!grant.length) throw denied();
    const [row] = await tx.$queryRaw<
      {
        userId: string;
        status: DeletionStatus;
        assignedAdminId: string | null;
        updatedAt: Date;
      }[]
    >`
      SELECT "userId", status, "assignedAdminId", "updatedAt"
      FROM "AccountDeletionRequest" WHERE id = ${id}::uuid FOR UPDATE
    `;
    if (!row) throw missing();
    // Nobody reviews their own request.
    if (row.userId === actorId) throw denied();
    if (row.updatedAt.toISOString() !== version) throw conflict();
    return row;
  }

  async assign(id: string, actorId: string, version: string) {
    await this.db.$transaction(async (tx) => {
      const row = await this.lockForAction(tx, id, actorId, version);
      if (
        !['REQUESTED', 'UNDER_REVIEW'].includes(row.status) ||
        row.assignedAdminId === actorId
      )
        throw conflict();
      const now = new Date();
      await tx.accountDeletionRequest.update({
        where: { id },
        data: {
          status: 'UNDER_REVIEW',
          assignedAdminId: actorId,
          updatedAt: now,
        },
      });
      await tx.accountDeletionReviewEvent.create({
        data: {
          requestId: id,
          actorId,
          action: 'ASSIGNED',
          previousStatus: row.status,
          resultingStatus: 'UNDER_REVIEW',
          createdAt: now,
        },
      });
    });
  }

  async decide(id: string, actorId: string, input: AccountDeletionDecisionDto) {
    if (input.reason.includes('\0'))
      throw new ApiProblem(
        'ACCOUNT_DELETION_REASON',
        'Enter a valid reason.',
        422,
      );
    const rule = transitions[input.decision];
    const recipient = await this.db.$transaction(async (tx) => {
      const row = await this.lockForAction(tx, id, actorId, input.version);
      if (!rule.from.includes(row.status) || row.assignedAdminId !== actorId)
        throw conflict();
      await tx.$queryRaw`SELECT id FROM "AppUser" WHERE id = ${row.userId}::uuid FOR UPDATE`;
      if (input.decision === 'approve') {
        // Re-checked under the lock: a business or admin role leaves no
        // organization orphaned and no audit trail without its actor.
        const [memberships, admin] = await Promise.all([
          tx.organizationMembership.count({ where: { userId: row.userId } }),
          tx.adminAccess.count({
            where: { userId: row.userId, revokedAt: null },
          }),
        ]);
        if (memberships || admin)
          throw new ApiProblem(
            'ACCOUNT_DELETION_BLOCKED',
            'Resolve the business membership or administrator access first.',
            409,
          );
      }
      const now = new Date();
      await tx.accountDeletionRequest.update({
        where: { id },
        data: { status: rule.to, updatedAt: now },
      });
      await tx.accountDeletionReviewEvent.create({
        data: {
          requestId: id,
          actorId,
          action: actions[input.decision],
          previousStatus: row.status,
          resultingStatus: rule.to,
          reason: input.reason,
          createdAt: now,
        },
      });
      // A closed request reopens the account; an approved one stays closed.
      if (input.decision !== 'approve')
        await tx.appUser.updateMany({
          where: { id: row.userId, status: 'DELETION_PENDING' },
          data: { status: 'ACTIVE' },
        });
      // The internal reason stays with Admin; the account holder sees the outcome.
      await notify(tx, {
        recipientId: row.userId,
        type: 'ACCOUNT_DELETION_UPDATED',
        params: { outcome: outcomes[input.decision] },
        destination: '/account/privacy',
        dedupeKey: `account-deletion:${id}:${now.toISOString()}`,
      });
      const identity = await tx.selfHostedUser.findUnique({
        where: { appUserId: row.userId },
        select: { email: true },
      });
      return identity?.email ?? null;
    });
    if (recipient) this.marketplace.sendSecurityNotice(recipient, rule.notice);
  }
}
