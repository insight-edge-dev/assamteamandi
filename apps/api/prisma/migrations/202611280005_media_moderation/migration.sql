BEGIN;

ALTER TYPE "MediaStatus" ADD VALUE 'CHANGES_REQUESTED';
ALTER TYPE "MediaStatus" ADD VALUE 'RETIRED';
CREATE TYPE "MediaReviewAction" AS ENUM ('PUBLISH', 'REMOVE');

-- Closed review candidates remain in history without blocking corrected uploads.
DROP INDEX "MediaAsset_one_open_replacement";
CREATE UNIQUE INDEX "MediaAsset_one_open_replacement" ON "MediaAsset"("replacesAssetId")
    WHERE "replacesAssetId" IS NOT NULL AND "status" IN ('DRAFT', 'IN_REVIEW');

CREATE TABLE "MediaReview" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organizationId" UUID NOT NULL,
    "assetId" UUID NOT NULL,
    "action" "MediaReviewAction" NOT NULL,
    "status" "ReviewStatus" NOT NULL DEFAULT 'IN_REVIEW',
    "assetUpdatedAt" TIMESTAMPTZ(3) NOT NULL,
    "submittedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMPTZ(3),
    "reviewerId" UUID,
    "reason" VARCHAR(2000),
    "scanAccepted" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "MediaReview_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "MediaReview_assetId_organizationId_fkey"
        FOREIGN KEY ("assetId", "organizationId") REFERENCES "MediaAsset"("id", "organizationId")
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "MediaReview_reviewerId_fkey"
        FOREIGN KEY ("reviewerId") REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "MediaReview_status_submittedAt_idx" ON "MediaReview"("status", "submittedAt");
CREATE INDEX "MediaReview_assetId_organizationId_idx" ON "MediaReview"("assetId", "organizationId");
CREATE UNIQUE INDEX "MediaReview_one_open_per_asset" ON "MediaReview"("assetId")
    WHERE "status" = 'IN_REVIEW';

INSERT INTO "MediaReview" ("organizationId", "assetId", "action", "assetUpdatedAt", "submittedAt")
SELECT a."organizationId", a."id",
       CASE WHEN a."status" = 'IN_REVIEW' THEN 'PUBLISH'::"MediaReviewAction" ELSE 'REMOVE'::"MediaReviewAction" END,
       a."updatedAt", COALESCE(a."removalRequestedAt", a."updatedAt")
FROM "MediaAsset" a JOIN "Organization" o ON o."id" = a."organizationId"
WHERE a."provider" IS NOT NULL AND a."category" IS NOT NULL AND NOT o."isDemo"
  AND ((a."status" = 'IN_REVIEW' AND a."visibility" = 'PRIVATE')
       OR (a."status" = 'APPROVED' AND a."visibility" = 'PUBLIC' AND a."removalRequestedAt" IS NOT NULL));

COMMIT;
