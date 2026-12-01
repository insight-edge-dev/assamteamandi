-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "PublicationStatus" AS ENUM ('DRAFT', 'IN_REVIEW', 'APPROVED', 'REJECTED', 'SUSPENDED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "VerificationStatus" AS ENUM ('UNVERIFIED', 'PENDING', 'VERIFIED', 'EXPIRED', 'REVOKED');

-- CreateEnum
CREATE TYPE "MediaVisibility" AS ENUM ('PUBLIC', 'PRIVATE');

-- CreateEnum
CREATE TYPE "MediaStatus" AS ENUM ('DRAFT', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "MediaPurpose" AS ENUM ('LOGO', 'COVER', 'GALLERY', 'BROCHURE');

-- CreateTable
CREATE TABLE "BusinessRole" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "slug" VARCHAR(80) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "BusinessRole_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TeaType" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "slug" VARCHAR(80) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" VARCHAR(1200) NOT NULL DEFAULT '',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "TeaType_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProcessingMethod" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "slug" VARCHAR(80) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ProcessingMethod_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Grade" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "slug" VARCHAR(80) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "Grade_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Region" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "slug" VARCHAR(80) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "countryCode" CHAR(2) NOT NULL,
    "description" VARCHAR(1200) NOT NULL DEFAULT '',
    "parentId" UUID,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "Region_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Organization" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "slug" VARCHAR(100) NOT NULL,
    "publicName" VARCHAR(180) NOT NULL,
    "legalName" VARCHAR(220),
    "description" VARCHAR(6000) NOT NULL,
    "capabilities" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "city" VARCHAR(120) NOT NULL,
    "regionId" UUID NOT NULL,
    "countryCode" CHAR(2) NOT NULL DEFAULT 'IN',
    "status" "PublicationStatus" NOT NULL DEFAULT 'DRAFT',
    "publishedAt" TIMESTAMPTZ(3),
    "verificationStatus" "VerificationStatus" NOT NULL DEFAULT 'UNVERIFIED',
    "verifiedAt" TIMESTAMPTZ(3),
    "verificationExpiresAt" TIMESTAMPTZ(3),
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Organization_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrganizationSlug" (
    "slug" VARCHAR(100) NOT NULL,
    "organizationId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrganizationSlug_pkey" PRIMARY KEY ("slug")
);

-- CreateTable
CREATE TABLE "OrganizationRole" (
    "organizationId" UUID NOT NULL,
    "roleId" UUID NOT NULL,

    CONSTRAINT "OrganizationRole_pkey" PRIMARY KEY ("organizationId","roleId")
);

-- CreateTable
CREATE TABLE "OrganizationTeaType" (
    "organizationId" UUID NOT NULL,
    "teaTypeId" UUID NOT NULL,

    CONSTRAINT "OrganizationTeaType_pkey" PRIMARY KEY ("organizationId","teaTypeId")
);

-- CreateTable
CREATE TABLE "OrganizationProcessingMethod" (
    "organizationId" UUID NOT NULL,
    "processingMethodId" UUID NOT NULL,

    CONSTRAINT "OrganizationProcessingMethod_pkey" PRIMARY KEY ("organizationId","processingMethodId")
);

-- CreateTable
CREATE TABLE "TeaProduct" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organizationId" UUID NOT NULL,
    "slug" VARCHAR(100) NOT NULL,
    "title" VARCHAR(180) NOT NULL,
    "description" VARCHAR(6000) NOT NULL,
    "teaTypeId" UUID NOT NULL,
    "processingMethodId" UUID,
    "gradeId" UUID,
    "originId" UUID NOT NULL,
    "specifications" JSONB NOT NULL DEFAULT '{}',
    "status" "PublicationStatus" NOT NULL DEFAULT 'DRAFT',
    "publishedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "TeaProduct_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TeaProductSlug" (
    "organizationId" UUID NOT NULL,
    "slug" VARCHAR(100) NOT NULL,
    "productId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TeaProductSlug_pkey" PRIMARY KEY ("organizationId","slug")
);

-- CreateTable
CREATE TABLE "MediaAsset" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organizationId" UUID NOT NULL,
    "storageKey" VARCHAR(400) NOT NULL,
    "mimeType" VARCHAR(80) NOT NULL,
    "byteSize" INTEGER NOT NULL,
    "width" INTEGER,
    "height" INTEGER,
    "altText" VARCHAR(300) NOT NULL,
    "license" VARCHAR(200),
    "credit" VARCHAR(200),
    "sourceUrl" VARCHAR(1000),
    "visibility" "MediaVisibility" NOT NULL DEFAULT 'PRIVATE',
    "status" "MediaStatus" NOT NULL DEFAULT 'DRAFT',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MediaAsset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TeaProductMedia" (
    "organizationId" UUID NOT NULL,
    "productId" UUID NOT NULL,
    "mediaAssetId" UUID NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "TeaProductMedia_pkey" PRIMARY KEY ("productId","mediaAssetId")
);

-- CreateTable
CREATE TABLE "OrganizationMedia" (
    "organizationId" UUID NOT NULL,
    "mediaAssetId" UUID NOT NULL,
    "purpose" "MediaPurpose" NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "OrganizationMedia_pkey" PRIMARY KEY ("organizationId","mediaAssetId","purpose")
);

-- CreateIndex
CREATE UNIQUE INDEX "BusinessRole_slug_key" ON "BusinessRole"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "TeaType_slug_key" ON "TeaType"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "ProcessingMethod_slug_key" ON "ProcessingMethod"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "Grade_slug_key" ON "Grade"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "Region_slug_key" ON "Region"("slug");

-- CreateIndex
CREATE INDEX "Region_parentId_idx" ON "Region"("parentId");

-- CreateIndex
CREATE UNIQUE INDEX "Organization_slug_key" ON "Organization"("slug");

-- CreateIndex
CREATE INDEX "Organization_status_isDemo_publishedAt_idx" ON "Organization"("status", "isDemo", "publishedAt");

-- CreateIndex
CREATE INDEX "Organization_regionId_status_idx" ON "Organization"("regionId", "status");

-- CreateIndex
CREATE INDEX "Organization_publicName_id_idx" ON "Organization"("publicName", "id");

-- CreateIndex
CREATE INDEX "OrganizationSlug_organizationId_idx" ON "OrganizationSlug"("organizationId");

-- CreateIndex
CREATE INDEX "OrganizationRole_roleId_organizationId_idx" ON "OrganizationRole"("roleId", "organizationId");

-- CreateIndex
CREATE INDEX "OrganizationTeaType_teaTypeId_organizationId_idx" ON "OrganizationTeaType"("teaTypeId", "organizationId");

-- CreateIndex
CREATE INDEX "OrganizationProcessingMethod_processingMethodId_organizatio_idx" ON "OrganizationProcessingMethod"("processingMethodId", "organizationId");

-- CreateIndex
CREATE INDEX "TeaProduct_status_publishedAt_id_idx" ON "TeaProduct"("status", "publishedAt", "id");

-- CreateIndex
CREATE INDEX "TeaProduct_teaTypeId_gradeId_originId_status_idx" ON "TeaProduct"("teaTypeId", "gradeId", "originId", "status");

-- CreateIndex
CREATE INDEX "TeaProduct_originId_idx" ON "TeaProduct"("originId");

-- CreateIndex
CREATE INDEX "TeaProduct_processingMethodId_idx" ON "TeaProduct"("processingMethodId");

-- CreateIndex
CREATE UNIQUE INDEX "TeaProduct_organizationId_slug_key" ON "TeaProduct"("organizationId", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "TeaProduct_id_organizationId_key" ON "TeaProduct"("id", "organizationId");

-- CreateIndex
CREATE INDEX "TeaProductSlug_productId_organizationId_idx" ON "TeaProductSlug"("productId", "organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "MediaAsset_storageKey_key" ON "MediaAsset"("storageKey");

-- CreateIndex
CREATE INDEX "MediaAsset_organizationId_visibility_status_idx" ON "MediaAsset"("organizationId", "visibility", "status");

-- CreateIndex
CREATE UNIQUE INDEX "MediaAsset_id_organizationId_key" ON "MediaAsset"("id", "organizationId");

-- CreateIndex
CREATE INDEX "TeaProductMedia_mediaAssetId_organizationId_idx" ON "TeaProductMedia"("mediaAssetId", "organizationId");

-- CreateIndex
CREATE INDEX "OrganizationMedia_mediaAssetId_organizationId_idx" ON "OrganizationMedia"("mediaAssetId", "organizationId");

-- AddForeignKey
ALTER TABLE "Region" ADD CONSTRAINT "Region_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Region"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Organization" ADD CONSTRAINT "Organization_regionId_fkey" FOREIGN KEY ("regionId") REFERENCES "Region"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrganizationSlug" ADD CONSTRAINT "OrganizationSlug_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrganizationRole" ADD CONSTRAINT "OrganizationRole_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrganizationRole" ADD CONSTRAINT "OrganizationRole_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "BusinessRole"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrganizationTeaType" ADD CONSTRAINT "OrganizationTeaType_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrganizationTeaType" ADD CONSTRAINT "OrganizationTeaType_teaTypeId_fkey" FOREIGN KEY ("teaTypeId") REFERENCES "TeaType"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrganizationProcessingMethod" ADD CONSTRAINT "OrganizationProcessingMethod_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrganizationProcessingMethod" ADD CONSTRAINT "OrganizationProcessingMethod_processingMethodId_fkey" FOREIGN KEY ("processingMethodId") REFERENCES "ProcessingMethod"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeaProduct" ADD CONSTRAINT "TeaProduct_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeaProduct" ADD CONSTRAINT "TeaProduct_teaTypeId_fkey" FOREIGN KEY ("teaTypeId") REFERENCES "TeaType"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeaProduct" ADD CONSTRAINT "TeaProduct_processingMethodId_fkey" FOREIGN KEY ("processingMethodId") REFERENCES "ProcessingMethod"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeaProduct" ADD CONSTRAINT "TeaProduct_gradeId_fkey" FOREIGN KEY ("gradeId") REFERENCES "Grade"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeaProduct" ADD CONSTRAINT "TeaProduct_originId_fkey" FOREIGN KEY ("originId") REFERENCES "Region"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeaProductSlug" ADD CONSTRAINT "TeaProductSlug_productId_organizationId_fkey" FOREIGN KEY ("productId", "organizationId") REFERENCES "TeaProduct"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MediaAsset" ADD CONSTRAINT "MediaAsset_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeaProductMedia" ADD CONSTRAINT "TeaProductMedia_productId_organizationId_fkey" FOREIGN KEY ("productId", "organizationId") REFERENCES "TeaProduct"("id", "organizationId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeaProductMedia" ADD CONSTRAINT "TeaProductMedia_mediaAssetId_organizationId_fkey" FOREIGN KEY ("mediaAssetId", "organizationId") REFERENCES "MediaAsset"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrganizationMedia" ADD CONSTRAINT "OrganizationMedia_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrganizationMedia" ADD CONSTRAINT "OrganizationMedia_mediaAssetId_organizationId_fkey" FOREIGN KEY ("mediaAssetId", "organizationId") REFERENCES "MediaAsset"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Domain constraints complement Prisma's relation/type validation.
ALTER TABLE "Organization" ADD CONSTRAINT "organization_slug_format" CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
ALTER TABLE "TeaProduct" ADD CONSTRAINT "product_slug_format" CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
ALTER TABLE "Organization" ADD CONSTRAINT "demo_unverified" CHECK (NOT "isDemo" OR "verificationStatus" = 'UNVERIFIED');
ALTER TABLE "Organization" ADD CONSTRAINT "verification_dates" CHECK (("verificationStatus" <> 'VERIFIED' OR "verifiedAt" IS NOT NULL) AND ("verificationExpiresAt" IS NULL OR ("verifiedAt" IS NOT NULL AND "verificationExpiresAt" > "verifiedAt")));
ALTER TABLE "Organization" ADD CONSTRAINT "organization_publication_date" CHECK ("status" <> 'APPROVED' OR "publishedAt" IS NOT NULL);
ALTER TABLE "TeaProduct" ADD CONSTRAINT "product_publication_date" CHECK ("status" <> 'APPROVED' OR "publishedAt" IS NOT NULL);
ALTER TABLE "TeaProduct" ADD CONSTRAINT "specifications_object" CHECK (jsonb_typeof("specifications") = 'object' AND octet_length("specifications"::text) <= 8000);
ALTER TABLE "Region" ADD CONSTRAINT "region_not_own_parent" CHECK ("parentId" IS NULL OR "parentId" <> "id");
ALTER TABLE "Region" ADD CONSTRAINT "region_country_code" CHECK ("countryCode" ~ '^[A-Z]{2}$');
ALTER TABLE "Organization" ADD CONSTRAINT "organization_country_code" CHECK ("countryCode" ~ '^[A-Z]{2}$');
ALTER TABLE "MediaAsset" ADD CONSTRAINT "positive_media_dimensions" CHECK ("byteSize" >= 0 AND ("width" IS NULL OR "width" > 0) AND ("height" IS NULL OR "height" > 0));
ALTER TABLE "MediaAsset" ADD CONSTRAINT "public_media_license" CHECK ("visibility" <> 'PUBLIC' OR "status" <> 'APPROVED' OR ("license" IS NOT NULL AND length(trim("license")) > 0));
ALTER TABLE "TeaProductMedia" ADD CONSTRAINT "product_media_order" CHECK ("sortOrder" >= 0);
ALTER TABLE "OrganizationMedia" ADD CONSTRAINT "organization_media_order" CHECK ("sortOrder" >= 0);

-- Slug registries reserve both current and historical names, preventing reuse
-- by another supplier/product and supporting direct, loop-free redirects.
CREATE FUNCTION reserve_organization_slug() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO "OrganizationSlug" (slug, "organizationId") VALUES (NEW.slug, NEW.id) ON CONFLICT DO NOTHING;
  IF NOT EXISTS (SELECT 1 FROM "OrganizationSlug" WHERE slug = NEW.slug AND "organizationId" = NEW.id) THEN
    RAISE EXCEPTION 'Organization slug is reserved' USING ERRCODE = '23505';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER organization_slug_history AFTER INSERT OR UPDATE OF slug ON "Organization"
FOR EACH ROW EXECUTE FUNCTION reserve_organization_slug();

CREATE FUNCTION reserve_product_slug() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW."organizationId" <> OLD."organizationId" THEN
    RAISE EXCEPTION 'Product organization is immutable' USING ERRCODE = '23514';
  END IF;
  INSERT INTO "TeaProductSlug" ("organizationId", slug, "productId") VALUES (NEW."organizationId", NEW.slug, NEW.id) ON CONFLICT DO NOTHING;
  IF NOT EXISTS (SELECT 1 FROM "TeaProductSlug" WHERE "organizationId" = NEW."organizationId" AND slug = NEW.slug AND "productId" = NEW.id) THEN
    RAISE EXCEPTION 'Product slug is reserved within supplier' USING ERRCODE = '23505';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER product_slug_history AFTER INSERT OR UPDATE OF slug, "organizationId" ON "TeaProduct"
FOR EACH ROW EXECUTE FUNCTION reserve_product_slug();

-- PostgreSQL-native substring search; no separate search service.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX "organization_name_trgm" ON "Organization" USING GIN ("publicName" gin_trgm_ops);
CREATE INDEX "organization_city_trgm" ON "Organization" USING GIN ("city" gin_trgm_ops);
CREATE INDEX "product_title_trgm" ON "TeaProduct" USING GIN ("title" gin_trgm_ops);
