import { notifyOrganizationOwners } from '../account/notifications';
import { Injectable } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { ApiProblem } from '../common/api-problem';
import { DatabaseService } from '../database/database.module';
import { Prisma } from '../generated/prisma/client';
import type { Principal } from '../auth/auth.guards';
import type { BusinessEvidenceKind } from '../generated/prisma/enums';
import {
  maxEvidenceBytes,
  PrivateEvidenceStore,
} from './private-evidence.store';
import { StudioService } from './studio.service';
import { submitStudioMedia } from './media-submission';

export type EvidenceUpload = {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
  size: number;
};

const kinds: BusinessEvidenceKind[] = [
  'BUSINESS_IDENTITY',
  'REPRESENTATIVE_AUTHORITY',
];

function inspectFile(file: EvidenceUpload | undefined) {
  if (
    !file ||
    !Buffer.isBuffer(file.buffer) ||
    file.size !== file.buffer.length ||
    file.size < 1 ||
    file.size > maxEvidenceBytes
  )
    throw new ApiProblem(
      'INVALID_EVIDENCE_FILE',
      'Choose a document up to 10 MB.',
      422,
    );
  const bytes = file.buffer;
  let mimeType: string;
  if (
    bytes.subarray(0, 5).toString('ascii') === '%PDF-' &&
    bytes
      .subarray(Math.max(0, bytes.length - 1024))
      .includes(Buffer.from('%%EOF'))
  )
    mimeType = 'application/pdf';
  else if (
    bytes.length > 4 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff &&
    bytes[bytes.length - 2] === 0xff &&
    bytes[bytes.length - 1] === 0xd9
  )
    mimeType = 'image/jpeg';
  else if (
    bytes.length >= 24 &&
    bytes
      .subarray(0, 8)
      .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) &&
    bytes.subarray(12, 16).toString('ascii') === 'IHDR'
  )
    mimeType = 'image/png';
  else
    throw new ApiProblem(
      'INVALID_EVIDENCE_FILE',
      'Use a PDF, JPEG or PNG document.',
      422,
    );
  if (file.mimetype !== mimeType)
    throw new ApiProblem(
      'INVALID_EVIDENCE_FILE',
      'The file type does not match its contents.',
      422,
    );
  const originalFileName = file.originalname
    .replaceAll('\\', '/')
    .split('/')
    .at(-1)
    ?.split('')
    .filter((char) => char.charCodeAt(0) >= 32 && char.charCodeAt(0) !== 127)
    .join('')
    .trim();
  if (!originalFileName || originalFileName.length > 180)
    throw new ApiProblem(
      'INVALID_EVIDENCE_FILE',
      'Choose a file with a valid name.',
      422,
    );
  return { mimeType, originalFileName, byteSize: bytes.length };
}

@Injectable()
export class StudioEvidenceService {
  constructor(
    private readonly db: DatabaseService,
    private readonly studio: StudioService,
    private readonly storage: PrivateEvidenceStore,
  ) {}

  private async owner(principal: Principal, organizationId: string) {
    const company = await this.studio.detail(principal, organizationId);
    if (company.role !== 'OWNER')
      throw new ApiProblem(
        'FORBIDDEN',
        'Only the business owner can manage private evidence.',
        403,
      );
    return company;
  }

  private summary(asset: {
    id: string;
    kind: string;
    originalFileName: string;
    mimeType: string;
    byteSize: number;
    scanStatus: string;
    createdAt: Date;
  }) {
    return {
      id: asset.id,
      kind: asset.kind,
      originalFileName: asset.originalFileName,
      mimeType: asset.mimeType,
      byteSize: asset.byteSize,
      scanStatus: asset.scanStatus,
      createdAt: asset.createdAt.toISOString(),
    };
  }

  async list(principal: Principal, organizationId: string) {
    await this.owner(principal, organizationId);
    const assets = await this.db.client.businessEvidenceAsset.findMany({
      where: { organizationId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    return assets.map((asset) => this.summary(asset));
  }

  async upload(
    principal: Principal,
    organizationId: string,
    kindInput: string,
    file: EvidenceUpload | undefined,
  ) {
    const company = await this.owner(principal, organizationId);
    if (!kinds.includes(kindInput as BusinessEvidenceKind))
      throw new ApiProblem(
        'INVALID_EVIDENCE_KIND',
        'Choose a supported evidence category.',
        422,
      );
    if (!['DRAFT', 'REJECTED', 'APPROVED'].includes(company.status))
      throw new ApiProblem(
        'PUBLICATION_LOCKED',
        'Evidence cannot change during review.',
        409,
      );
    const inspected = inspectFile(file);
    const kind = kindInput as BusinessEvidenceKind;
    const id = randomUUID();
    const scanStatus = await this.storage.scan(file!.buffer, 'evidence');
    const key = await this.storage.put(
      organizationId,
      id,
      file!.buffer,
      scanStatus,
    );
    try {
      const asset = await this.db.client.$transaction(
        async (tx) => {
          const current = await tx.organization.findFirst({
            where: {
              id: organizationId,
              isDemo: false,
              status: { in: ['DRAFT', 'REJECTED', 'APPROVED'] },
              memberships: {
                some: { userId: principal.account!.id, role: 'OWNER' },
              },
            },
            select: { id: true },
          });
          if (!current)
            throw new ApiProblem(
              'PUBLICATION_LOCKED',
              'This business cannot accept evidence now.',
              409,
            );
          const review = await tx.organizationRevision.findFirst({
            where: { organizationId, status: 'IN_REVIEW' },
            select: { id: true },
          });
          if (review)
            throw new ApiProblem(
              'PUBLICATION_LOCKED',
              'Evidence cannot change during review.',
              409,
            );
          return tx.businessEvidenceAsset.create({
            data: {
              id,
              organizationId,
              kind,
              storageKey: key,
              originalFileName: inspected.originalFileName,
              mimeType: inspected.mimeType,
              byteSize: inspected.byteSize,
              sha256: createHash('sha256').update(file!.buffer).digest('hex'),
              scanStatus,
              createdByUserId: principal.account!.id,
            },
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
      return this.summary(asset);
    } catch (error) {
      await this.storage.remove(key);
      throw error;
    }
  }

  async submit(principal: Principal, organizationId: string) {
    await this.owner(principal, organizationId);
    try {
      return await this.db.client.$transaction(
        async (tx) => {
          const company = await tx.organization.findFirst({
            where: {
              id: organizationId,
              isDemo: false,
              memberships: {
                some: { userId: principal.account!.id, role: 'OWNER' },
              },
            },
            include: {
              roles: true,
              teaTypes: true,
              evidenceAssets: {
                orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
              },
              mediaAssets: {
                where: { status: 'DRAFT', provider: { not: null } },
                select: { id: true },
              },
              revisions: {
                where: {
                  status: { in: ['DRAFT', 'IN_REVIEW'] },
                  isInitial: false,
                },
                take: 1,
              },
              contactProposals: {
                where: {
                  status: { in: ['DRAFT', 'IN_REVIEW'] },
                },
              },
            },
          });
          if (
            !company ||
            !['DRAFT', 'REJECTED', 'APPROVED'].includes(company.status)
          )
            throw new ApiProblem(
              'PUBLICATION_LOCKED',
              'This business cannot be submitted now.',
              409,
            );
          const revision = company.revisions[0];
          if (
            revision?.status === 'IN_REVIEW' ||
            company.contactProposals.some((item) => item.status === 'IN_REVIEW')
          )
            throw new ApiProblem(
              'PUBLICATION_LOCKED',
              'Changes are already under review.',
              409,
            );
          const proposed = company.status === 'APPROVED' ? revision : null;
          if (
            company.status === 'APPROVED' &&
            !proposed &&
            !company.contactProposals.length &&
            !company.mediaAssets.length
          )
            throw new ApiProblem(
              'NO_PENDING_CHANGES',
              'Prepare a revision or contact change first.',
              422,
            );
          const name = proposed?.publicName ?? company.publicName;
          const legalName = proposed?.legalName ?? company.legalName ?? '';
          const city = proposed?.city ?? company.city;
          const description = proposed?.description ?? company.description;
          const roleCount = proposed
            ? proposed.roleIds.length
            : company.roles.length;
          const teaTypeCount = proposed
            ? proposed.teaTypeIds.length
            : company.teaTypes.length;
          const roleIds = proposed
            ? proposed.roleIds
            : company.roles.map((item) => item.roleId);
          const teaTypeIds = proposed
            ? proposed.teaTypeIds
            : company.teaTypes.map((item) => item.teaTypeId);
          const [region, activeRoles, activeTeaTypes] = await Promise.all([
            tx.region.findUnique({
              where: { id: proposed?.regionId ?? company.regionId },
            }),
            tx.businessRole.count({
              where: { id: { in: roleIds }, isActive: true },
            }),
            tx.teaType.count({
              where: { id: { in: teaTypeIds }, isActive: true },
            }),
          ]);
          if (
            name.trim().length < 2 ||
            legalName.trim().length < 2 ||
            city.trim().length < 2 ||
            description.trim().length < 30 ||
            roleCount < 1 ||
            teaTypeCount < 1 ||
            activeRoles !== roleCount ||
            activeTeaTypes !== teaTypeCount ||
            !region?.isActive ||
            region.countryCode !==
              (proposed?.countryCode ?? company.countryCode)
          )
            throw new ApiProblem(
              'SUBMISSION_INCOMPLETE',
              'Add a description of at least 30 characters, a business category and a tea specialization before submitting.',
              422,
            );
          const evidence = kinds.map((kind) =>
            company.evidenceAssets.find((item) => item.kind === kind),
          );
          if (evidence.some((item) => !item || item.scanStatus === 'REJECTED'))
            throw new ApiProblem(
              'EVIDENCE_REQUIRED',
              'Add current business identity and representative-authority documents before submitting.',
              422,
            );
          const now = new Date();
          if (company.status === 'APPROVED') {
            await submitStudioMedia(tx, organizationId, now);
            if (revision) {
              await tx.organizationRevision.update({
                where: { id: revision.id },
                data: {
                  status: 'IN_REVIEW',
                  submittedAt: now,
                  reviewReason: null,
                },
              });
              await tx.revisionEvidence.createMany({
                data: evidence.map((item) => ({
                  revisionId: revision.id,
                  organizationId,
                  evidenceId: item!.id,
                })),
              });
            }
            await tx.contactChannelProposal.updateMany({
              where: {
                organizationId,
                status: 'DRAFT',
              },
              data: {
                status: 'IN_REVIEW',
                submittedAt: now,
                reviewReason: null,
              },
            });
            await notifyOrganizationOwners(tx, organizationId, {
              type: 'SUBMISSION_RECEIVED',
              params: { company: company.publicName },
              destination: `/studio/${organizationId}`,
              entity: { type: 'Organization', id: organizationId },
              dedupeKey: `submission:${organizationId}:${now.toISOString()}`,
            });
            return {
              organizationStatus: 'APPROVED',
              revisionStatus: revision ? 'IN_REVIEW' : null,
              contactProposalsInReview: company.contactProposals.length,
            };
          }
          const updated = await tx.organization.updateMany({
            where: {
              id: organizationId,
              status: { in: ['DRAFT', 'REJECTED'] },
            },
            data: { status: 'IN_REVIEW' },
          });
          if (!updated.count)
            throw new ApiProblem(
              'PUBLICATION_LOCKED',
              'The business changed. Reload and try again.',
              409,
            );
          const latest = await tx.organizationRevision.aggregate({
            where: { organizationId },
            _max: { version: true },
          });
          // Preserve the correction decision while releasing the open-review slot.
          await tx.organizationRevision.updateMany({
            where: {
              organizationId,
              isInitial: true,
              status: 'CHANGES_REQUESTED',
            },
            data: { status: 'WITHDRAWN' },
          });
          await tx.organizationRevision.create({
            data: {
              organizationId,
              version: (latest._max.version ?? 0) + 1,
              isInitial: true,
              status: 'IN_REVIEW',
              submittedAt: now,
              publicName: company.publicName,
              legalName: company.legalName ?? '',
              description: company.description,
              capabilities: company.capabilities,
              city: company.city,
              regionId: company.regionId,
              countryCode: company.countryCode,
              roleIds,
              teaTypeIds,
              processingMethodIds: (
                await tx.organizationProcessingMethod.findMany({
                  where: { organizationId },
                  select: { processingMethodId: true },
                })
              ).map((item) => item.processingMethodId),
              createdByUserId: principal.account!.id,
              evidenceLinks: {
                create: evidence.map((item) => ({ evidenceId: item!.id })),
              },
            },
          });
          await tx.contactChannel.updateMany({
            where: { organizationId, status: 'DRAFT' },
            data: { status: 'IN_REVIEW', isActive: false },
          });
          await submitStudioMedia(tx, organizationId, now);
          await notifyOrganizationOwners(tx, organizationId, {
            type: 'SUBMISSION_RECEIVED',
            params: { company: company.publicName },
            destination: `/studio/${organizationId}`,
            entity: { type: 'Organization', id: organizationId },
            dedupeKey: `submission:${organizationId}:${now.toISOString()}`,
          });
          return {
            organizationStatus: 'IN_REVIEW',
            revisionStatus: null,
            contactProposalsInReview: 0,
          };
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        ['P2002', 'P2034'].includes(error.code)
      )
        throw new ApiProblem(
          'SUBMISSION_CONFLICT',
          'The business changed. Reload and try again.',
          409,
        );
      throw error;
    }
  }
}
