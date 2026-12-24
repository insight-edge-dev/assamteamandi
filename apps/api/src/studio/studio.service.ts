import { Injectable } from '@nestjs/common';
import { randomBytes, randomUUID } from 'node:crypto';
import { DatabaseService } from '../database/database.module';
import { ApiProblem } from '../common/api-problem';
import { requireVerifiedIdentity } from '../auth/identity-policy';
import { authConfig, authUnavailable } from '../auth/auth.config';
import { TokenVault } from '../auth/token-vault';
import { contactDestination } from '../contact/destination-policy';
import type { ContactKind } from '../generated/prisma/enums';
import { Prisma } from '../generated/prisma/client';
import type { Principal } from '../auth/auth.guards';
const initialReview = {
  where: { isInitial: true },
  orderBy: { version: 'desc' },
  take: 1,
  select: { status: true, initialDecision: true, reviewReason: true },
} as const;
import type {
  CreateOrganizationDraftDto,
  StudioContactInputDto,
  StudioClassificationsDto,
  SaveOrganizationRevisionDto,
  UpdateOrganizationDraftDto,
} from './studio.dto';

@Injectable()
export class StudioService {
  constructor(private readonly db: DatabaseService) {}
  async list(principal: Principal) {
    requireVerifiedIdentity(principal.user);
    if (!principal.account) return [];
    const rows = await this.db.client.organizationMembership.findMany({
      where: { userId: principal.account.id },
      include: { organization: { include: { revisions: initialReview } } },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((row) => this.summary(row.organization, row.role));
  }
  private summary(
    org: {
      id: string;
      publicName: string;
      legalName: string | null;
      slug: string;
      city: string;
      description: string;
      capabilities: string[];
      regionId: string;
      countryCode: string;
      status: string;
      revisions?: {
        status: string;
        initialDecision: string | null;
        reviewReason: string | null;
      }[];
    },
    role: string,
  ) {
    return {
      id: org.id,
      publicName: org.publicName,
      legalName: org.legalName ?? '',
      slug: org.slug,
      city: org.city,
      description: org.description,
      capabilities: org.capabilities,
      regionId: org.regionId,
      countryCode: org.countryCode,
      status: org.status,
      role,
      ...(org.revisions?.[0] && {
        initialReview: {
          status: org.revisions[0].initialDecision ?? org.revisions[0].status,
          reason: org.revisions[0].reviewReason,
        },
      }),
    };
  }
  async create(principal: Principal, body: CreateOrganizationDraftDto) {
    requireVerifiedIdentity(principal.user);
    const actor = principal.account;
    if (!actor || actor.status !== 'ACTIVE')
      throw new ApiProblem(
        'ACCOUNT_INCOMPLETE',
        'Complete your account before registering a business.',
        403,
      );
    const region = await this.db.client.region.findUnique({
      where: { id: body.regionId },
    });
    if (!region?.isActive || region.countryCode !== body.countryCode)
      throw new ApiProblem(
        'INVALID_REGION',
        'Choose an available region for this country.',
        422,
      );
    const publicName = body.publicName.trim();
    const legalName = body.legalName.trim();
    const city = body.city.trim();
    if ([publicName, legalName, city].some((value) => value.length < 2))
      throw new ApiProblem(
        'INVALID_BUSINESS_DETAILS',
        'Enter complete business details.',
        422,
      );
    const slugBase =
      publicName
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 70)
        .replace(/-$/, '') || 'tea-business';
    const slug = `${slugBase}-${randomBytes(5).toString('hex')}`;
    // Shares the account row lock taken by a deletion request, so a business
    // can never gain an owner whose deletion committed meanwhile (S82
    // checkpoint 1, finding 6).
    const organization = await this.db.client.$transaction(async (tx) => {
      const [current] = await tx.$queryRaw<{ status: string }[]>`
        SELECT status FROM "AppUser" WHERE id = ${actor.id}::uuid FOR SHARE
      `;
      if (current?.status !== 'ACTIVE')
        throw new ApiProblem(
          'ACCOUNT_INCOMPLETE',
          'Complete your account before registering a business.',
          403,
        );
      return tx.organization.create({
        data: {
          slug,
          publicName,
          legalName,
          description: '',
          city,
          regionId: region.id,
          countryCode: body.countryCode,
          status: 'DRAFT',
          verificationStatus: 'UNVERIFIED',
          isDemo: false,
          memberships: { create: { userId: actor.id, role: 'OWNER' } },
        },
      });
    });
    return this.summary(organization, 'OWNER');
  }
  async detail(principal: Principal, id: string) {
    requireVerifiedIdentity(principal.user);
    if (!principal.account)
      throw new ApiProblem('NOT_FOUND', 'Business not found.', 404);
    const membership = await this.db.client.organizationMembership.findUnique({
      where: {
        organizationId_userId: {
          organizationId: id,
          userId: principal.account.id,
        },
      },
      include: { organization: { include: { revisions: initialReview } } },
    });
    if (!membership)
      throw new ApiProblem('NOT_FOUND', 'Business not found.', 404);
    return this.summary(membership.organization, membership.role);
  }
  async update(
    principal: Principal,
    id: string,
    body: UpdateOrganizationDraftDto,
  ) {
    const current = await this.detail(principal, id);
    if (!['DRAFT', 'REJECTED'].includes(current.status))
      throw new ApiProblem(
        'PUBLICATION_LOCKED',
        'This profile cannot be edited in its current publication state.',
        409,
      );
    const publicName = body.publicName.trim();
    const legalName = body.legalName.trim();
    const city = body.city.trim();
    const description = body.description.trim();
    const capabilities = [
      ...new Set(body.capabilities.map((item) => item.trim())),
    ];
    if (
      [publicName, legalName, city].some((item) => item.length < 2) ||
      capabilities.some((item) => item.length < 2)
    )
      throw new ApiProblem(
        'INVALID_BUSINESS_DETAILS',
        'Enter complete business details.',
        422,
      );
    const result = await this.db.client.organization.updateMany({
      where: {
        id,
        status: { in: ['DRAFT', 'REJECTED'] },
        memberships: { some: { userId: principal.account!.id } },
      },
      data: {
        publicName,
        legalName,
        city,
        description,
        capabilities,
        status: 'DRAFT',
      },
    });
    if (!result.count)
      throw new ApiProblem(
        'PUBLICATION_LOCKED',
        'This profile cannot be edited in its current publication state.',
        409,
      );
    return this.detail(principal, id);
  }
  private contactSummary(
    channel: {
      id: string;
      kind: string;
      isActive: boolean;
      status: string;
    },
    proposal?: { status: string; reviewReason: string | null },
  ) {
    return {
      id: channel.id,
      kind: channel.kind,
      isActive: channel.isActive,
      status: channel.status,
      configured: true,
      pendingStatus:
        proposal &&
        ['DRAFT', 'IN_REVIEW', 'CHANGES_REQUESTED'].includes(proposal.status)
          ? proposal.status
          : null,
      ...(proposal &&
        ['APPROVED', 'REJECTED', 'CHANGES_REQUESTED'].includes(
          proposal.status,
        ) && {
          reviewStatus: proposal.status,
          reviewReason: proposal.reviewReason,
        }),
    };
  }
  async listContacts(principal: Principal, organizationId: string) {
    await this.detail(principal, organizationId);
    const [channels, proposals] = await Promise.all([
      this.db.client.contactChannel.findMany({
        where: { organizationId },
        select: { id: true, kind: true, isActive: true, status: true },
      }),
      this.db.client.contactChannelProposal.findMany({
        where: {
          organizationId,
          status: { not: 'WITHDRAWN' },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        distinct: ['kind'],
        select: { id: true, kind: true, status: true, reviewReason: true },
      }),
    ]);
    return [
      ...new Set([
        ...channels.map((item) => item.kind),
        ...proposals.map((item) => item.kind),
      ]),
    ]
      .sort()
      .map((kind) => {
        const channel = channels.find((item) => item.kind === kind);
        const pending = proposals.find((item) => item.kind === kind);
        return this.contactSummary(
          channel ?? {
            id: pending!.id,
            kind,
            isActive: false,
            status: 'DRAFT',
          },
          pending,
        );
      });
  }
  async saveContact(
    principal: Principal,
    organizationId: string,
    kindInput: string,
    body: StudioContactInputDto,
  ) {
    const org = await this.detail(principal, organizationId);
    if (org.role !== 'OWNER')
      throw new ApiProblem(
        'FORBIDDEN',
        'Only the organization owner can change contact settings.',
        403,
      );
    if (!['DRAFT', 'REJECTED', 'APPROVED'].includes(org.status))
      throw new ApiProblem(
        'PUBLICATION_LOCKED',
        'Contact settings cannot change in this state.',
        409,
      );
    if (!['WHATSAPP', 'PHONE', 'EMAIL', 'WEBSITE'].includes(kindInput))
      throw new ApiProblem(
        'INVALID_CONTACT_KIND',
        'Choose a supported contact channel.',
        422,
      );
    const kind = kindInput as ContactKind;
    try {
      contactDestination(kind, body.destination, 'Tea inquiry');
    } catch {
      throw new ApiProblem(
        'INVALID_CONTACT_DESTINATION',
        'Enter a valid destination for this channel.',
        422,
      );
    }
    const key = authConfig().encryptionKey;
    if (key.length !== 32) authUnavailable();
    const vault = new TokenVault(key);
    if (org.status === 'APPROVED') {
      try {
        const result = await this.db.client.$transaction(
          async (tx) => {
            const currentOrg = await tx.organization.findFirst({
              where: {
                id: organizationId,
                status: 'APPROVED',
                memberships: {
                  some: { userId: principal.account!.id, role: 'OWNER' },
                },
              },
              select: { id: true },
            });
            if (!currentOrg)
              throw new ApiProblem(
                'PUBLICATION_LOCKED',
                'The company changed. Reload and try again.',
                409,
              );
            const pending = await tx.contactChannelProposal.findFirst({
              where: {
                organizationId,
                kind,
                status: { in: ['DRAFT', 'IN_REVIEW', 'CHANGES_REQUESTED'] },
              },
            });
            if (pending?.status === 'IN_REVIEW')
              throw new ApiProblem(
                'PUBLICATION_LOCKED',
                'This contact change is under review.',
                409,
              );
            if (pending?.status === 'CHANGES_REQUESTED')
              await tx.contactChannelProposal.update({
                where: { id: pending.id },
                data: { status: 'WITHDRAWN' },
              });
            const draft = pending?.status === 'DRAFT' ? pending : null;
            const proposalId = draft?.id ?? randomUUID();
            const encryptedDestination = vault.seal(
              body.destination,
              `contact-proposal:${proposalId}`,
            );
            const proposal = draft
              ? await tx.contactChannelProposal.update({
                  where: { id: proposalId },
                  data: {
                    encryptedDestination,
                    status: 'DRAFT',
                    submittedAt: null,
                    reviewReason: null,
                  },
                })
              : await tx.contactChannelProposal.create({
                  data: {
                    id: proposalId,
                    organizationId,
                    kind,
                    encryptedDestination,
                    createdByUserId: principal.account!.id,
                  },
                });
            const live = await tx.contactChannel.findUnique({
              where: { organizationId_kind: { organizationId, kind } },
              select: { id: true, kind: true, isActive: true, status: true },
            });
            return this.contactSummary(
              live ?? {
                id: proposal.id,
                kind,
                isActive: false,
                status: 'DRAFT',
              },
              proposal,
            );
          },
          { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
        );
        return result;
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          ['P2002', 'P2034'].includes(error.code)
        )
          throw new ApiProblem(
            'CONTACT_CONFLICT',
            'The contact setting changed. Reload and try again.',
            409,
          );
        throw error;
      }
    }
    const channel = await this.db.client.$transaction(async (tx) => {
      const existing = await tx.contactChannel.findUnique({
        where: { organizationId_kind: { organizationId, kind } },
      });
      const id = existing?.id ?? randomUUID();
      const encryptedDestination = vault.seal(
        body.destination,
        `contact:${id}`,
      );
      return existing
        ? tx.contactChannel.update({
            where: { id },
            data: { encryptedDestination, isActive: false, status: 'DRAFT' },
          })
        : tx.contactChannel.create({
            data: {
              id,
              organizationId,
              kind,
              encryptedDestination,
              isActive: false,
              status: 'DRAFT',
            },
          });
    });
    return this.contactSummary(channel);
  }
  /**
   * Owner switch for one approved channel (S82, P1-MOD-01). Disabling hides the
   * channel from the Marketplace and, because it bumps updatedAt, invalidates
   * open contact intents; recorded CTA events are untouched. Every change
   * writes a ContactChannelEvent with the acting owner.
   */
  async setContactAvailability(
    principal: Principal,
    organizationId: string,
    kindInput: string,
    enabled: boolean,
  ) {
    const org = await this.detail(principal, organizationId);
    if (org.role !== 'OWNER')
      throw new ApiProblem(
        'FORBIDDEN',
        'Only the organization owner can change contact settings.',
        403,
      );
    if (!['WHATSAPP', 'PHONE', 'EMAIL', 'WEBSITE'].includes(kindInput))
      throw new ApiProblem(
        'INVALID_CONTACT_KIND',
        'Choose a supported contact channel.',
        422,
      );
    const kind = kindInput as ContactKind;
    const actorId = principal.account!.id;
    try {
      return await this.db.client.$transaction(
        async (tx) => {
          const owner = await tx.organizationMembership.findFirst({
            where: {
              organizationId,
              userId: actorId,
              role: 'OWNER',
              user: { status: 'ACTIVE' },
            },
            select: { userId: true },
          });
          if (!owner)
            throw new ApiProblem(
              'FORBIDDEN',
              'Only the organization owner can change contact settings.',
              403,
            );
          const [locked] = await tx.$queryRaw<{ id: string }[]>`
            SELECT id FROM "ContactChannel"
            WHERE "organizationId" = ${organizationId}::uuid AND kind = ${kind}::"ContactKind"
            FOR UPDATE
          `;
          const channel = locked
            ? await tx.contactChannel.findUnique({
                where: { id: locked.id },
                select: {
                  id: true,
                  kind: true,
                  isActive: true,
                  status: true,
                  updatedAt: true,
                },
              })
            : null;
          if (!channel || channel.status !== 'APPROVED')
            throw new ApiProblem(
              'CONTACT_CHANNEL_NOT_APPROVED',
              'Only an approved contact channel can be switched on or off.',
              409,
            );
          const proposal = await tx.contactChannelProposal.findFirst({
            where: { organizationId, kind, status: { not: 'WITHDRAWN' } },
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            select: { status: true, reviewReason: true },
          });
          if (channel.isActive === enabled)
            return this.contactSummary(channel, proposal ?? undefined);
          const updated = await tx.contactChannel.update({
            where: { id: channel.id },
            data: {
              isActive: enabled,
              updatedAt: new Date(
                Math.max(Date.now(), channel.updatedAt.getTime() + 1),
              ),
            },
            select: { id: true, kind: true, isActive: true, status: true },
          });
          await tx.contactChannelEvent.create({
            data: {
              channelId: channel.id,
              organizationId,
              actorId,
              action: enabled ? 'ENABLED' : 'DISABLED',
            },
          });
          return this.contactSummary(updated, proposal ?? undefined);
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2034'
      )
        throw new ApiProblem(
          'CONTACT_CONFLICT',
          'The contact setting changed. Reload and try again.',
          409,
        );
      throw error;
    }
  }
  async classifications(principal: Principal, organizationId: string) {
    await this.detail(principal, organizationId);
    const [roles, teaTypes, methods] = await Promise.all([
      this.db.client.organizationRole.findMany({
        where: { organizationId },
        select: { roleId: true },
      }),
      this.db.client.organizationTeaType.findMany({
        where: { organizationId },
        select: { teaTypeId: true },
      }),
      this.db.client.organizationProcessingMethod.findMany({
        where: { organizationId },
        select: { processingMethodId: true },
      }),
    ]);
    return {
      roleIds: roles.map((item) => item.roleId),
      teaTypeIds: teaTypes.map((item) => item.teaTypeId),
      processingMethodIds: methods.map((item) => item.processingMethodId),
    };
  }
  async saveClassifications(
    principal: Principal,
    organizationId: string,
    body: StudioClassificationsDto,
  ) {
    await this.detail(principal, organizationId);
    const roleIds = [...new Set(body.roleIds)];
    const teaTypeIds = [...new Set(body.teaTypeIds)];
    const processingMethodIds = [...new Set(body.processingMethodIds)];
    const [roles, teaTypes, methods] = await Promise.all([
      this.db.client.businessRole.findMany({
        where: { id: { in: roleIds }, isActive: true },
        select: { id: true },
      }),
      this.db.client.teaType.findMany({
        where: { id: { in: teaTypeIds }, isActive: true },
        select: { id: true },
      }),
      this.db.client.processingMethod.findMany({
        where: { id: { in: processingMethodIds }, isActive: true },
        select: { id: true },
      }),
    ]);
    if (
      roles.length !== roleIds.length ||
      teaTypes.length !== teaTypeIds.length ||
      methods.length !== processingMethodIds.length
    )
      throw new ApiProblem(
        'INVALID_CLASSIFICATION',
        'Choose active business and tea classifications.',
        422,
      );
    await this.db.client.$transaction(async (tx) => {
      // Lock the company row before checking its state: a submission that
      // commits first is then seen (status re-read after the lock wait), and
      // one that starts later waits for this save (S81, Codex P1-STU-06).
      const owned = await tx.$queryRaw<{ id: string }[]>`
        SELECT o.id FROM "Organization" o
        WHERE o.id = ${organizationId}::uuid
          AND o.status IN ('DRAFT', 'REJECTED')
          AND EXISTS (
            SELECT 1 FROM "OrganizationMembership" m
            WHERE m."organizationId" = o.id AND m."userId" = ${principal.account!.id}::uuid
          )
        FOR UPDATE OF o
      `;
      if (!owned.length)
        throw new ApiProblem(
          'PUBLICATION_LOCKED',
          'This profile cannot be edited in its current state.',
          409,
        );
      await tx.organizationRole.deleteMany({ where: { organizationId } });
      await tx.organizationTeaType.deleteMany({ where: { organizationId } });
      await tx.organizationProcessingMethod.deleteMany({
        where: { organizationId },
      });
      if (roleIds.length)
        await tx.organizationRole.createMany({
          data: roleIds.map((roleId) => ({ organizationId, roleId })),
        });
      if (teaTypeIds.length)
        await tx.organizationTeaType.createMany({
          data: teaTypeIds.map((teaTypeId) => ({ organizationId, teaTypeId })),
        });
      if (processingMethodIds.length)
        await tx.organizationProcessingMethod.createMany({
          data: processingMethodIds.map((processingMethodId) => ({
            organizationId,
            processingMethodId,
          })),
        });
      const kept = await tx.organization.updateMany({
        where: { id: organizationId, status: { in: ['DRAFT', 'REJECTED'] } },
        data: { status: 'DRAFT' },
      });
      if (kept.count !== 1)
        throw new ApiProblem(
          'PUBLICATION_LOCKED',
          'The business changed. Reload and try again.',
          409,
        );
    });
    return { roleIds, teaTypeIds, processingMethodIds };
  }
  private revisionSummary(value: {
    id: string;
    organizationId: string;
    version: number;
    status: string;
    publicName: string;
    legalName: string;
    description: string;
    capabilities: string[];
    city: string;
    regionId: string;
    countryCode: string;
    roleIds: string[];
    teaTypeIds: string[];
    processingMethodIds: string[];
    submittedAt: Date | null;
    reviewReason: string | null;
  }) {
    return {
      id: value.id,
      organizationId: value.organizationId,
      version: value.version,
      status: value.status,
      publicName: value.publicName,
      legalName: value.legalName,
      description: value.description,
      capabilities: value.capabilities,
      city: value.city,
      regionId: value.regionId,
      countryCode: value.countryCode,
      roleIds: value.roleIds,
      teaTypeIds: value.teaTypeIds,
      processingMethodIds: value.processingMethodIds,
      submittedAt: value.submittedAt?.toISOString() ?? null,
      reviewReason: value.reviewReason,
    };
  }
  async revision(principal: Principal, organizationId: string) {
    await this.detail(principal, organizationId);
    const value = await this.db.client.organizationRevision.findFirst({
      where: {
        organizationId,
        isInitial: false,
        status: {
          in: [
            'DRAFT',
            'IN_REVIEW',
            'CHANGES_REQUESTED',
            'REJECTED',
            'APPROVED',
          ],
        },
      },
      orderBy: { version: 'desc' },
    });
    return { revision: value ? this.revisionSummary(value) : null };
  }
  async saveRevision(
    principal: Principal,
    organizationId: string,
    body: SaveOrganizationRevisionDto,
  ) {
    const org = await this.detail(principal, organizationId);
    if (org.status !== 'APPROVED')
      throw new ApiProblem(
        'REVISION_UNAVAILABLE',
        'Only a published company can create a live-safe revision.',
        409,
      );
    const publicName = body.publicName.trim();
    const legalName = body.legalName.trim();
    const city = body.city.trim();
    const description = body.description.trim();
    const capabilities = [
      ...new Set(body.capabilities.map((item) => item.trim())),
    ];
    const roleIds = [...new Set(body.roleIds)];
    const teaTypeIds = [...new Set(body.teaTypeIds)];
    const processingMethodIds = [...new Set(body.processingMethodIds)];
    if (
      [publicName, legalName, city].some((item) => item.length < 2) ||
      capabilities.some((item) => item.length < 2)
    )
      throw new ApiProblem(
        'INVALID_BUSINESS_DETAILS',
        'Enter complete business details.',
        422,
      );
    const [region, roles, teaTypes, methods] = await Promise.all([
      this.db.client.region.findUnique({ where: { id: body.regionId } }),
      this.db.client.businessRole.findMany({
        where: { id: { in: roleIds }, isActive: true },
        select: { id: true },
      }),
      this.db.client.teaType.findMany({
        where: { id: { in: teaTypeIds }, isActive: true },
        select: { id: true },
      }),
      this.db.client.processingMethod.findMany({
        where: { id: { in: processingMethodIds }, isActive: true },
        select: { id: true },
      }),
    ]);
    if (
      !region?.isActive ||
      region.countryCode !== body.countryCode ||
      roles.length !== roleIds.length ||
      teaTypes.length !== teaTypeIds.length ||
      methods.length !== processingMethodIds.length
    )
      throw new ApiProblem(
        'INVALID_CLASSIFICATION',
        'Choose an active region and business classifications.',
        422,
      );
    const data = {
      publicName,
      legalName,
      city,
      description,
      capabilities,
      regionId: region.id,
      countryCode: body.countryCode,
      roleIds,
      teaTypeIds,
      processingMethodIds,
    };
    try {
      const value = await this.db.client.$transaction(
        async (tx) => {
          const owned = await tx.organization.findFirst({
            where: {
              id: organizationId,
              status: 'APPROVED',
              memberships: { some: { userId: principal.account!.id } },
            },
            select: { id: true },
          });
          if (!owned)
            throw new ApiProblem(
              'REVISION_UNAVAILABLE',
              'This company is not editable in its current state.',
              409,
            );
          const current = await tx.organizationRevision.findFirst({
            where: {
              organizationId,
              isInitial: false,
              status: { in: ['DRAFT', 'IN_REVIEW', 'CHANGES_REQUESTED'] },
            },
            orderBy: { version: 'desc' },
          });
          if (current?.status === 'IN_REVIEW')
            throw new ApiProblem(
              'PUBLICATION_LOCKED',
              'The proposed revision is under review.',
              409,
            );
          if (current?.status === 'DRAFT')
            return tx.organizationRevision.update({
              where: { id: current.id },
              data: {
                ...data,
                status: 'DRAFT',
                submittedAt: null,
                reviewReason: null,
              },
            });
          if (current?.status === 'CHANGES_REQUESTED')
            await tx.organizationRevision.update({
              where: { id: current.id },
              data: { status: 'WITHDRAWN' },
            });
          const latest = await tx.organizationRevision.aggregate({
            where: { organizationId },
            _max: { version: true },
          });
          return tx.organizationRevision.create({
            data: {
              organizationId,
              version: (latest._max.version ?? 0) + 1,
              createdByUserId: principal.account!.id,
              ...data,
            },
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
      return this.revisionSummary(value);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        ['P2002', 'P2034'].includes(error.code)
      )
        throw new ApiProblem(
          'REVISION_CONFLICT',
          'The profile changed. Reload and try again.',
          409,
        );
      throw error;
    }
  }
}
