BEGIN;

ALTER TABLE "ContactIntent"
  ADD COLUMN "rateId" UUID,
  ADD COLUMN "rateUpdatedAt" TIMESTAMPTZ(3),
  ADD CONSTRAINT "ContactIntent_rateId_organizationId_fkey"
    FOREIGN KEY ("rateId", "organizationId") REFERENCES "WholesaleRate"("id", "organizationId")
      ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "ContactIntent_rate_version"
    CHECK (("rateId" IS NULL) = ("rateUpdatedAt" IS NULL));

CREATE INDEX "ContactIntent_rateId_organizationId_idx" ON "ContactIntent"("rateId", "organizationId");
COMMIT;
