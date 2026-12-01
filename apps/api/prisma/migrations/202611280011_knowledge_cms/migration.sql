BEGIN;

CREATE TABLE "KnowledgeCategory" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "slug" VARCHAR(100) NOT NULL UNIQUE,
  "name" VARCHAR(100) NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT now(),
  "updatedAt" TIMESTAMPTZ(3) NOT NULL
);

CREATE TABLE "KnowledgeTag" (LIKE "KnowledgeCategory" INCLUDING ALL);

CREATE TABLE "KnowledgeArticle" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "slug" VARCHAR(150) NOT NULL UNIQUE,
  "lockVersion" INTEGER NOT NULL DEFAULT 1 CHECK ("lockVersion" > 0),
  "currentVersion" INTEGER,
  "publishedVersion" INTEGER,
  "publishedAt" TIMESTAMPTZ(3),
  "lastReviewedAt" TIMESTAMPTZ(3),
  "archivedAt" TIMESTAMPTZ(3),
  "archivedById" UUID REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT now(),
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "KnowledgeArticle_publication_consistent" CHECK (
    ("publishedVersion" IS NULL AND "publishedAt" IS NULL AND "lastReviewedAt" IS NULL)
    OR ("publishedVersion" IS NOT NULL AND "publishedAt" IS NOT NULL AND "lastReviewedAt" >= "publishedAt" AND "lastReviewedAt" IS NOT NULL)
  ),
  CONSTRAINT "KnowledgeArticle_archive_consistent" CHECK (
    ("archivedAt" IS NULL) = ("archivedById" IS NULL)
  )
);

CREATE TABLE "KnowledgeRevision" (
  "articleId" UUID NOT NULL REFERENCES "KnowledgeArticle"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "version" INTEGER NOT NULL CHECK ("version" > 0),
  "status" "ReviewStatus" NOT NULL DEFAULT 'DRAFT',
  "title" VARCHAR(180) NOT NULL,
  "summary" VARCHAR(500) NOT NULL,
  "blocks" JSONB NOT NULL CHECK (jsonb_typeof("blocks") = 'array'),
  "sources" JSONB NOT NULL CHECK (jsonb_typeof("sources") = 'array'),
  "categoryId" UUID NOT NULL REFERENCES "KnowledgeCategory"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "coverId" UUID REFERENCES "MediaAsset"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "authorId" UUID NOT NULL REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "contributorIds" UUID[] NOT NULL,
  "submittedById" UUID REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "submittedAt" TIMESTAMPTZ(3),
  "reviewerId" UUID REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "reviewedAt" TIMESTAMPTZ(3),
  "reason" VARCHAR(2000),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT now(),
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  PRIMARY KEY ("articleId", "version"),
  CONSTRAINT "KnowledgeRevision_submission" CHECK (
    ("submittedAt" IS NULL) = ("submittedById" IS NULL)
    AND ("status" NOT IN ('IN_REVIEW','APPROVED','CHANGES_REQUESTED','REJECTED') OR "submittedAt" IS NOT NULL)
  ),
  CONSTRAINT "KnowledgeRevision_decision" CHECK (
    ("status" IN ('APPROVED','CHANGES_REQUESTED','REJECTED')) = ("reviewedAt" IS NOT NULL)
    AND ("reviewedAt" IS NULL) = ("reviewerId" IS NULL)
    AND ("status" NOT IN ('CHANGES_REQUESTED','REJECTED') OR (reason IS NOT NULL AND length(btrim(reason)) > 0))
    AND ("status" <> 'APPROVED' OR (NOT ("reviewerId" = ANY("contributorIds")) AND "reviewerId" <> "submittedById"))
  )
);

ALTER TABLE "KnowledgeArticle" ADD CONSTRAINT "KnowledgeArticle_id_publishedVersion_fkey"
  FOREIGN KEY ("id", "publishedVersion") REFERENCES "KnowledgeRevision"("articleId", "version")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "KnowledgeArticle" ADD CONSTRAINT "KnowledgeArticle_id_currentVersion_fkey"
  FOREIGN KEY ("id", "currentVersion") REFERENCES "KnowledgeRevision"("articleId", "version")
  ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "KnowledgeRevisionTag" (
  "articleId" UUID NOT NULL,
  "version" INTEGER NOT NULL,
  "tagId" UUID NOT NULL REFERENCES "KnowledgeTag"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  PRIMARY KEY ("articleId", "version", "tagId"),
  CONSTRAINT "KnowledgeRevisionTag_articleId_version_fkey" FOREIGN KEY ("articleId", "version")
    REFERENCES "KnowledgeRevision"("articleId", "version") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "KnowledgeArticle_id_publishedVersion_key" ON "KnowledgeArticle"("id", "publishedVersion");
CREATE UNIQUE INDEX "KnowledgeArticle_id_currentVersion_key" ON "KnowledgeArticle"("id", "currentVersion");
CREATE INDEX "KnowledgeArticle_archivedAt_publishedAt_idx" ON "KnowledgeArticle"("archivedAt", "publishedAt");
CREATE INDEX "KnowledgeRevision_categoryId_idx" ON "KnowledgeRevision"("categoryId");
CREATE INDEX "KnowledgeRevisionTag_tagId_idx" ON "KnowledgeRevisionTag"("tagId");
CREATE UNIQUE INDEX "KnowledgeRevision_one_open_idx" ON "KnowledgeRevision"("articleId") WHERE "status" IN ('DRAFT', 'IN_REVIEW');

COMMIT;
