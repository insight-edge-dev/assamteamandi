-- Explicit, auditable admin provisioning. No default grant or data rewrite.
CREATE TABLE "AdminAccess" (
  "userId" UUID NOT NULL,
  "grantedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "grantedBy" VARCHAR(120) NOT NULL,
  "reason" VARCHAR(500) NOT NULL,
  "revokedAt" TIMESTAMPTZ(3),
  CONSTRAINT "AdminAccess_pkey" PRIMARY KEY ("userId"),
  CONSTRAINT "AdminAccess_userId_fkey" FOREIGN KEY ("userId") REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "AdminAccess_reason_check" CHECK (length(trim("reason")) >= 10),
  CONSTRAINT "AdminAccess_grantedBy_check" CHECK (length(trim("grantedBy")) >= 3)
);
