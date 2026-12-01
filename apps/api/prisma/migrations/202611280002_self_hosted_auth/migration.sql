-- CreateTable
CREATE TABLE "SelfHostedUser" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "emailVerified" BOOLEAN NOT NULL DEFAULT false,
    "image" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "phoneE164" VARCHAR(16),
    "phoneVerifiedAt" TIMESTAMPTZ(3),
    "appUserId" UUID,

    CONSTRAINT "SelfHostedUser_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SelfHostedSession" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "userId" TEXT NOT NULL,

    CONSTRAINT "SelfHostedSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SelfHostedAccount" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "accessToken" TEXT,
    "refreshToken" TEXT,
    "idToken" TEXT,
    "accessTokenExpiresAt" TIMESTAMPTZ(3),
    "refreshTokenExpiresAt" TIMESTAMPTZ(3),
    "scope" TEXT,
    "password" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "SelfHostedAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SelfHostedVerification" (
    "id" TEXT NOT NULL,
    "identifier" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "SelfHostedVerification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SelfHostedPhoneChallenge" (
    "userId" TEXT NOT NULL,
    "nonce" TEXT NOT NULL,
    "digest" VARCHAR(64),
    "attempts" INTEGER NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "SelfHostedPhoneChallenge_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "SelfHostedPhoneQuota" (
    "bucket" VARCHAR(64) NOT NULL,
    "windowStart" TIMESTAMPTZ(3) NOT NULL,
    "sentAt" TIMESTAMPTZ(3) NOT NULL,
    "sends" INTEGER NOT NULL,

    CONSTRAINT "SelfHostedPhoneQuota_pkey" PRIMARY KEY ("bucket")
);

-- CreateIndex
CREATE UNIQUE INDEX "SelfHostedUser_email_key" ON "SelfHostedUser"("email");

-- CreateIndex
CREATE UNIQUE INDEX "SelfHostedUser_phoneE164_key" ON "SelfHostedUser"("phoneE164");

-- CreateIndex
CREATE UNIQUE INDEX "SelfHostedUser_appUserId_key" ON "SelfHostedUser"("appUserId");

-- CreateIndex
CREATE UNIQUE INDEX "SelfHostedSession_token_key" ON "SelfHostedSession"("token");

-- CreateIndex
CREATE INDEX "SelfHostedSession_userId_idx" ON "SelfHostedSession"("userId");

-- CreateIndex
CREATE INDEX "SelfHostedSession_expiresAt_idx" ON "SelfHostedSession"("expiresAt");

-- CreateIndex
CREATE INDEX "SelfHostedAccount_userId_idx" ON "SelfHostedAccount"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "SelfHostedAccount_providerId_accountId_key" ON "SelfHostedAccount"("providerId", "accountId");

-- CreateIndex
CREATE UNIQUE INDEX "SelfHostedVerification_identifier_key" ON "SelfHostedVerification"("identifier");

-- CreateIndex
CREATE INDEX "SelfHostedVerification_expiresAt_idx" ON "SelfHostedVerification"("expiresAt");

-- CreateIndex
CREATE INDEX "SelfHostedPhoneQuota_sentAt_idx" ON "SelfHostedPhoneQuota"("sentAt");

-- AddForeignKey
ALTER TABLE "SelfHostedUser" ADD CONSTRAINT "SelfHostedUser_appUserId_fkey" FOREIGN KEY ("appUserId") REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SelfHostedSession" ADD CONSTRAINT "SelfHostedSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "SelfHostedUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SelfHostedAccount" ADD CONSTRAINT "SelfHostedAccount_userId_fkey" FOREIGN KEY ("userId") REFERENCES "SelfHostedUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SelfHostedPhoneChallenge" ADD CONSTRAINT "SelfHostedPhoneChallenge_userId_fkey" FOREIGN KEY ("userId") REFERENCES "SelfHostedUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;

