# Phase 3 S4: private business evidence and publication submission

Status: **local S4 vertical slice verified** on 26 November 2026. Phase 3 remains in progress. No public supplier approval or verification badge is granted by submission.

## Implementation

- Owners can upload PDF, JPEG or PNG business identity and representative-authority documents, each at most 10 MiB, through authenticated, CSRF-protected, same-origin Studio routes. The API checks membership and ownership, validates file signatures against the declared MIME type, stores encrypted bytes under opaque keys, and returns metadata only. There is no public document URL or download endpoint. The local encrypted store is enabled only in development/test; production and staging uploads fail closed until private object storage, malware scanning and reviewer access are configured.
- `GET/POST /v1/studio/organizations/:id/evidence` and `POST /v1/studio/organizations/:id/submit` are documented in OpenAPI and generated TypeScript contracts. A private, noindex Studio page provides upload and submission states. The API retains all authorization and publication rules independently of Next.js.
- Submission requires a complete company profile, active region/category/specialization taxonomy, and both evidence categories. Evidence may enter review with `PENDING` scan status; this does **not** authorize approval. A first submission moves the private organization to `IN_REVIEW`. An approved company's revision and contact proposals move to `IN_REVIEW` while approved public profile fields and live contact destinations remain unchanged. Company and tea edits are locked during first publication review.
- Submission does not set `publishedAt`, publish demo companies, mark a business verified, or expose protected contact destinations. Admin review, safe document scanning and verification decisions are separate future work.

## Verification

- Isolated PostgreSQL integration suite: **46/46 passed**. The new case verifies owner-only evidence, cross-organization denial, invalid-file rejection, encrypted disk storage, private metadata responses, required profile/evidence rules, first submission remaining unpublished, review-state locks, approved revision/contact proposal submission, and retention of live approved contact ciphertext.
- Unit suite: **40/40 passed**. Lint, Prettier formatting and strict monorepo typecheck passed. Production API and Next.js builds passed.
- Targeted Chromium/iPhone WebKit browser coverage passed for guest denial/noindex, the private evidence UI, multipart proxy request shape and submission states. The owner UI uses a clearly synthetic fixture; authorization is verified in the real isolated API integration suite. The full browser run passed **73/74** cases initially. An older WebKit contact-intent fixture selected a purpose before its account form was ready, so the fixture was corrected to wait for its save button to enable. That one case then passed in **both engines (2/2)**. All 74 distinct browser cases passed across the full and targeted runs; the entire suite was not repeated after the test-only correction.
- The existing local database at `127.0.0.1:5433` passed `pnpm db:check` and `pnpm db:status` (all five migrations current). A read-only snapshot in `tmp/phase3-s4-after.json` matched the S3 post-migration baseline across **all 29 tables**, with **8 demo companies and 24 teas**. No main-database migration, reset or seed was performed for S4.

## Remaining Phase 3 work

- Production private object storage, malware scanning, evidence retrieval for authorized reviewers, safe retention/deletion, reviewer correction/approval decisions, and separate business verification are not yet implemented. The local evidence store must not be used for production document intake.
- Manufacturer media and brochure management, remaining Studio navigation/states, and live Supabase/provider acceptance remain. Phase 4 and later modules have not begun.
