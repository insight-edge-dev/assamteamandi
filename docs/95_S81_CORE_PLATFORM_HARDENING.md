# S81 Core Platform Hardening and Production Foundations

Date: 16 December 2026. Branch `s81/core-platform-hardening`. Starting commit `8b6c41d` (S80); final commit: the single S81 commit on this branch directly after it. Local commit only: nothing was pushed or deployed, and no DNS was changed. The S79 Vercel presentation and its worktree were not touched.

Status labels used below:

- **Verified locally**: automated tests against the disposable PostgreSQL database and browser tests passed.
- **Mock-verified**: behaviour proven with test doubles only; the real provider was not contacted.
- **Not verified**: needs credentials, a provider contract, hosting or an owner decision.

Nothing in this phase is production-verified.

## 1. What changed

### Identity (S80 P0-AUTH-01, P0-AUTH-02)

- Better Auth is the only marketplace identity provider. The Supabase provider, JWT verifier, identity service, proof script and dependencies were removed. `MARKETPLACE_AUTH_PROVIDER` may be empty or `better-auth`; anything else stops the API with a named-variable error.
- Existing application users, company ownership and admin grants are unchanged. A legacy account is attached to its Better Auth identity only through the confirmed `auth:link-existing` command.
- **Native (Flutter) contract.** `POST /v1/auth/token` issues a bearer token for a verified account; `POST /v1/auth/token/revoke` ends that device session, including for restricted accounts. Native session ids carry their own prefix and are accepted only as bearer credentials; web relay sessions cannot be replayed as bearer tokens. A request with both a session cookie and a bearer token is refused.
- Security fixes from the checkpoint 1 Codex review:
  - a password reset that commits during a sign-in now invalidates the new session;
  - using one reset link consumes every outstanding link;
  - a second sign-up for a pending, unverified email sends the inbox owner a reset link, so the first registrant cannot keep a password on someone else's address;
  - per-account failed sign-in quota (10 per 15 minutes across web and native, keyed by an HMAC of the email, unknown emails counted the same way). An attempt is reserved atomically before the password is checked, so concurrent attempts cannot exceed it (checkpoint 2 finding; 30 parallel wrong passwords now yield exactly 10 checks);
  - cookie parsing matches the session middleware (whitespace before `=`);
  - restricted accounts can revoke their own native session.
- Phone input accepts Indian numbers with or without `+91`, `0091`, `91` or a leading `0`; other countries need `+` and the country code.

### Account email and SMS (S80 P0-AUTH-02, P0-AUTH-03)

- SMTP delivery for verification and reset links (`smtp-email.ts`). Settings come from the environment: port 465 with implicit TLS or 587 with required STARTTLS, certificate verification on, TLS 1.2 minimum, connection/greeting/socket timeouts, placeholder secrets refused, sender address on the verified domain. Links put the one-time token in the URL fragment (`/account/<purpose>#token=`). Sending happens after the response, so timing does not reveal whether an address exists; failures are logged as `{event, purpose}` only.
- A production build (`NODE_ENV=production`) must state `DEPLOYMENT_ENV`; otherwise the API does not start, because without it the production delivery checks would silently not apply (checkpoint 3 finding).
- With `DEPLOYMENT_ENV=production` the API requires `AUTH_EMAIL_DELIVERY=smtp` and complete SMTP settings, refuses staging switches, and otherwise stops at start-up, listing variable names only. **Mock-verified; live delivery not verified** (no credentials were used and no email was sent).
- SMS: production phone verification stays unavailable until a reviewed provider is configured. The JSK adapter's contract is still `null`; setting `SMS_DELIVERY_PROVIDER=jsk` in production stops the API. Nothing was invented. Needed from the owner/provider:
  - API endpoint and request format;
  - authentication header or parameter;
  - success and failure response codes, with a real response sample;
  - DLT entity ID;
  - approved OTP template ID and its exact registered text;
  - sender ID (header);
  - an authorised test handset.

### Private evidence and public media (S80 P0-EVD-01, P1-MED-01)

- The malware scanner counts as ready only if it accepts a benign sample and rejects the EICAR test sample, so an always-accept scanner can no longer pass the readiness check. A "clean" verdict on an upload also counts only from a scanner that currently passes that probe; otherwise the file stays quarantined as `PENDING` (checkpoint 3 finding). Production evidence handling remains fail-closed: the storage vendor is decision **D-16 (Open)**. Recommended default: an S3-compatible private bucket in an India region with server-side encryption and short-lived signed reviewer URLs.
- Public JPEG and PNG uploads are rewritten without metadata before storage, hashing and scanning. JPEG keeps only rendering segments (JFIF, ICC profile, Adobe) and a minimal EXIF block holding the orientation; PNG keeps rendering chunks only (drops `eXIf`, `tEXt`, `zTXt`, `iTXt`, `tIME`). JFIF is rebuilt without its embedded thumbnail, JFXX thumbnails are dropped, and only a standard 12-byte Adobe segment is kept. PNGs must start with `IHDR`, contain image data and pass chunk CRCs; unknown critical chunks are refused and animation chunks are dropped (the static image remains). ICC colour profiles are kept for colour fidelity; their description text is the one residual free-text field. JPEG vendor trailers after the image are cut rather than rejected. A damaged image returns 422 `INVALID_MEDIA_FILE`.
- Images stored before S81 are stripped again every time they are served; one that cannot be parsed is withheld (404, logged with its asset id only). The local demo database holds no stored raster images (8 demo SVG placeholders only), so nothing is withheld today. Verified independently with sharp on synthetic GPS-tagged fixtures: JPEG EXIF 406 → 32 bytes (orientation 6 kept, no GPS, identical pixels); PNG EXIF 400 → 0 bytes (identical pixels).

### Rates (S80 P1-DB-01, P1-RATE-01, P1-RATE-03, P1-MOD-01)

- The development reference-rate snapshot was deleted. The homepage rates section and `/rates` board remain, with a professional empty state when nothing is current. No third-party prices were imported.
- CSV import size: the import route alone accepts a 2 MB JSON body, so CSVs up to the 300,000-character DTO limit (including multi-byte text) reach validation; 300,001 characters gets a 422. Every other route keeps the 100 KB default, and an oversized body now returns 413 `PAYLOAD_TOO_LARGE`, with malformed JSON returning 400, instead of a 500.
- Administrators can take down a published supplier quote (`POST /v1/admin/rate-reviews/rates/{id}/takedown`) with a required reason and explicit confirmation. The quote is archived, any correction awaiting review is withdrawn in the same transaction (checkpoint 2 finding), and an append-only `WholesaleRateTakedown` row records actor, company and reason. Owner disable of a single contact channel (the other half of P1-MOD-01) is not done.

### Reliability findings (Codex), each reproduced with a failing test first

| Finding                                  | Reproduction                                                                                            | Fix                                                                                                                                                                                                                                          |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P1-STU-06 classification race            | A concurrent transaction moved the company to review; the classification save still returned 200        | Row lock (`FOR UPDATE`) plus a conditional update; the save now returns 409 `PUBLICATION_LOCKED`                                                                                                                                             |
| P1-CON-02 cross-tab contact continuation | Two tabs selecting different suppliers: sign-in resumed only the newest selection                       | The session keeps up to 10 selected intents; all bind to the account at sign-in; each tab remembers its own selection (sessionStorage, UUID-checked, only if the server still lists it)                                                      |
| P1-OPS-05 expired session retention      | Store pruning is disabled and nothing else deletes expired rows (36 expired web sessions found locally) | `pnpm --filter @assam/api auth:prune-expired -- --dry-run` / `--confirm=PRUNE_EXPIRED_AUTH`; no scheduler added (run from the host scheduler, daily)                                                                                         |
| P1-CNT-02 Knowledge Hub byline           | The public article had no author                                                                        | Owner decision: platform-authored articles show "By Assam Tea Mandi Editorial Team" (API `author: {name, kind: EDITORIAL_TEAM}`, JSON-LD `Organization`). The stored revision author, reviewer and history are unchanged and never published |
| DEF-03 integration timeouts              | Hooks do real scrypt sign-ups and Nest bootstrap; Jest's 5 s default was exceeded on a loaded machine   | Integration `testTimeout` 30 s (covers hooks). Order-dependent failures found while running suites together were fixed (see below)                                                                                                           |

Test-isolation problems found and fixed while running suites together:

- Route throttles (per-minute, in memory) made later tests in a suite hit 429. Suites now reset the in-process throttle window through the storage service's own sweep (`test/support/route-throttles.ts`).
- Since all marketplace users share one issuer, the auth suite's cleanup deleted other suites' data. Cleanup is now scoped to users created after the suite started (database clock).
- The new burst-lockout test first reused another fixture's phone number; it now has its own.
- Admin media tests uploaded a 28-byte PNG stub that the new metadata stripper correctly rejects; they now use valid synthetic PNGs (`test/support/synthetic-png.ts`), as does the company lifecycle suite, whose directly-stored stub is now correctly withheld when served.
- Browser: opening a second email link in the same tab changes only the URL fragment, so the page kept the earlier "link invalid" error. A new link now clears it (a real user pasting a fresh link hit the same). The two new tab-continuation tests gained the same readiness waits as the original continuation test (they clicked too early on WebKit).

### Platform

- **Production taxonomy bootstrap** (S80 P0-TAX-01): `pnpm --filter @assam/api db:bootstrap-taxonomy -- --dry-run` / `--confirm=BOOTSTRAP_TAXONOMY`. It only creates missing classifications in one serializable transaction and creates no suppliers, teas, users or rates.
- **Official domains** are centralised in `packages/config/domains.cjs`. With `DEPLOYMENT_ENV=production` the API checks `WEB_BASE_URL`, `API_BASE_URL` and `ADMIN_BASE_URL`; web checks `WEB_BASE_URL` and `NEXT_PUBLIC_API_BASE_URL`; admin checks `ADMIN_BASE_URL`. A production build (`NODE_ENV=production`) of any of the three must also name its stage, so the checks cannot be skipped by omission. Other stages stay free. The admin "Go to marketplace" links use the shared constant.
- `.env.example` was rebuilt from the variables the code actually reads, grouped by surface. Removed: the Supabase keys, the `supabase` provider default, and unused Twilio/generic SMS/redirect placeholders. Added: `AUTH_EMAIL_DELIVERY`, `AUTH_SMTP_FROM_NAME`, evidence and media folders. Owner-supplied JSK values were kept and marked unverified.
- CI lint/format: vendored `.agents/` and `design/` are excluded rather than reformatted; `packages/config/ui-theme.css` was formatted (S80 P0-OPS-02).

## 2. Database

Migrations applied to the local development database `assam_tea_mandi` (port 5433). Each was backed up first, rehearsed on a restored copy, then applied, with row-count/checksum fingerprints of every table taken before and after:

| Migration                              | Kind                              | Result                                                            |
| -------------------------------------- | --------------------------------- | ----------------------------------------------------------------- |
| `202612050001_reference_rates`         | additive                          | Applied 9 Dec (backup `assam_tea_mandi_20261209T081056Z.dump`)    |
| `202612090001_auth_attempt_quota`      | additive (new table)              | Applied 16 Dec; existing tables byte-identical; matches rehearsal |
| `202612090002_wholesale_rate_takedown` | additive (new table, FKs, checks) | Applied 16 Dec (backup `assam_tea_mandi_20261216T072308Z.dump`)   |

The local demo database used by the review stack (`assam_tea_mandi_s61b_*`) received the same two migrations on 16 December after its own backup; its existing tables are byte-identical before and after.

The rehearsal database was dropped afterwards. Nothing was reset or reseeded, and the PostgreSQL service on port 5432 was not touched. Backups and fingerprints are in the ignored `tmp/s81/`.

## 3. Verification

All results below are from 16 December 2026 on the final code, locally (Windows, PostgreSQL 17 in the project container on 5433). Integration, browser and acceptance suites each use their own disposable database, created and dropped by the runner.

**CI-equivalent run** (every step of `.github/workflows/ci.yml`, in order):

| Step                                                | Result                                                                                                                                                                               |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `format:check`                                      | Pass (one unformatted test file found by the run, formatted, rechecked)                                                                                                              |
| `lint`                                              | Pass, 0 warnings                                                                                                                                                                     |
| `contracts:check`                                   | Pass (OpenAPI and generated client match)                                                                                                                                            |
| `typecheck` (all packages)                          | Pass                                                                                                                                                                                 |
| `db:validate`, `db:deploy`, `db:check`, `db:status` | Pass on a fresh disposable database: all 22 migrations apply from empty; schema up to date (first attempt failed on a local runner bug that left the URL empty; nothing was touched) |
| `test:unit`                                         | 137/137 (13 suites)                                                                                                                                                                  |
| `test:integration`                                  | 118/118 (14 suites), in one run, no timeouts                                                                                                                                         |
| `build` (all apps)                                  | Pass                                                                                                                                                                                 |
| `test:web` (Chromium + iPhone WebKit)               | API group 108/108; fixture group 17 passed, 3 skipped by design (final run after the layout fix below)                                                                               |

**Outside CI:**

| Suite                         | Result                                                                   |
| ----------------------------- | ------------------------------------------------------------------------ |
| Admin build + browser suite   | 22 passed, 2 skipped by design (Chromium + WebKit)                       |
| Acceptance journey (15 steps) | 3/3 on Chromium and 3/3 on iPhone WebKit                                 |
| Integration repeat runs       | 118/118 on three further full runs; admin suite 8/8 on six isolated runs |

**15-step journey** (`apps/web/acceptance/journey.spec.ts`, real API, real browser, disposable database, synthetic identities):

| #     | Step                                                                 | Where verified                                                                                       |
| ----- | -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| 1–4   | Register, email and phone verification, sign in                      | Journey test 1 and gate 3 (local delivery harness; no real email or SMS)                             |
| 5–7   | Discover supplier, purpose collection, access enforced               | Journey test 1 and gate 3 (purpose gate, guest refusal, eligibility, withdrawn tea, expired session) |
| 8–9   | Manufacturer revision, evidence and profile submission               | Journey test 1                                                                                       |
| 10–12 | Admin review, publication separate from verification, public content | Journey test 1 (audited grant, independent reviewer)                                                 |
| 13    | Admin creates and publishes a controlled reference rate              | Journey test 3 (new in S81): through the Admin UI; stored row checked                                |
| 14    | Homepage and `/rates` show the same stored rate                      | Journey test 3: same lot and price on both                                                           |
| 15    | Unpublishing or expiry removes it                                    | Journey test 3: archive removes from both; expiry removes from both and lists it as expired          |

**Visual regression.** Before (`tmp/s80/screenshots`, S80 commit) and after (`tmp/s81/screenshots`) on desktop (1440 px, Chromium) and mobile (390 px, iPhone WebKit): homepage, supplier directory, tea catalog, wholesale rates, buyer login and registration, buyer account, Manufacturer Studio list and overview, Admin dashboard, review queue, rate management and supplier rate reviews. All 13 pages on both sizes: no horizontal overflow, no broken images, one `h1`, no development-only text. The comparison found one regression introduced in S81: the longer homepage empty-rates notice squeezed the section heading to one word per line on desktop. It was fixed (notice width capped), reproduced first (4 lines at 1024–1920 px) and is now guarded by a browser test (heading at most 2 lines at 1440 px). After the fix every page except the homepage has the same height as before; the homepage differs only by the rate notice text. Branding, photography, illustrations and supplier logos are unchanged.

**Database preservation.** Development database `assam_tea_mandi`: every table matches its post-migration fingerprint exactly; against the pre-S81 baseline, all original tables are byte-identical and only the new empty tables and migration rows differ. The local demo database used by the review stack lacked the two S81 migrations; it was backed up (`tmp/s81/backups/assam_tea_mandi_s61b_*_20261216T084437Z.dump`, verified readable), migrated, and fingerprinted before and after: all existing tables identical, only the two new empty tables and two migration rows added. Leftover disposable test databases from an interrupted run were dropped (only `assam_tea_mandi_test_*`). Port 5432 was never used.

**Unresolved reliability observation.** One of nine full integration runs during final verification reported 2 failures in `admin-auth.integration-spec.ts`; the failure output was not captured. It did not reproduce in three further full runs, six isolated runs or the final CI-equivalent run. A per-test throttle reset was added to that suite as isolation hygiene, but the cause is not established, so it stays open.

## 4. Codex reviews

Codex reviewed four checkpoints read-only. Every finding was checked against the code before acting; the fixes were each reproduced with a failing test first.

**Checkpoint 1, authentication.** No critical or high findings. Fixed: M1 reset during sign-in, M2 outstanding reset links, M3 pre-registration takeover, M4 per-account rate limit, L5 cookie parsing, L6 restricted native revoke. L7 (HTTPS-only legacy issuer in the linker) is documented, not changed.

**Checkpoint 2, database and migrations.** Migrations, retention predicates, takedown validation, classification locking and the throttle reset had no issues.

| Severity | Finding                                                                | Outcome                                                                                      |
| -------- | ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| High     | Concurrent sign-ins could exceed the 10-attempt limit                  | Fixed: atomic reservation before verification (burst test: 30 → exactly 10 checks)           |
| Medium   | In-flight failures could recreate the quota after a password reset     | Fixed by the same change: failures no longer write after verification                        |
| Medium   | Takedown left a pending correction `IN_REVIEW`                         | Fixed: withdrawn in the takedown transaction                                                 |
| Medium   | Auth suite teardown selected other suites' identities by email domain  | Fixed: scoped by database-clock creation time; contact rows documented as safe while in band |
| Low      | Grant revoked and re-provisioned between session check and transaction | Open (needs both inside one request); recorded below                                         |
| Low      | Operator script errors could include the database user                 | Fixed: Prisma error codes or guard messages only (checked against an unreachable database)   |
| Low      | Retention test did not cover phone challenges                          | Fixed: expired and live challenges asserted                                                  |

**Checkpoint 3, email, SMS, evidence and media.** No issues in the SMS/DLT gate (nothing invented, fails closed), phone normalisation, the exception filter or the email paths (no secret logging, no header injection, no open redirect, tokens in the fragment).

| Severity | Finding                                                                                    | Outcome                                                                                                           |
| -------- | ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| High     | `NODE_ENV=production` without `DEPLOYMENT_ENV` skipped every production delivery check     | Fixed: the stage is required                                                                                      |
| High     | Images approved before S81 were served with their stored metadata                          | Fixed: stripped on every serve; unparseable ones withheld                                                         |
| Medium   | Wrong SMTP password or unreachable host passes start-up; sends then fail in the background | Open: recommend an authenticated, time-bounded SMTP check at deploy (needs credentials)                           |
| Medium   | Recovery request timing differs slightly for existing and unknown accounts (unmeasured)    | Open: recommend queueing before the account lookup                                                                |
| Medium   | Staging uploads trusted an always-accept scanner's verdict                                 | Fixed: verdict counts only from a scanner passing the EICAR probe                                                 |
| Medium   | JFIF thumbnails, non-standard APP14 and unknown critical PNG chunks were copied            | Fixed (ICC kept by design)                                                                                        |
| Medium   | PNG without image data accepted; no animation budget                                       | Fixed: structure and CRC validated; animation chunks dropped                                                      |
| Low      | JPEG trailers rejected; fill bytes between progressive scans misread                       | Trailers fixed and tested. Fill-byte and early end-marker handling hardened but untested (no progressive fixture) |
| Low      | Stored staging evidence has no retention purge                                             | Open (pre-S81; part of D-16 storage work)                                                                         |
| Low      | Evidence download audit events lack the evidence id                                        | Open (pre-S81)                                                                                                    |

**Checkpoint 4, final (whole branch).** No critical findings. Codex confirmed: no cross-tenant access, no logging of credentials, OTPs or tokens, no invented SMS contract details, and no cart, checkout or payment paths.

| Severity | Finding                                                                                            | Outcome                                                                                                                                                                 |
| -------- | -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| High     | Knowledge Hub cover images were served from storage without the metadata strip                     | Fixed: covers go through the same serve-time strip; reproduced with a GPS-tagged PNG cover (served cover contained `eXIf`), now stripped                                |
| Medium   | A failure after the attempt reservation (for example a session error) still spent the attempt      | Fixed: the reservation is returned unless the password itself was rejected; reproduced (12 failing session lookups locked the account), now passes                      |
| Medium   | Marketplace web and Admin skipped origin pinning when `NODE_ENV=production` lacked a stage         | Fixed: web and Admin now require `DEPLOYMENT_ENV` in production builds, like the API (CI and the test harnesses already set it)                                         |
| Medium   | The first registration's verification link also activates the password that registrant chose       | Open: the inbox owner must click the link, so this needs inbox access; recommend binding verification to a password chosen (or reset) at verification time              |
| Medium   | Scanner readiness is cached for 30 s per path, so a scanner replaced within that window is trusted | Open: bounded to 30 s and the replacement still has to return verdicts; recommend keying the cache on the scanner binary's identity                                     |
| Medium   | The byline published the editor's account name                                                     | Resolved by owner decision: the public byline is the editorial team; the editor's name stays internal (test asserts the name is absent and the stored author unchanged) |
| Medium   | Two contact selections saved at the same moment in one session can drop one                        | Open: the later write wins on the session row; recommend a row lock or an append table for intents                                                                      |
| Low      | An empty image-data chunk passes PNG structure validation                                          | Open: the image still has to decode in the browser; recommend a minimum IDAT length                                                                                     |
| Low      | A slow earlier email-link request can restore the "link invalid" message after a new link          | Open: recommend ignoring responses for a token that is no longer current                                                                                                |
| Low      | Grant revoked and re-provisioned between session check and takedown transaction                    | Open (same as checkpoint 2)                                                                                                                                             |

## 5. Still open

- D-16 private evidence storage vendor (Open). Production evidence, and therefore real supplier publication, stays closed until it is decided and wired.
- SMS provider contract (see the list in section 1); production phone verification is unavailable until then.
- Live SMTP delivery: needs approved credentials and explicit test authorization.
- D-11 and D-12 (supplier price publishing and expiry) remain Open; supplier rates stay staging-only.
- Owner disable of a single contact channel (rest of P1-MOD-01).
- Hosting, managed PostgreSQL and a scheduler for `auth:prune-expired` (deferred with hosting).
- Open review items listed under section 4 (SMTP readiness probe, recovery timing, evidence retention purge, download audit id, grant re-provision race, verification-link password binding, scanner readiness cache, concurrent contact selections, empty PNG image data, stale email-link response).
- Later phase (owner direction): configurable public author names, author profiles, guest contributors and expert reviewers in Admin.
- Codex auth review L7: the legacy-account linker requires an HTTPS legacy issuer, so a loopback HTTP issuer from local Supabase experiments cannot be linked. This is documented rather than changed; production issuers are HTTPS.

## 6. Files changed

- **API identity:** `src/auth/*` (guards, controller, DTOs, provider, sessions, identity policy, module), `src/auth/self-hosted/*` (marketplace auth with the attempt quota, SMTP delivery, live-delivery gates); removed `supabase.provider.ts`, `jwt-verifier.ts`, `auth-identity.service.ts` and the Supabase proof script. New `src/auth/auth-retention.ts` and `scripts/prune-auth-state.ts`.
- **API media and evidence:** new `src/studio/image-metadata.ts`; `media.validation.ts`, `media.storage.ts`, `studio-media.service.ts`, `private-evidence.store.ts`, `discovery/media.controller.ts`, `discovery/public-knowledge.*`.
- **API rates and admin:** `rates/reference-rate.*` (snapshot removed), `admin/rate-review.*`, `admin/admin.controller.ts`, `common/configure-app.ts`, `common/http-exception.filter.ts`.
- **API other:** `studio/studio.service.ts` (classification lock), `contact/*` (multiple intents), `config/environment.ts`, `main.ts`, `prisma/schema.prisma`, two migrations, `prisma/taxonomy.ts`, `scripts/bootstrap-taxonomy.ts`, `scripts/link-auth-account.ts`, `prisma/demo.ts`.
- **Web:** `src/env.ts`, `lib/account-api.ts`, `components/account-forms.tsx`, `components/contact-actions.tsx`, `components/ds/account-dashboard.tsx`, `components/rates/reference-board.tsx`, `app/learn/[slug]/page.tsx`, account relay route.
- **Admin:** `next.config.ts`, login and unauthorized pages, reference-rate actions.
- **Shared:** `packages/config/domains.cjs` (+ types), regenerated `packages/contracts`, `.env.example`, `.prettierignore`, `eslint.config.mjs`, `README.md`.
- **Tests:** new suites for SMTP delivery, image metadata, auth retention, taxonomy bootstrap and web environment; extended auth, rates, reference-rate, knowledge, admin, lifecycle, scanner and environment suites; browser two-tab continuation, byline and the acceptance journey's reference-rate steps (13–15).

## 7. Operator commands

- Taxonomy: `pnpm --filter @assam/api db:bootstrap-taxonomy -- --dry-run`, then `-- --confirm=BOOTSTRAP_TAXONOMY`. Creates only missing classifications; safe to re-run.
- Expired auth state: `pnpm --filter @assam/api auth:prune-expired -- --dry-run`, then `-- --confirm=PRUNE_EXPIRED_AUTH`. Run daily from the host scheduler once hosting exists.
- Legacy account link: `auth:link-existing` (explicit confirmation; never automatic).

## 8. Status by area

| Area                | Status                                                                                                       |
| ------------------- | ------------------------------------------------------------------------------------------------------------ |
| Better Auth         | Sole provider; verified locally (integration, browser, acceptance). Native token contract defined and tested |
| SMTP                | Implemented; mock-verified only. Live delivery not verified (no credentials used, no email sent)             |
| SMS / DLT           | Configuration gate only; fails closed in production. Not verified: provider contract and DLT details needed  |
| Private evidence    | Scanner probe, quarantine, fail-closed production path verified locally. Production storage blocked on D-16  |
| Public media        | Metadata stripped on upload and on serve; verified locally with GPS-tagged JPEG and PNG fixtures             |
| Rate snapshot       | Removed; empty states verified in browser tests                                                              |
| CSV import limits   | Boundary tests (300,000 accepted, 300,001 refused, oversize 413) pass                                        |
| Quote takedown      | Implemented with reason, confirmation and audit; verified locally                                            |
| Environment/domains | Per-surface validation and production origin pinning verified by unit tests; no deployment exercised         |

## 9. Security limitations

- Nothing is production-verified. SMTP, SMS, private storage, hosting, TLS termination and the scheduler have not been exercised against real infrastructure.
- Route throttles are in memory per API process; with more than one instance they must move to a shared store. The per-account sign-in quota is in PostgreSQL and is shared.
- ICC colour profiles are kept on public images; their description text is the one residual free-text metadata field.
- The open review items in section 4 are known and bounded; none allows cross-tenant access or exposes credentials.
- One integration run out of nine during final verification reported two failures in the admin suite that did not reproduce in eight further runs (three full, six isolated, all passing); the output of that run was not captured. A per-test throttle reset was added to that suite as isolation, and the item is recorded rather than claimed fixed.

## Roadmap note (26 December 2026)

The phase numbers after S82 used in this report follow `docs/94` §10.1. That sequence is superseded by the owner's authoritative S78–S88 roadmap: S83 Studio, S84 Admin, S85 content/legal/UI, S86 integrations/staging, S87 launch QA and S88 launch. See the note at the end of `docs/94` and `docs/97`. This report's findings and results are unchanged.
