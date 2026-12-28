BEGIN;

-- One row at most, ever: the request for, and then the permanent audit record
-- of, the initial administrator. No code, email address or phone is stored.
CREATE TABLE "InitialAdminGrant" (
  "singleton" BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK ("singleton"),
  "identityId" TEXT NOT NULL,
  "digest" VARCHAR(64),
  "attempts" INTEGER NOT NULL DEFAULT 0 CHECK ("attempts" BETWEEN 0 AND 5),
  "requests" INTEGER NOT NULL DEFAULT 1 CHECK ("requests" BETWEEN 1 AND 5),
  "requestedAt" TIMESTAMPTZ(3) NOT NULL,
  "expiresAt" TIMESTAMPTZ(3) NOT NULL,
  "operator" VARCHAR(120) NOT NULL,
  "databaseActor" VARCHAR(120) NOT NULL,
  "verificationMethod" VARCHAR(40) NOT NULL CHECK ("verificationMethod" = 'EMAIL_CODE_VOICE_READBACK'),
  "reason" VARCHAR(500) NOT NULL CHECK (length(btrim("reason")) >= 10),
  "targetId" UUID UNIQUE REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "completedAt" TIMESTAMPTZ(3),
  CHECK (("completedAt" IS NULL) = ("targetId" IS NULL)),
  CHECK ("completedAt" IS NULL OR "digest" IS NULL)
);

COMMIT;
