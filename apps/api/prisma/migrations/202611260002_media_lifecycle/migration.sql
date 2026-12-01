-- Additive S5 media metadata. Existing approved demo artwork remains untouched.
ALTER TYPE "MediaStatus" ADD VALUE 'IN_REVIEW' BEFORE 'APPROVED';

CREATE TYPE "MediaProvider" AS ENUM ('LOCAL', 'CLOUDINARY');
CREATE TYPE "MediaCategory" AS ENUM ('LOGO', 'COVER', 'GALLERY', 'PRODUCT', 'BROCHURE');

ALTER TABLE "MediaAsset"
  ADD COLUMN "provider" "MediaProvider",
  ADD COLUMN "providerAssetId" VARCHAR(200),
  ADD COLUMN "resourceType" VARCHAR(20),
  ADD COLUMN "deliveryType" VARCHAR(30),
  ADD COLUMN "category" "MediaCategory",
  ADD COLUMN "originalFileName" VARCHAR(180),
  ADD COLUMN "sha256" CHAR(64),
  ADD COLUMN "uploadedByUserId" UUID,
  ADD COLUMN "replacesAssetId" UUID,
  ADD COLUMN "removalRequestedAt" TIMESTAMPTZ(3),
  ADD COLUMN "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE "TeaProductMedia" ADD COLUMN "isPrimary" BOOLEAN NOT NULL DEFAULT false;

CREATE UNIQUE INDEX "MediaAsset_providerAssetId_key" ON "MediaAsset"("providerAssetId");
CREATE INDEX "MediaAsset_organizationId_category_status_idx" ON "MediaAsset"("organizationId", "category", "status");
CREATE INDEX "MediaAsset_replacesAssetId_organizationId_idx" ON "MediaAsset"("replacesAssetId", "organizationId");
CREATE UNIQUE INDEX "MediaAsset_one_open_replacement" ON "MediaAsset"("replacesAssetId")
  WHERE "replacesAssetId" IS NOT NULL AND "status" NOT IN ('APPROVED', 'REJECTED');
CREATE INDEX "TeaProductMedia_productId_isPrimary_idx" ON "TeaProductMedia"("productId", "isPrimary");

ALTER TABLE "MediaAsset" ADD CONSTRAINT "MediaAsset_uploadedByUserId_fkey"
  FOREIGN KEY ("uploadedByUserId") REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MediaAsset" ADD CONSTRAINT "MediaAsset_replacesAssetId_organizationId_fkey"
  FOREIGN KEY ("replacesAssetId", "organizationId") REFERENCES "MediaAsset"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "MediaAsset" ADD CONSTRAINT "managed_media_metadata" CHECK (
  "provider" IS NULL OR (
    "providerAssetId" IS NOT NULL AND "resourceType" IS NOT NULL AND
    "deliveryType" = 'authenticated' AND "category" IS NOT NULL AND
    "originalFileName" IS NOT NULL AND "sha256" ~ '^[0-9a-f]{64}$' AND
    "uploadedByUserId" IS NOT NULL
  )
);
ALTER TABLE "MediaAsset" ADD CONSTRAINT "managed_media_pending_private" CHECK (
  "provider" IS NULL OR "status" = 'APPROVED' OR "visibility" = 'PRIVATE'
);
