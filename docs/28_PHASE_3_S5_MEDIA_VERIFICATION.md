# Phase 3 S5: manufacturer media management

Status: **local S5 implementation verified** on 28 November 2026. Phase 3 remains in progress. Cloudinary credentials were not supplied, so no live Cloudinary upload or delivery is claimed.

## Delivered

- The owner-approved architecture now records `assammandi.com` for the existing marketplace and a separate future `admin.assammandi.com` app. `apps/admin` was not created. Both frontends will use the independent NestJS API; platform admin provisioning, sessions and RBAC remain separate from buyer/manufacturer permissions.
- Cloudinary is the chosen production media provider. The official `cloudinary@2.11.0` Node SDK is pinned. The adapter requests authenticated, non-overwriting uploads under generated company/product namespaces; no provider URL, key or secret is returned to the client. The API reads private media only after membership checks and public media only after publication checks. Local development/test uses encrypted, non-static files. Production/staging without Cloudinary credentials fail closed.
- The additive `202611260002_media_lifecycle` migration adds provider identifiers, resource/delivery types, category, filename, SHA-256, uploader, replacement relationship, removal request, timestamps, primary product image and review status. Composite organization-scoped replacement and uploader foreign keys, pending-private and metadata checks, and a partial unique open-replacement index were added. Existing demo artwork remains unchanged.
- Studio supports logo, cover, gallery, product photograph and brochure upload, private preview, draft removal, approved removal request, approved-asset replacement, draft ordering, primary draft product image and publication status. Uploads check file bytes against declared MIME type, image dimensions, size, rights text, product ownership and membership. Rate limiting and single-file multipart limits apply. Submission moves draft media into review without publishing it. Approved assets stay live while replacements or removals await authorized review.
- PDF brochure intake and delivery stay disabled outside local development/test until scanning and document controls are verified. S4 business evidence remains on its existing fail-closed path; no private evidence is exposed through marketing media routes.

## Database preservation

- Before migration, `pnpm db:check` passed and `pnpm db:status` identified only S5 as pending. The read-only snapshot `tmp/phase3-s5-before.json` matched the S4 baseline across all **29 tables**: 8 demo companies, 24 teas and 8 demo media assets.
- The reviewed SQL only adds enums, columns, indexes, foreign keys and checks; it has no drop, truncate, row update or row delete. It passed in the disposable integration database before touching the project database.
- The project backup `tmp/phase3-s5-before-20261128.dump` is a 96,047-byte custom-format archive. Container and copied-file SHA-256 matched: `cad9d9762323829c5e9c6d48c79a232773a0eeb838bb979c3168203e0d3e4f8d`. `pg_restore -l` read the archive, and a full restore into a separate temporary database succeeded. The restore contained 8 organizations, 24 teas, 29 tables and five prior migration records. Only that temporary verification database was removed.
- `pnpm db:deploy` applied S5 to the existing local database at `127.0.0.1:5433`. `pnpm db:status` now reports six migrations current and `pnpm db:check` passes. In `tmp/phase3-s5-after.json`, 27 of 29 complete table digests stayed identical; the migration-history row and `MediaAsset` changed because new columns were added. The digest of **all original MediaAsset columns** still matches its pre-migration value (`25596a5e6ba3a962c1b6bfe32d832d28`). Counts remain 8 demo companies and 24 teas. No reset or seed occurred on the project database.

## Checks and limits

- Isolated integration suite passed **47/47** after the final media case was strengthened to assert cross-organization denial, invalid-file rejection, product ownership, encrypted local bytes, owner preview, draft ordering/removal, approved public delivery, pending-media denial and approved-asset retention. The full isolated suite passed both before and after the project migration.
- Offline Cloudinary contract tests passed **3/3** with SDK calls mocked. They verify missing credentials fail closed, authenticated/non-overwriting upload options, signed server-side reads, authenticated deletion and unsafe URL rejection. This is **not** live provider verification.
- The synthetic Studio media browser flow passed in Chromium and iPhone WebKit (**2/2**), covering upload, replacement, approved removal request, real fixture preview and zero overflow at 320, 360, 375, 390, 430, 768, 1024 and 1440px. Synthetic screenshots are under ignored `apps/web/test-results/`. Real API authorization is covered by integration tests, not by the browser fixture.
- Final checks passed: Prisma validation, OpenAPI/TypeScript contract regeneration, lint, Prettier formatting, strict monorepo typecheck, **43/43 unit tests**, **47/47 isolated integration tests**, and production API/contracts/Next.js builds. No production service or domain was configured.

## Remaining work

- A configured Cloudinary account must be tested before production media intake. PDF malware scanning, reviewer retrieval/approval, safe retention and durable cleanup reconciliation are still required. Uploads attempt immediate provider cleanup when the database transaction fails, but a lost provider acknowledgment or failed cleanup cannot be proven orphan-free without reconciliation. The current API never lets a manufacturer approve media. Phase 4 will implement admin review; production document delivery remains closed until its controls are verified.
- Real Supabase/provider acceptance, admin app, wholesale rates, Knowledge Hub and a later dedicated visual overhaul remain outside S5.
