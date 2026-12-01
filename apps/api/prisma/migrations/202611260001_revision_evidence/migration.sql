-- CreateEnum
CREATE TYPE "ReviewStatus" AS ENUM ('DRAFT', 'IN_REVIEW', 'CHANGES_REQUESTED', 'APPROVED', 'REJECTED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "BusinessEvidenceKind" AS ENUM ('BUSINESS_IDENTITY', 'REPRESENTATIVE_AUTHORITY');

-- CreateEnum
CREATE TYPE "EvidenceScanStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED');

-- CreateTable
CREATE TABLE "OrganizationRevision" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organizationId" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "status" "ReviewStatus" NOT NULL DEFAULT 'DRAFT',
    "publicName" VARCHAR(180) NOT NULL,
    "legalName" VARCHAR(220) NOT NULL,
    "description" VARCHAR(6000) NOT NULL,
    "capabilities" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "city" VARCHAR(120) NOT NULL,
    "regionId" UUID NOT NULL,
    "countryCode" CHAR(2) NOT NULL,
    "roleIds" UUID[] DEFAULT ARRAY[]::UUID[],
    "teaTypeIds" UUID[] DEFAULT ARRAY[]::UUID[],
    "processingMethodIds" UUID[] DEFAULT ARRAY[]::UUID[],
    "createdByUserId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "submittedAt" TIMESTAMPTZ(3),
    "reviewedAt" TIMESTAMPTZ(3),
    "reviewReason" VARCHAR(2000),

    CONSTRAINT "OrganizationRevision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BusinessEvidenceAsset" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organizationId" UUID NOT NULL,
    "kind" "BusinessEvidenceKind" NOT NULL,
    "storageKey" VARCHAR(400) NOT NULL,
    "originalFileName" VARCHAR(180) NOT NULL,
    "mimeType" VARCHAR(80) NOT NULL,
    "byteSize" INTEGER NOT NULL,
    "sha256" CHAR(64) NOT NULL,
    "scanStatus" "EvidenceScanStatus" NOT NULL DEFAULT 'PENDING',
    "createdByUserId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BusinessEvidenceAsset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RevisionEvidence" (
    "revisionId" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "evidenceId" UUID NOT NULL,

    CONSTRAINT "RevisionEvidence_pkey" PRIMARY KEY ("revisionId","evidenceId")
);

-- CreateTable
CREATE TABLE "ContactChannelProposal" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organizationId" UUID NOT NULL,
    "kind" "ContactKind" NOT NULL,
    "status" "ReviewStatus" NOT NULL DEFAULT 'DRAFT',
    "encryptedDestination" TEXT NOT NULL,
    "createdByUserId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "submittedAt" TIMESTAMPTZ(3),
    "reviewedAt" TIMESTAMPTZ(3),
    "reviewReason" VARCHAR(2000),

    CONSTRAINT "ContactChannelProposal_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OrganizationRevision_status_submittedAt_idx" ON "OrganizationRevision"("status", "submittedAt");

CREATE INDEX "OrganizationRevision_organizationId_status_idx" ON "OrganizationRevision"("organizationId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "OrganizationRevision_organizationId_version_key" ON "OrganizationRevision"("organizationId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "OrganizationRevision_id_organizationId_key" ON "OrganizationRevision"("id", "organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "BusinessEvidenceAsset_storageKey_key" ON "BusinessEvidenceAsset"("storageKey");

-- CreateIndex
CREATE INDEX "BusinessEvidenceAsset_organizationId_kind_scanStatus_idx" ON "BusinessEvidenceAsset"("organizationId", "kind", "scanStatus");

-- CreateIndex
CREATE UNIQUE INDEX "BusinessEvidenceAsset_id_organizationId_key" ON "BusinessEvidenceAsset"("id", "organizationId");

-- CreateIndex
CREATE INDEX "RevisionEvidence_evidenceId_organizationId_idx" ON "RevisionEvidence"("evidenceId", "organizationId");

-- CreateIndex
CREATE INDEX "ContactChannelProposal_organizationId_kind_status_idx" ON "ContactChannelProposal"("organizationId", "kind", "status");

-- CreateIndex
CREATE INDEX "ContactChannelProposal_status_submittedAt_idx" ON "ContactChannelProposal"("status", "submittedAt");

-- AddForeignKey
ALTER TABLE "OrganizationRevision" ADD CONSTRAINT "OrganizationRevision_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrganizationRevision" ADD CONSTRAINT "OrganizationRevision_regionId_fkey" FOREIGN KEY ("regionId") REFERENCES "Region"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrganizationRevision" ADD CONSTRAINT "OrganizationRevision_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessEvidenceAsset" ADD CONSTRAINT "BusinessEvidenceAsset_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessEvidenceAsset" ADD CONSTRAINT "BusinessEvidenceAsset_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RevisionEvidence" ADD CONSTRAINT "RevisionEvidence_revisionId_organizationId_fkey" FOREIGN KEY ("revisionId", "organizationId") REFERENCES "OrganizationRevision"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RevisionEvidence" ADD CONSTRAINT "RevisionEvidence_evidenceId_organizationId_fkey" FOREIGN KEY ("evidenceId", "organizationId") REFERENCES "BusinessEvidenceAsset"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContactChannelProposal" ADD CONSTRAINT "ContactChannelProposal_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContactChannelProposal" ADD CONSTRAINT "ContactChannelProposal_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Only one active review candidate per company/channel. Historical decisions remain append-only.
CREATE UNIQUE INDEX "OrganizationRevision_one_open_per_organization"
  ON "OrganizationRevision"("organizationId")
  WHERE "status" IN ('DRAFT', 'IN_REVIEW', 'CHANGES_REQUESTED');

CREATE UNIQUE INDEX "ContactChannelProposal_one_open_per_kind"
  ON "ContactChannelProposal"("organizationId", "kind")
  WHERE "status" IN ('DRAFT', 'IN_REVIEW', 'CHANGES_REQUESTED');

ALTER TABLE "OrganizationRevision" ADD CONSTRAINT "OrganizationRevision_version_positive" CHECK ("version" > 0);
ALTER TABLE "BusinessEvidenceAsset" ADD CONSTRAINT "BusinessEvidenceAsset_byteSize_safe" CHECK ("byteSize" BETWEEN 1 AND 10485760);
ALTER TABLE "BusinessEvidenceAsset" ADD CONSTRAINT "BusinessEvidenceAsset_sha256_hex" CHECK ("sha256" ~ '^[0-9a-f]{64}$');
