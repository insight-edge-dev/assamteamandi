# Phase 3 S3: private revisions and evidence schema

Status: **S3 database migration and private revision/contact-proposal foundation verified locally** on 26 November 2026. Publication submission, evidence handling and reviewer decisions remain to be built; Phase 3 is in progress.

## Approved decisions and implementation

- D-05 requires private applicable business identity and representative-authority evidence before a real supplier is published. A verification badge needs a separate, stronger decision.
- D-09 keeps the approved company profile and contact destinations live while replacements await review.
- `202611260001_revision_evidence` adds `OrganizationRevision`, `BusinessEvidenceAsset`, `RevisionEvidence` and `ContactChannelProposal`. Existing public rows are not overwritten by pending revisions. Approved contact replacements are encrypted separately; API responses report state without destination values.
- `GET/PUT /v1/studio/organizations/:id/revision` are membership-scoped, versioned private draft endpoints. Next.js provides a noindex revision editor through the same-origin account proxy. OpenAPI and shared TypeScript contracts include the new routes.

## Migration and backup review

- The SQL was inspected before application. It only creates three enums, four tables, indexes, foreign keys and checks. It has no drop, truncate, data update or change to an existing table. `OrganizationRevision` and `ContactChannelProposal` have partial unique indexes for one open proposal per scope. `RevisionEvidence` has composite organization-scoped foreign keys. Evidence size and SHA-256 format checks are present. Taxonomy UUID arrays are validated in the API; they are not individually foreign keyed in this schema.
- The existing project database was `assam_tea_mandi` on `127.0.0.1:5433`; the Compose PostgreSQL service was healthy. Before migration, `pnpm db:check` passed and `pnpm db:status` identified only this pending migration.
- Created a custom-format backup in the project container and copied it to ignored local file `tmp/phase3-s3-before-20261126.dump` (78,265 bytes). `pg_restore -l` read all 168 archive entries. Container and copied-file SHA-256 matched: `feb1db9f5daee6a470b7f6345781ce6af237a44a551289e379600a51bc67e5cb`.
- Restored that archive into the newly created `assam_tea_mandi_s3_restore_verify_20261126` database. All 25 restored table counts and ordered row digests matched the pre-migration snapshot, including 8 organizations, 24 teas and four migration records. Only this temporary verification database was removed afterward. The project database was never restored, reset or reseeded.
- Read-only pre-migration fingerprint: `tmp/phase3-s3-before.json`. It showed 24 existing non-migration tables, 8 organizations, 24 teas, all 8 companies marked demo, and all 24 teas belonging to demo companies.
- The established `pnpm test:integration` harness created a randomly named isolated database, applied all five migrations and passed **45/45 integration tests**. The relevant tests exercise cross-organization access denial, revision ownership, locked review states, private encrypted contact proposals, retention of approved contact destinations and unchanged public company fields.
- After isolated success, `pnpm db:deploy` applied this migration to the existing local project database. `pnpm db:status` now reports the schema up to date; `pnpm db:check` passes. All five migration history rows have `finished_at` set and no rollback. Post-migration fingerprint: `tmp/phase3-s3-after.json`. **All 24 pre-existing non-migration table counts and digests match exactly.** The four new tables are empty, and the project still contains 8 demo companies and 24 demo teas.

## Browser and code checks

- Targeted Playwright run: **20/20 passed** in Chromium and iPhone WebKit. It checks guest rejection and noindex on private Studio routes, the revision editor and contact proposal UI with a clearly synthetic owner fixture, and 320, 360, 375, 390, 430, 768, 1024 and 1440px responsive states. The fixture tests only UI rendering and request shape; actual API authorization is covered by isolated integration tests. No production auth or verification safeguard was bypassed.
- Desktop and mobile synthetic-state screenshots are in `apps/web/test-results/` under `accounts-manufacturer-stud-2dd17--and-pending-contact-states-{chromium,iphone-webkit}/studio-synthetic-{revision,contact-proposal}.png`. They were visually inspected; approved and pending labels are legible, and no contact destination is displayed. These ignored test artifacts are local, not production supplier previews.
- Final checks passed: lint, Prettier formatting, strict monorepo typecheck, **40/40 unit tests**, and production API/contracts/Next.js builds. The browser harness also built the API and web app and used its own isolated database.

## Remaining Phase 3 functionality

- Private evidence upload/storage and safe scanning, publication submission, reviewer correction/approval decisions, verified-badge separation, and production object-storage choice are not implemented by this schema milestone.
- The real owner UI remains untested against a configured live Supabase identity because no production provider or phone service was provisioned. The isolated API tests and synthetic browser fixture do not claim live-provider acceptance.
- Phase 3 remains in progress. No Phase 4 work, production service, SMS delivery, Docker/Windows permission change, database reset or reseed was performed.
