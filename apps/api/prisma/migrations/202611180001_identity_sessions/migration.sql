-- CreateEnum
CREATE TYPE "AccountStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'DELETION_PENDING');

-- CreateEnum
CREATE TYPE "ProfessionalPurpose" AS ENUM ('SOURCING', 'TRADING', 'EXPORTING', 'RESEARCH', 'OTHER');

-- CreateTable
CREATE TABLE "AppUser" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "issuer" VARCHAR(300) NOT NULL,
    "providerSubject" UUID NOT NULL,
    "fullName" VARCHAR(120) NOT NULL,
    "emailNormalized" VARCHAR(254) NOT NULL,
    "phoneE164" VARCHAR(16) NOT NULL,
    "emailVerifiedAt" TIMESTAMPTZ(3) NOT NULL,
    "phoneVerifiedAt" TIMESTAMPTZ(3) NOT NULL,
    "status" "AccountStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "AppUser_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProfessionalProfile" (
    "userId" UUID NOT NULL,
    "purpose" "ProfessionalPurpose" NOT NULL,
    "companyName" VARCHAR(160),
    "city" VARCHAR(120),
    "completedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ProfessionalProfile_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "WebSession" (
    "sid" VARCHAR(128) NOT NULL,
    "sess" JSON NOT NULL,
    "expire" TIMESTAMP(6) NOT NULL,

    CONSTRAINT "WebSession_pkey" PRIMARY KEY ("sid")
);

-- CreateTable
CREATE TABLE "AuthCredential" (
    "sessionId" VARCHAR(128) NOT NULL,
    "providerSubject" UUID NOT NULL,
    "encryptedTokens" TEXT NOT NULL,
    "accessExpiresAt" TIMESTAMPTZ(3) NOT NULL,
    "authenticatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "AuthCredential_pkey" PRIMARY KEY ("sessionId")
);

-- CreateTable
CREATE TABLE "PhoneVerificationReservation" (
    "issuer" VARCHAR(300) NOT NULL,
    "phoneHash" VARCHAR(64) NOT NULL,
    "providerSubject" UUID NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PhoneVerificationReservation_pkey" PRIMARY KEY ("issuer","phoneHash")
);

-- CreateIndex
CREATE UNIQUE INDEX "AppUser_emailNormalized_key" ON "AppUser"("emailNormalized");

-- CreateIndex
CREATE UNIQUE INDEX "AppUser_issuer_providerSubject_key" ON "AppUser"("issuer", "providerSubject");

-- CreateIndex
CREATE UNIQUE INDEX "AppUser_issuer_phoneE164_key" ON "AppUser"("issuer", "phoneE164");

-- CreateIndex
CREATE INDEX "WebSession_expire_idx" ON "WebSession"("expire");

-- CreateIndex
CREATE INDEX "AuthCredential_expiresAt_idx" ON "AuthCredential"("expiresAt");

-- CreateIndex
CREATE INDEX "PhoneVerificationReservation_expiresAt_idx" ON "PhoneVerificationReservation"("expiresAt");

-- AddForeignKey
ALTER TABLE "ProfessionalProfile" ADD CONSTRAINT "ProfessionalProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "AppUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuthCredential" ADD CONSTRAINT "AuthCredential_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "WebSession"("sid") ON DELETE CASCADE ON UPDATE CASCADE;

-- Application data only. No changes to existing discovery or Supabase auth tables.
ALTER TABLE "AppUser" ADD CONSTRAINT "AppUser_name_valid" CHECK (length(btrim("fullName")) >= 2);
ALTER TABLE "AppUser" ADD CONSTRAINT "AppUser_email_normalized" CHECK ("emailNormalized" = lower(btrim("emailNormalized")) AND position('@' in "emailNormalized") > 1);
ALTER TABLE "AppUser" ADD CONSTRAINT "AppUser_phone_e164" CHECK ("phoneE164" ~ '^\+[1-9][0-9]{1,14}$');
ALTER TABLE "PhoneVerificationReservation" ADD CONSTRAINT "PhoneReservation_expiry_valid" CHECK ("expiresAt" > "createdAt");
ALTER TABLE "PhoneVerificationReservation" ADD CONSTRAINT "PhoneReservation_hash_valid" CHECK ("phoneHash" ~ '^[0-9a-f]{64}$');
ALTER TABLE "AuthCredential" ADD CONSTRAINT "AuthCredential_expiry_valid" CHECK ("expiresAt" > "authenticatedAt");
