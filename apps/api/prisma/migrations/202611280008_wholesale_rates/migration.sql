BEGIN;

CREATE TYPE "WholesaleRateStatus" AS ENUM ('DRAFT', 'IN_REVIEW', 'APPROVED', 'ARCHIVED');
CREATE TYPE "WholesaleRateUnit" AS ENUM ('KG', 'TONNE');

CREATE TABLE "WholesaleRate" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  "organizationId" UUID NOT NULL REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "productId" UUID,
  "teaTypeId" UUID NOT NULL REFERENCES "TeaType"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "gradeId" UUID REFERENCES "Grade"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "sku" VARCHAR(80),
  "priceInrPerKg" DECIMAL(14,4),
  "minimumQuantity" DECIMAL(14,3) NOT NULL,
  "minimumUnit" "WholesaleRateUnit" NOT NULL,
  "notes" VARCHAR(1000),
  "validFrom" DATE NOT NULL,
  "validUntil" DATE NOT NULL,
  "lastConfirmedAt" TIMESTAMPTZ(3),
  "status" "WholesaleRateStatus" NOT NULL DEFAULT 'DRAFT',
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "WholesaleRate_productId_organizationId_fkey"
    FOREIGN KEY ("productId", "organizationId") REFERENCES "TeaProduct"("id", "organizationId")
      ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "WholesaleRate_price" CHECK ("priceInrPerKg" IS NULL OR ("priceInrPerKg" >= 0 AND "priceInrPerKg" <> 'NaN'::numeric)),
  CONSTRAINT "WholesaleRate_minimum" CHECK ("minimumQuantity" > 0 AND "minimumQuantity" <> 'NaN'::numeric),
  CONSTRAINT "WholesaleRate_validity" CHECK ("validFrom" <= "validUntil"),
  CONSTRAINT "WholesaleRate_confirmation" CHECK ("status" NOT IN ('IN_REVIEW', 'APPROVED') OR "lastConfirmedAt" IS NOT NULL)
);
CREATE UNIQUE INDEX "WholesaleRate_id_organizationId_key" ON "WholesaleRate"("id", "organizationId");
CREATE INDEX "WholesaleRate_organizationId_createdAt_id_idx" ON "WholesaleRate"("organizationId", "createdAt", "id");
CREATE INDEX "WholesaleRate_productId_organizationId_idx" ON "WholesaleRate"("productId", "organizationId");
CREATE INDEX "WholesaleRate_status_validUntil_idx" ON "WholesaleRate"("status", "validUntil");

COMMIT;
