BEGIN;

CREATE TABLE "RateReview" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  "organizationId" UUID NOT NULL,
  "rateId" UUID NOT NULL,
  "version" INTEGER NOT NULL CHECK ("version" > 0),
  "status" "ReviewStatus" NOT NULL,
  "rateUpdatedAt" TIMESTAMPTZ(3) NOT NULL,
  "previous" JSONB,
  "proposed" JSONB NOT NULL CHECK (jsonb_typeof("proposed") = 'object'),
  "productTitle" VARCHAR(180),
  "submittedById" UUID NOT NULL REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "submittedAt" TIMESTAMPTZ(3),
  "reviewerId" UUID REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "reviewedAt" TIMESTAMPTZ(3),
  "reason" VARCHAR(2000),
  CONSTRAINT "RateReview_rateId_organizationId_fkey"
    FOREIGN KEY ("rateId", "organizationId") REFERENCES "WholesaleRate"("id", "organizationId")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "RateReview_decision_audit" CHECK (
    CASE WHEN "status" IN ('APPROVED', 'CHANGES_REQUESTED', 'REJECTED')
      THEN "submittedAt" IS NOT NULL AND "reviewerId" IS NOT NULL AND "reviewedAt" IS NOT NULL
      ELSE "reviewerId" IS NULL AND "reviewedAt" IS NULL
    END
  ),
  CONSTRAINT "RateReview_submission" CHECK (
    ("status" <> 'IN_REVIEW' OR "submittedAt" IS NOT NULL)
    AND ("status" <> 'DRAFT' OR "submittedAt" IS NULL)
  ),
  CONSTRAINT "RateReview_reason_required" CHECK (
    "status" NOT IN ('CHANGES_REQUESTED', 'REJECTED')
    OR ("reason" IS NOT NULL AND length(btrim("reason")) > 0)
  )
);

CREATE UNIQUE INDEX "RateReview_rateId_version_key" ON "RateReview"("rateId", "version");
CREATE UNIQUE INDEX "RateReview_one_open_per_rate" ON "RateReview"("rateId") WHERE "status" IN ('DRAFT', 'IN_REVIEW');
CREATE INDEX "RateReview_status_submittedAt_id_idx" ON "RateReview"("status", "submittedAt", "id");

COMMIT;
