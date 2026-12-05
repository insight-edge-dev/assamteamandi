BEGIN;

-- CreateEnum
CREATE TYPE "ReferenceRateStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "ReferenceRateAction" AS ENUM ('CREATED', 'IMPORTED', 'UPDATED', 'PUBLISHED', 'UNPUBLISHED', 'ARCHIVED', 'RESTORED');

-- CreateTable
CREATE TABLE "ReferenceRate" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "importKey" VARCHAR(200),
    "sourceName" VARCHAR(160) NOT NULL,
    "sourceUrl" VARCHAR(1000) NOT NULL,
    "lotCode" VARCHAR(60),
    "teaTypeId" UUID,
    "gradeCode" VARCHAR(30) NOT NULL,
    "gradeName" VARCHAR(80),
    "priceInrPerKg" DECIMAL(12,2) NOT NULL,
    "quantityKg" DECIMAL(14,3),
    "qualityNote" VARCHAR(80),
    "observedOn" DATE NOT NULL,
    "validFrom" DATE NOT NULL,
    "validUntil" DATE NOT NULL,
    "status" "ReferenceRateStatus" NOT NULL DEFAULT 'DRAFT',
    "editorialNote" VARCHAR(1000),
    "lockVersion" INTEGER NOT NULL DEFAULT 0,
    "publishedAt" TIMESTAMPTZ(3),
    "importId" UUID,
    "createdById" UUID NOT NULL,
    "updatedById" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ReferenceRate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReferenceRateEvent" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "rateId" UUID NOT NULL,
    "action" "ReferenceRateAction" NOT NULL,
    "actorId" UUID NOT NULL,
    "changes" JSONB,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReferenceRateEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReferenceRateImport" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "checksum" CHAR(64) NOT NULL,
    "actorId" UUID NOT NULL,
    "rowCount" INTEGER NOT NULL,
    "createdCount" INTEGER NOT NULL,
    "skippedCount" INTEGER NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReferenceRateImport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ReferenceRate_importKey_key" ON "ReferenceRate"("importKey");

-- CreateIndex
CREATE INDEX "ReferenceRate_status_validUntil_idx" ON "ReferenceRate"("status", "validUntil");

-- CreateIndex
CREATE INDEX "ReferenceRate_gradeCode_idx" ON "ReferenceRate"("gradeCode");

-- CreateIndex
CREATE INDEX "ReferenceRate_importId_idx" ON "ReferenceRate"("importId");

-- CreateIndex
CREATE INDEX "ReferenceRateEvent_rateId_createdAt_idx" ON "ReferenceRateEvent"("rateId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ReferenceRateImport_checksum_key" ON "ReferenceRateImport"("checksum");

-- AddForeignKey
ALTER TABLE "ReferenceRate" ADD CONSTRAINT "ReferenceRate_teaTypeId_fkey" FOREIGN KEY ("teaTypeId") REFERENCES "TeaType"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReferenceRate" ADD CONSTRAINT "ReferenceRate_importId_fkey" FOREIGN KEY ("importId") REFERENCES "ReferenceRateImport"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReferenceRate" ADD CONSTRAINT "ReferenceRate_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReferenceRate" ADD CONSTRAINT "ReferenceRate_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReferenceRateEvent" ADD CONSTRAINT "ReferenceRateEvent_rateId_fkey" FOREIGN KEY ("rateId") REFERENCES "ReferenceRate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReferenceRateEvent" ADD CONSTRAINT "ReferenceRateEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReferenceRateImport" ADD CONSTRAINT "ReferenceRateImport_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Domain rules enforced in the database as well as the API.
ALTER TABLE "ReferenceRate"
  ADD CONSTRAINT "ReferenceRate_price" CHECK ("priceInrPerKg" > 0 AND "priceInrPerKg" <> 'NaN'::numeric),
  ADD CONSTRAINT "ReferenceRate_quantity" CHECK ("quantityKg" IS NULL OR ("quantityKg" > 0 AND "quantityKg" <> 'NaN'::numeric)),
  ADD CONSTRAINT "ReferenceRate_validity" CHECK ("validFrom" <= "validUntil"),
  ADD CONSTRAINT "ReferenceRate_publication" CHECK ("status" <> 'PUBLISHED' OR "publishedAt" IS NOT NULL),
  ADD CONSTRAINT "ReferenceRate_sourceUrl" CHECK ("sourceUrl" ~* '^https?://');
ALTER TABLE "ReferenceRateImport"
  ADD CONSTRAINT "ReferenceRateImport_counts" CHECK ("rowCount" >= 0 AND "createdCount" >= 0 AND "skippedCount" >= 0 AND "createdCount" + "skippedCount" = "rowCount");

ALTER TABLE "ReferenceRateImport"
  ADD CONSTRAINT "ReferenceRateImport_checksum_hex" CHECK ("checksum" ~ '^[0-9a-f]{64}$');

-- Price and publication history is append-only.
CREATE FUNCTION "ReferenceRateEvent_append_only"() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'ReferenceRateEvent rows are append-only';
END;
$$;
CREATE TRIGGER "ReferenceRateEvent_no_update_delete"
  BEFORE UPDATE OR DELETE ON "ReferenceRateEvent"
  FOR EACH ROW EXECUTE FUNCTION "ReferenceRateEvent_append_only"();

COMMIT;
