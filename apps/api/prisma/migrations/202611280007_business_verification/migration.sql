BEGIN;

CREATE TABLE "BusinessVerification" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  "organizationId" UUID NOT NULL REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "version" INTEGER NOT NULL CHECK ("version" > 0),
  "status" "ReviewStatus" NOT NULL DEFAULT 'IN_REVIEW',
  "submittedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "submittedById" UUID NOT NULL REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "reviewedAt" TIMESTAMPTZ(3),
  "reviewerId" UUID REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "reason" VARCHAR(2000),
  "expiresAt" TIMESTAMPTZ(3),
  "revokedAt" TIMESTAMPTZ(3),
  "revokedById" UUID REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "revocationReason" VARCHAR(2000),
  CONSTRAINT "business_verification_decision" CHECK (
    ("status" = 'IN_REVIEW' AND "reviewedAt" IS NULL AND "reviewerId" IS NULL AND "reason" IS NULL AND "expiresAt" IS NULL)
    OR ("status" = 'APPROVED' AND "reviewedAt" IS NOT NULL AND "reviewerId" IS NOT NULL
        AND "expiresAt" IS NOT NULL AND "expiresAt" > "reviewedAt")
    OR ("status" IN ('CHANGES_REQUESTED', 'REJECTED') AND "reviewedAt" IS NOT NULL AND "reviewerId" IS NOT NULL
        AND "expiresAt" IS NULL AND "reason" IS NOT NULL AND length(trim("reason")) > 0)
  ),
  CONSTRAINT "business_verification_revocation" CHECK (
    ("revokedAt" IS NULL AND "revokedById" IS NULL AND "revocationReason" IS NULL)
    OR ("status" = 'APPROVED' AND "revokedAt" IS NOT NULL AND "revokedById" IS NOT NULL
        AND "revokedAt" >= "reviewedAt" AND "revocationReason" IS NOT NULL AND length(trim("revocationReason")) > 0)
  )
);

CREATE UNIQUE INDEX "BusinessVerification_id_organizationId_key" ON "BusinessVerification"("id", "organizationId");
CREATE UNIQUE INDEX "BusinessVerification_organizationId_version_key" ON "BusinessVerification"("organizationId", "version");
CREATE UNIQUE INDEX "BusinessVerification_one_pending" ON "BusinessVerification"("organizationId") WHERE "status" = 'IN_REVIEW';
CREATE INDEX "BusinessVerification_status_submittedAt_idx" ON "BusinessVerification"("status", "submittedAt");

CREATE TABLE "VerificationEvidence" (
  "verificationId" UUID NOT NULL,
  "organizationId" UUID NOT NULL,
  "evidenceId" UUID NOT NULL,
  CONSTRAINT "VerificationEvidence_pkey" PRIMARY KEY ("verificationId", "evidenceId"),
  CONSTRAINT "VerificationEvidence_verificationId_organizationId_fkey"
    FOREIGN KEY ("verificationId", "organizationId") REFERENCES "BusinessVerification"("id", "organizationId")
      ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "VerificationEvidence_evidenceId_organizationId_fkey"
    FOREIGN KEY ("evidenceId", "organizationId") REFERENCES "BusinessEvidenceAsset"("id", "organizationId")
      ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "VerificationEvidence_evidenceId_organizationId_idx" ON "VerificationEvidence"("evidenceId", "organizationId");

COMMIT;
