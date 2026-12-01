BEGIN;

CREATE TABLE "AdminGrantEvent" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "targetId" UUID NOT NULL REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "action" VARCHAR(16) NOT NULL CHECK ("action" IN ('REVOKED', 'REPROVISIONED')),
  "operator" VARCHAR(120) NOT NULL,
  "databaseActor" VARCHAR(120) NOT NULL,
  "reason" VARCHAR(500) NOT NULL CHECK (length(btrim("reason")) >= 10),
  "occurredAt" TIMESTAMPTZ(3) NOT NULL,
  "previousGrant" JSONB NOT NULL CHECK (jsonb_typeof("previousGrant") = 'object')
);

CREATE INDEX "AdminGrantEvent_targetId_occurredAt_id_idx" ON "AdminGrantEvent"("targetId", "occurredAt", "id");

COMMIT;
