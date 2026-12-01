BEGIN;

CREATE TABLE "CompanyLifecycleEvent" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "organizationId" UUID NOT NULL REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "actorId" UUID NOT NULL REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "previousStatus" "PublicationStatus" NOT NULL,
  "resultingStatus" "PublicationStatus" NOT NULL,
  "reason" VARCHAR(2000) NOT NULL CHECK (length(btrim("reason")) > 0),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT now(),
  CONSTRAINT "CompanyLifecycleEvent_transition" CHECK (
    ("previousStatus" = 'APPROVED' AND "resultingStatus" = 'SUSPENDED')
    OR ("previousStatus" = 'SUSPENDED' AND "resultingStatus" = 'APPROVED')
  )
);

CREATE INDEX "CompanyLifecycleEvent_organizationId_createdAt_id_idx"
  ON "CompanyLifecycleEvent"("organizationId", "createdAt", "id");
CREATE INDEX "ContactIntent_active_company_idx"
  ON "ContactIntent"("organizationId", "expiresAt") WHERE "cancelledAt" IS NULL;

COMMIT;
