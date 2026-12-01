BEGIN;

CREATE TYPE "ProductReviewAction" AS ENUM ('PUBLISH', 'ARCHIVE');

CREATE TABLE "ProductReview" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organizationId" UUID NOT NULL,
    "productId" UUID NOT NULL,
    "version" INTEGER NOT NULL CHECK ("version" > 0),
    "action" "ProductReviewAction" NOT NULL,
    "status" "ReviewStatus" NOT NULL,
    "productUpdatedAt" TIMESTAMPTZ(3) NOT NULL,
    "previous" JSONB,
    "proposed" JSONB,
    "title" VARCHAR(180) NOT NULL,
    "submittedById" UUID NOT NULL,
    "submittedAt" TIMESTAMPTZ(3),
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "reviewedAt" TIMESTAMPTZ(3),
    "reviewerId" UUID,
    "reason" VARCHAR(2000),
    CONSTRAINT "ProductReview_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ProductReview_productId_organizationId_fkey"
        FOREIGN KEY ("productId", "organizationId") REFERENCES "TeaProduct"("id", "organizationId")
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ProductReview_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "AppUser"("id")
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ProductReview_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "AppUser"("id")
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "product_review_snapshot"
        CHECK (("action" = 'PUBLISH' AND "proposed" IS NOT NULL AND jsonb_typeof("proposed") = 'object')
           OR ("action" = 'ARCHIVE' AND "previous" IS NOT NULL AND "proposed" IS NULL)),
    CONSTRAINT "product_review_decision"
        CHECK (("status" IN ('DRAFT', 'IN_REVIEW', 'WITHDRAWN') AND "reviewerId" IS NULL AND "reviewedAt" IS NULL)
           OR ("status" IN ('APPROVED', 'REJECTED', 'CHANGES_REQUESTED') AND "reviewerId" IS NOT NULL AND "reviewedAt" IS NOT NULL))
);

CREATE UNIQUE INDEX "ProductReview_productId_version_key" ON "ProductReview"("productId", "version");
CREATE INDEX "ProductReview_productId_organizationId_idx" ON "ProductReview"("productId", "organizationId");
CREATE INDEX "ProductReview_status_submittedAt_idx" ON "ProductReview"("status", "submittedAt");
CREATE UNIQUE INDEX "ProductReview_one_open_per_product" ON "ProductReview"("productId")
    WHERE "status" IN ('DRAFT', 'IN_REVIEW');

COMMIT;
