-- CreateEnum
CREATE TYPE "ContactKind" AS ENUM ('WHATSAPP', 'PHONE', 'EMAIL', 'WEBSITE');

-- CreateTable
CREATE TABLE "ContactChannel" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organizationId" UUID NOT NULL,
    "kind" "ContactKind" NOT NULL,
    "encryptedDestination" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT false,
    "status" "PublicationStatus" NOT NULL DEFAULT 'DRAFT',
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ContactChannel_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContactIntent" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organizationId" UUID NOT NULL,
    "productId" UUID,
    "channelId" UUID NOT NULL,
    "channelUpdatedAt" TIMESTAMPTZ(3) NOT NULL,
    "ownerProofHash" VARCHAR(64),
    "ownerIssuer" VARCHAR(300),
    "ownerSubject" UUID,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "cancelledAt" TIMESTAMPTZ(3),

    CONSTRAINT "ContactIntent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CTAEvent" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "intentId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CTAEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ContactChannel_organizationId_kind_key" ON "ContactChannel"("organizationId", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "ContactChannel_id_organizationId_key" ON "ContactChannel"("id", "organizationId");

-- CreateIndex
CREATE INDEX "ContactIntent_expiresAt_idx" ON "ContactIntent"("expiresAt");

-- CreateIndex
CREATE INDEX "ContactIntent_ownerIssuer_ownerSubject_idx" ON "ContactIntent"("ownerIssuer", "ownerSubject");

-- CreateIndex
CREATE INDEX "ContactIntent_productId_organizationId_idx" ON "ContactIntent"("productId", "organizationId");

-- CreateIndex
CREATE INDEX "ContactIntent_channelId_organizationId_idx" ON "ContactIntent"("channelId", "organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "CTAEvent_intentId_key" ON "CTAEvent"("intentId");

-- CreateIndex
CREATE INDEX "CTAEvent_userId_createdAt_idx" ON "CTAEvent"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "ContactChannel" ADD CONSTRAINT "ContactChannel_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContactIntent" ADD CONSTRAINT "ContactIntent_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContactIntent" ADD CONSTRAINT "ContactIntent_productId_organizationId_fkey" FOREIGN KEY ("productId", "organizationId") REFERENCES "TeaProduct"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContactIntent" ADD CONSTRAINT "ContactIntent_channelId_organizationId_fkey" FOREIGN KEY ("channelId", "organizationId") REFERENCES "ContactChannel"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CTAEvent" ADD CONSTRAINT "CTAEvent_intentId_fkey" FOREIGN KEY ("intentId") REFERENCES "ContactIntent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CTAEvent" ADD CONSTRAINT "CTAEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Owned expiring intents never authorize by UUID alone.
ALTER TABLE "ContactIntent" ADD CONSTRAINT "ContactIntent_owner_valid" CHECK (("ownerProofHash" IS NOT NULL OR "ownerSubject" IS NOT NULL) AND (("ownerIssuer" IS NULL) = ("ownerSubject" IS NULL)));
ALTER TABLE "ContactIntent" ADD CONSTRAINT "ContactIntent_expiry_valid" CHECK ("expiresAt" > "createdAt");
ALTER TABLE "ContactIntent" ADD CONSTRAINT "ContactIntent_proof_valid" CHECK ("ownerProofHash" IS NULL OR "ownerProofHash" ~ '^[0-9a-f]{64}$');
