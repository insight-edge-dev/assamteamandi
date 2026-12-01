BEGIN;

ALTER TABLE "OrganizationRevision"
    ADD COLUMN "isInitial" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN "initialDecision" "ReviewStatus",
    ADD COLUMN "reviewedByUserId" UUID,
    ADD COLUMN "reviewedEvidenceIds" UUID[] NOT NULL DEFAULT ARRAY[]::UUID[];

ALTER TABLE "OrganizationRevision"
    ADD CONSTRAINT "OrganizationRevision_reviewedByUserId_fkey"
    FOREIGN KEY ("reviewedByUserId") REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "OrganizationRevision_isInitial_status_submittedAt_idx"
    ON "OrganizationRevision"("isInitial", "status", "submittedAt");

-- Capture organizations submitted before initial submissions had immutable snapshots.
WITH legacy AS (
    INSERT INTO "OrganizationRevision" (
        "organizationId", "version", "isInitial", "status", "publicName", "legalName",
        "description", "capabilities", "city", "regionId", "countryCode",
        "roleIds", "teaTypeIds", "processingMethodIds", "createdByUserId",
        "submittedAt", "updatedAt"
    )
    SELECT o."id", COALESCE((SELECT MAX(r."version") FROM "OrganizationRevision" r
             WHERE r."organizationId" = o."id"), 0) + 1,
           true, 'IN_REVIEW', o."publicName", COALESCE(o."legalName", ''),
           o."description", o."capabilities", o."city", o."regionId", o."countryCode",
           ARRAY(SELECT t."roleId" FROM "OrganizationRole" t WHERE t."organizationId" = o."id"),
           ARRAY(SELECT t."teaTypeId" FROM "OrganizationTeaType" t WHERE t."organizationId" = o."id"),
           ARRAY(SELECT t."processingMethodId" FROM "OrganizationProcessingMethod" t WHERE t."organizationId" = o."id"),
           owner."userId", o."updatedAt", CURRENT_TIMESTAMP
    FROM "Organization" o
    CROSS JOIN LATERAL (
        SELECT m."userId" FROM "OrganizationMembership" m
        WHERE m."organizationId" = o."id" AND m."role" = 'OWNER'
        ORDER BY m."createdAt", m."userId" LIMIT 1
    ) owner
    WHERE o."status" = 'IN_REVIEW' AND o."publishedAt" IS NULL AND NOT o."isDemo"
    RETURNING "id", "organizationId", "submittedAt"
)
INSERT INTO "RevisionEvidence" ("revisionId", "organizationId", "evidenceId")
SELECT legacy."id", legacy."organizationId", evidence."id"
FROM legacy
CROSS JOIN LATERAL (
    SELECT DISTINCT ON (e."kind") e."id"
    FROM "BusinessEvidenceAsset" e
    WHERE e."organizationId" = legacy."organizationId" AND e."createdAt" <= legacy."submittedAt"
    ORDER BY e."kind", e."createdAt" DESC, e."id" DESC
) evidence;

COMMIT;
