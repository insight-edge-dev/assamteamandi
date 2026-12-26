-- S82: secure email-address change and administrator review of account
-- deletion requests. Additive only: no existing row is removed or rewritten
-- beyond the backfill below.

-- CreateEnum
CREATE TYPE "AccountDeletionAction" AS ENUM ('REQUESTED', 'ASSIGNED', 'APPROVED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "EmailChangeStatus" AS ENUM ('PENDING', 'COMPLETED', 'SUPERSEDED', 'CANCELLED');

-- AlterEnum
ALTER TYPE "AccountDeletionStatus" ADD VALUE 'UNDER_REVIEW';
ALTER TYPE "AccountDeletionStatus" ADD VALUE 'APPROVED_PENDING_PROCESSING';
ALTER TYPE "AccountDeletionStatus" ADD VALUE 'REJECTED';

-- AlterEnum
ALTER TYPE "AccountSecurityEventType" ADD VALUE 'EMAIL_CHANGE_REQUESTED';
ALTER TYPE "AccountSecurityEventType" ADD VALUE 'EMAIL_CHANGED';

-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE 'EMAIL_CHANGED';
ALTER TYPE "NotificationType" ADD VALUE 'ACCOUNT_DELETION_UPDATED';

-- AlterTable
ALTER TABLE "AccountDeletionRequest" ADD COLUMN     "assignedAdminId" UUID,
ADD COLUMN     "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateTable
CREATE TABLE "AccountDeletionReviewEvent" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "requestId" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "action" "AccountDeletionAction" NOT NULL,
    "previousStatus" "AccountDeletionStatus",
    "resultingStatus" "AccountDeletionStatus" NOT NULL,
    "reason" VARCHAR(2000),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AccountDeletionReviewEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailChangeRequest" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "userId" UUID NOT NULL,
    "newEmailNormalized" VARCHAR(254) NOT NULL,
    "tokenHash" CHAR(64) NOT NULL,
    "status" "EmailChangeStatus" NOT NULL DEFAULT 'PENDING',
    "requestedSessionId" VARCHAR(200),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "resolvedAt" TIMESTAMPTZ(3),

    CONSTRAINT "EmailChangeRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AccountDeletionReviewEvent_requestId_createdAt_id_idx" ON "AccountDeletionReviewEvent"("requestId", "createdAt", "id");

-- CreateIndex
CREATE UNIQUE INDEX "EmailChangeRequest_tokenHash_key" ON "EmailChangeRequest"("tokenHash");

-- CreateIndex
CREATE INDEX "EmailChangeRequest_userId_createdAt_idx" ON "EmailChangeRequest"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "AccountDeletionRequest_status_requestedAt_id_idx" ON "AccountDeletionRequest"("status", "requestedAt", "id");

-- AddForeignKey
ALTER TABLE "AccountDeletionRequest" ADD CONSTRAINT "AccountDeletionRequest_assignedAdminId_fkey" FOREIGN KEY ("assignedAdminId") REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountDeletionReviewEvent" ADD CONSTRAINT "AccountDeletionReviewEvent_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "AccountDeletionRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountDeletionReviewEvent" ADD CONSTRAINT "AccountDeletionReviewEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailChangeRequest" ADD CONSTRAINT "EmailChangeRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- One pending email change per account; a new request supersedes the old one.
CREATE UNIQUE INDEX "EmailChangeRequest_one_pending" ON "EmailChangeRequest"("userId") WHERE "status" = 'PENDING';

-- Existing requests keep their original time and gain the first history entry.
UPDATE "AccountDeletionRequest" SET "updatedAt" = "requestedAt";
INSERT INTO "AccountDeletionReviewEvent" ("requestId", "actorId", "action", "previousStatus", "resultingStatus", "createdAt")
SELECT "id", "userId", 'REQUESTED', NULL, "status", "requestedAt" FROM "AccountDeletionRequest";
