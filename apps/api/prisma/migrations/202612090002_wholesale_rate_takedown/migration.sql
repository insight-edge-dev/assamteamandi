-- S81: append-only audit of admin takedowns of published supplier quotes (additive).
CREATE TABLE "WholesaleRateTakedown" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organizationId" UUID NOT NULL,
    "rateId" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "reason" VARCHAR(2000) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WholesaleRateTakedown_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "WholesaleRateTakedown_reason_check" CHECK (length(btrim("reason")) >= 3)
);

CREATE INDEX "WholesaleRateTakedown_rateId_createdAt_idx" ON "WholesaleRateTakedown"("rateId", "createdAt");
CREATE INDEX "WholesaleRateTakedown_organizationId_createdAt_idx" ON "WholesaleRateTakedown"("organizationId", "createdAt");

ALTER TABLE "WholesaleRateTakedown" ADD CONSTRAINT "WholesaleRateTakedown_rateId_organizationId_fkey" FOREIGN KEY ("rateId", "organizationId") REFERENCES "WholesaleRate"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "WholesaleRateTakedown" ADD CONSTRAINT "WholesaleRateTakedown_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
