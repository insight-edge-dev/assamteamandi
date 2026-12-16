-- S81: per-account failed sign-in quota (additive; no existing data changes).
CREATE TABLE "AuthAttemptQuota" (
    "bucket" VARCHAR(64) NOT NULL,
    "windowStart" TIMESTAMPTZ(3) NOT NULL,
    "failures" INTEGER NOT NULL,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "AuthAttemptQuota_pkey" PRIMARY KEY ("bucket"),
    CONSTRAINT "AuthAttemptQuota_failures_check" CHECK ("failures" >= 0)
);

CREATE INDEX "AuthAttemptQuota_updatedAt_idx" ON "AuthAttemptQuota"("updatedAt");
