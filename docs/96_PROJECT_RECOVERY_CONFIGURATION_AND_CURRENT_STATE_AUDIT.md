# 96 — Project Recovery, Configuration and Current-State Audit

Date: 26 December 2026. Machine: Windows 11 Pro (build 26300), new workstation, repository at `E:\teamandi\assamteamandi`. Audit only: no feature work, nothing pushed or deployed, DNS and the S79 presentation untouched.

This document also records the state of S82, which was committed (`6751d7a`, `9809e7c`) without a phase report.

## 1. Executive summary

- The checkout is the **full application**, not the S79 presentation. `main` = `origin/main` = `origin/s82/buyer-accounts-notifications` = `9809e7c` ("S82: Fix phone change form carry-over and get the test baseline green"). No uncommitted or unpushed work existed; no stashes, tags, submodules or extra worktrees.
- **S82 is partially implemented.** Buyer account settings, saved suppliers/teas, contact activity, in-app notifications, preferences, security (password, phone, sessions), deletion requests and owner contact-channel disable are built and tested. Not started: email-address change, contact analytics (Studio and Admin), Admin Users, Admin Audit Logs, Admin Settings, Studio team invitations, transactional email for Studio decisions, and any processing of deletion requests.
- This is a fresh machine: no previous project database, demo credentials or backups exist anywhere on it. A new development database was initialised (23/23 migrations, production taxonomy, fictional demo seed) and a new owner-review demo was provisioned.
- The whole verification baseline is green (see section 13); test counts went up from S81 wherever S82 added tests.
- One new S82 UI defect found: account hub pages overflow horizontally on mobile (section 14, F-01).
- **Recommendation:** finish S82 (sections 17 and 18) before starting the next phase.

## 2. Git state

| Item        | Value                                                                                                                                                                                                                                                         |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Remote      | `origin` → `github.com/insight-edge-dev/assamteamandi` (private). Remote heads: `main`, `s82/buyer-accounts-notifications`, both `9809e7c`                                                                                                                    |
| Current     | `main` at `9809e7c`, clean, in sync                                                                                                                                                                                                                           |
| History     | Linear: … `8b6c41d` S80 → `6766648` S81 → `6751d7a` S82 (in progress) → `f74151b` S78 asset originals → `9809e7c` S82 fixes                                                                                                                                   |
| Not present | Branches `s78/marketplace-first`, `s81/core-platform-hardening`, `s79/vercel-presentation`; commit `02db6a1` (S79) does not exist in this clone. S78–S81 commits are all ancestors of `main`. The S79 presentation lives only on the old machine or in Vercel |
| Divergence  | None                                                                                                                                                                                                                                                          |
| `gh`        | Installed (2.108.0), not logged in                                                                                                                                                                                                                            |

Latest valid checkpoint: `9809e7c`. Development can continue safely from it on `s82/buyer-accounts-notifications`.

## 3. Development history (reconstructed)

S78 marketplace and assets → S79 Vercel presentation (separate, not in this repo) → S80 recovery audit (`docs/94`) → S81 hardening (`docs/95`, tracker entry) → **S82 started 24 Dec 2026** (no doc, no tracker entry; the commit message lists known gaps) → S82 fixes and green baseline (`9809e7c`). Nothing after S82.

**Roadmap discrepancy.** The committed roadmap (`docs/94` §10.1 and §11) is: S82 accounts and workflow completion; S83 content, legal and decisions; S84 staging; S85 launch QA. The roadmap in the owner's recovery brief is different (S83 Studio, S84 Admin, S85 content/UI, S86 integrations/staging, S87 QA, S88 launch). The owner needs to pick one (section 16).

Documentation gaps: no `docs/93` (S79 lives on its branch), no S82 report, the tracker ends at S81, `README.md` still describes the starter pack and ports 3000/4000, and the `AGENTS.md` "Starting point" section is stale (it still says Phase 0).

## 4. Repository structure

```text
apps/api      NestJS 11, Prisma 7.10 (PostgreSQL 17), Better Auth 1.7 (sole provider), nodemailer SMTP, Cloudinary, local/private evidence store
apps/web      Next.js 16 App Router: Marketplace, /studio (Manufacturer Studio), /account (Buyer Account); Tailwind; account relay route /api/account/*
apps/admin    Next.js 16 Admin (separate origin, admin session via API bridge key)
packages/contracts  generated OpenAPI (openapi.json) + TS types, shared with a future Flutter client
packages/config     TS base config, official domains, ingress helpers, shared theme
deploy/auth-staging staging env templates; .github/workflows/ci.yml mirrors the full check chain
design/, references/  brand masters (design/assets/s78/originals), manifests, owner references
```

Dependencies run web → API over HTTP (server-side, runtime `API_BASE_URL`), admin → API through a shared-key bridge, API → PostgreSQL. There is no Flutter app in the repository; only the API contract (`/v1/auth/token`) supports a future one. No architectural change since S81 apart from the S82 account module (`apps/api/src/account/*`), `/v1/health/ready`, and one additive migration.

## 5. Development machine

| Tool              | Found                                 | Required / notes                                                                |
| ----------------- | ------------------------------------- | ------------------------------------------------------------------------------- |
| Windows           | 11 Pro 10.0.26300, x64                | Ryzen 9 5900X (12C/24T), 32 GB RAM, virtualization on, hypervisor present       |
| Disk              | C: 17.7 GB free, E: 119 GB free       | C: is tight (Docker WSL disk and the Playwright cache live there)               |
| PowerShell        | 7.7.1                                 |                                                                                 |
| Git               | 2.56.1 (system `core.autocrlf=true`)  | See section 6                                                                   |
| Node              | **26.15.0 on PATH**                   | Repo pins **24.11.0** (`engine-strict`). Installed 24.11.0 side by side (below) |
| pnpm              | 11.9.0                                | Matches `packageManager`                                                        |
| Docker / Compose  | 29.10.2 / v5.8.1, WSL2 backend        | Desktop was stopped and was started; engine healthy                             |
| WSL2              | Ubuntu and docker-desktop distros, v2 |                                                                                 |
| psql / pg_dump    | 19.0                                  | Client only                                                                     |
| Python            | 3.15.3                                | Not required                                                                    |
| Flutter / Android | Not installed                         | Not required (no mobile app in repo)                                            |
| Claude Code       | 2.1.353                               |                                                                                 |
| Codex CLI         | **Not installed**                     | The independent Codex review was not performed                                  |

Ports: 5432 is in use by an unrelated `brain-nexus-dev` Docker stack (left untouched). 3000/3001/3100/3101/4000/4100/5433 were free before the stack started.

## 6. Recovery actions taken

1. **Node 24.11.0**: downloaded from nodejs.org, SHA-256 checked against `SHASUMS256.txt`, and extracted to `C:\Users\Admin\AppData\Local\Programs\DevCLI\node\node-v24.11.0-win-x64`. PATH and Node 26 are unchanged; project commands prepend this folder (see `CLAUDE.md`).
2. **Line endings**: Git for Windows' system `core.autocrlf=true` had checked out 855 text files as CRLF, so `format:check` failed on 633 files. Set `core.autocrlf=false` in this repository only, proved that every file matched its index blob byte for byte once CR was stripped, and rewrote the working copies from the index. Added `.gitattributes` (`* text=auto eol=lf`) so future Windows clones are correct; `git add --renormalize` produced no content change.
3. **Docker Desktop** started. Before creating anything, all 38 anonymous volumes were inspected read-only. All are PostgreSQL 16 data from the unrelated stack, and no PostgreSQL 17 project data exists. That inspection pulled the `pgvector/pgvector:0.8.7-pg16-bookworm` image (≈0.4 GB).
4. `pnpm install --frozen-lockfile` (989 packages, lockfile unchanged); Playwright Chromium and WebKit installed into the user's `ms-playwright` cache.
5. Database initialised (section 8) and owner-review demo provisioned (section 10).

## 7. Environment configuration

Root `.env` was supplied by the owner during the session (older pre-S81 format). It was **not modified**. `pnpm setup:local` confirmed it was preserved; its two session keys were already set. Values were never printed.

| Group                                                                             | In `.env`                         | Local dev needs it?                                                     | Production                            | Generate locally?  |
| --------------------------------------------------------------------------------- | --------------------------------- | ----------------------------------------------------------------------- | ------------------------------------- | ------------------ |
| `NODE_ENV`, `DEPLOYMENT_ENV`, `*_BASE_URL`, `API_PORT`                            | Set (development, 3000/3001/4000) | Yes                                                                     | Official origins enforced             | —                  |
| `POSTGRES_*`, `DATABASE_URL`                                                      | Set (5433, `assam_tea_mandi`)     | Yes                                                                     | Managed DB (undecided)                | Yes (done earlier) |
| `AUTH_SESSION_SECRET`, `AUTH_TOKEN_ENCRYPTION_KEY`                                | Set                               | Yes                                                                     | Yes                                   | Yes                |
| `BETTER_AUTH_SECRET`, `AUTH_PHONE_OTP_KEY`                                        | **Missing**                       | Only for live delivery (staging/production); the demo generates its own | Yes                                   | Yes                |
| `ADMIN_AUTH_SECRET`, `ADMIN_API_SHARED_KEY`, `ADMIN_SESSION_ENCRYPTION_KEY`       | Missing / empty                   | Only for `pnpm dev` Admin on 3001; the demo generates its own           | Yes                                   | Yes                |
| `AUTH_EMAIL_DELIVERY`, `AUTH_SMTP_FROM_NAME`                                      | Missing                           | No                                                                      | `smtp` required                       | No — owner         |
| `AUTH_SMTP_HOST/PORT/TLS/USER/PASSWORD/FROM/VERIFIED_DOMAIN`                      | Set (owner credentials)           | No (offline harness in development)                                     | Yes                                   | No — owner         |
| `SMS_DELIVERY_PROVIDER=jsk`, `JSK_SMS_*` (key, campaign, route, sender, template) | Set (owner credentials)           | No                                                                      | Blocked: reviewed provider contract   | No — owner         |
| `JSK_SMS_DLT_ENTITY_ID`, `JSK_SMS_DLT_TEMPLATE_ID`                                | **Missing**                       | No                                                                      | Yes                                   | No — owner         |
| `CLOUDINARY_*`                                                                    | Set (owner credentials)           | No (local media adapter)                                                | Yes                                   | No — owner         |
| `PRIVATE_EVIDENCE_*` (provider, key, ClamAV paths)                                | Missing                           | No (local store; demo stubs the scanner)                                | Blocked on D-16                       | Key: yes           |
| `INGRESS_*`, `PUBLIC_RATE_LIMIT`, staging switches                                | Missing (defaults apply)          | No                                                                      | Ingress keys required in trusted mode | Keys: yes          |
| Legacy: `OIDC_*`, `EMAIL_PROVIDER_API_KEY`                                        | Present, empty                    | No (unused since S81)                                                   | Remove                                | —                  |

Safety verified in code: with `DEPLOYMENT_ENV=development` or `test`, `liveDelivery()` returns `null` ([live-delivery.ts](../apps/api/src/auth/self-hosted/live-delivery.ts)), the JSK adapter is disabled (`jskContract = null`), and media always routes to the local adapter ([media.storage.ts](../apps/api/src/studio/media.storage.ts)). **No email, SMS or Cloudinary upload was or can be sent from local runs.** `.env`, `tmp/` and `.vscode/*` (except `extensions.json`) are git-ignored.

## 8. Database

- Container `assam-tea-mandi-postgres-1` (postgres:17.7-alpine), `127.0.0.1:5433`, new named volume `assam-tea-mandi_postgres_data`.
- `assam_tea_mandi`: **23/23 migrations** applied to an empty database (S81's 22 plus `202612160001_buyer_accounts_notifications`); `prisma validate`, `db:check` and `db:status` pass.
- Taxonomy bootstrap `2026-12-09.1` (dry run, then confirmed): 8 business roles, 3 tea types, 2 processing methods, 4 grades, 8 regions.
- `db:seed` (development only): 8 fictional, unverified companies and 24 teas. 0 rates, 0 articles; `/rates` and `/learn` show their empty states.
- Demo database `assam_tea_mandi_s61b_*` (separate, created by `demo:local provision`).
- All test harnesses dropped their own disposable databases; afterwards only `assam_tea_mandi`, the demo database and `postgres` exist.
- No backup was needed (no prior data). There are no backups from the old machine; its data was demo-only according to S80/S81.

## 9. Running applications (left running for owner review)

| Surface             | URL                             | Check                                                                                          |
| ------------------- | ------------------------------- | ---------------------------------------------------------------------------------------------- |
| Marketplace         | http://127.0.0.1:3100           | 200                                                                                            |
| Manufacturer Studio | http://127.0.0.1:3100/studio    | 200; approved-owner signs in                                                                   |
| Buyer Account       | http://127.0.0.1:3100/account   | 200; buyer signs in                                                                            |
| Admin               | http://localhost:3101/dashboard | 200; admin grant confirmed by the API                                                          |
| API                 | http://127.0.0.1:4100/v1/health | `{"status":"ok"}`; `/v1/health/ready` → database ok, email `not_configured` (expected offline) |

This is the full application served by `next start` and NestJS from fresh builds, not the S79 presentation. Credentials: `tmp/local-ui-demo/credentials.json` (git-ignored; roles buyer, unverified-buyer, approved-owner, pending-owner, admin). Start command: `CLAUDE.md` or the VS Code task "Stack: owner-review demo".

## 10. Feature inventory and completion matrix

Statuses are based on code and tests. "Verified" means automated tests passed on this machine; nothing is production-verified.

| Module                | Status                                                                  | Evidence / gap                                                                                                                                                                                                                                                                   |
| --------------------- | ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Marketplace discovery | Complete and verified (local)                                           | Home, suppliers, profiles, teas, tea detail, search/filters, compare tray, regions, categories; 132 browser tests                                                                                                                                                                |
| Wholesale rates       | Implemented and verified; supplier publishing blocked by owner decision | DB-backed reference rates + supplier quotes; expired hidden; snapshot gone. Supplier quotes staging-only (D-11/D-12)                                                                                                                                                             |
| Knowledge Hub         | Implemented; no content                                                 | CMS with independent approval; 0 articles (P1-CNT-01)                                                                                                                                                                                                                            |
| Legal pages           | Not implemented                                                         | No Privacy/Terms routes or footer links (P1-LEGAL-01, D-15)                                                                                                                                                                                                                      |
| Authentication        | Complete and verified (local); external integration pending             | Better Auth sole provider; registration, email + phone verification, login, recovery, sessions, CSRF, rate limits; live SMTP/SMS unverified                                                                                                                                      |
| Buyer Account (S82)   | Partially implemented                                                   | See section 12                                                                                                                                                                                                                                                                   |
| Notifications         | Partially implemented                                                   | 12 in-app types + preferences; security notices by email (mock-verified). No email for Studio decisions                                                                                                                                                                          |
| Manufacturer Studio   | Implemented and verified (local), with gaps                             | Onboarding, profile, media, catalog, rates, contacts (+ S82 channel disable), evidence, revisions, review flows. Missing: team invites (P1-STU-03), contact analytics (P1-STU-05)                                                                                                |
| Admin                 | Implemented and verified (local), with gaps                             | Dashboard, applications, changes, product/media/rate reviews, verification, manufacturers (lifecycle), Knowledge Hub, reference rates + CSV, takedown. **Users, Audit Logs, Settings are disabled "Later" entries**; no contact analytics; no buyer management or deletion queue |
| Public media          | Implemented and verified (local); Cloudinary live unverified            | Metadata stripped on upload and serve                                                                                                                                                                                                                                            |
| Private evidence      | Blocked by owner decision                                               | D-16 storage vendor open; scanner path fails closed                                                                                                                                                                                                                              |
| Mobile app            | Not implemented                                                         | API contracts only                                                                                                                                                                                                                                                               |
| Security              | See section 14                                                          |                                                                                                                                                                                                                                                                                  |
| Infrastructure        | Not implemented                                                         | No hosting, managed DB, backups, monitoring or scheduler (P1-OPS-03)                                                                                                                                                                                                             |
| Production deployment | Not implemented                                                         |                                                                                                                                                                                                                                                                                  |

## 11. External integrations

| Integration                                                           | Classification                                                   | Notes                                                                                        |
| --------------------------------------------------------------------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| SMTP                                                                  | Implemented, mock-tested; credentials present but unused locally | Readiness probe added in S82; never live-tested (needs authorization)                        |
| SMS / DLT (JSK)                                                       | Implemented as a fail-closed gate; not configured                | Hard-disabled until a reviewed response contract exists; DLT entity and template IDs missing |
| Cloudinary                                                            | Implemented; credentials present; not verified                   | Development/test always use the local adapter                                                |
| Private evidence                                                      | Implemented (local adapter, scanner probe), mock-tested          | Production vendor D-16 open; ClamAV not installed here                                       |
| PostgreSQL hosting, VPS, proxy, HTTPS, backups, monitoring, scheduler | Not implemented                                                  | Deferred with hosting                                                                        |

## 12. S82 implementation status

Planned scope (`docs/94` §10.1/§11): P1-BUY-02 → P1-NOT-01 → P1-STU-05 + P1-ADM-04 → P1-ADM-01 → P1-ADM-02 → P1-ADM-05 → (P1-STU-03), plus the rest of P1-MOD-01.

| Feature                                   | DB        | API | UI       | Tests (integration / browser) | Status                                                                            |
| ----------------------------------------- | --------- | --- | -------- | ----------------------------- | --------------------------------------------------------------------------------- |
| Account overview, profile edit            | ✓         | ✓   | ✓        | ✓ / ✓ (mocked API)            | Done                                                                              |
| Password change (+ email notice)          | ✓         | ✓   | ✓        | ✓ / ✓                         | Done                                                                              |
| Phone change with OTP                     | ✓         | ✓   | ✓        | ✓ / ✓                         | Done (live SMS blocked)                                                           |
| **Email-address change**                  | —         | —   | —        | —                             | **Not implemented**                                                               |
| Sessions list, revoke one/others          | ✓         | ✓   | ✓        | ✓ / ✓                         | Done                                                                              |
| Saved suppliers, saved teas               | ✓         | ✓   | ✓        | ✓ / ✓                         | Done                                                                              |
| Contact activity                          | ✓         | ✓   | ✓        | ✓ / ✓                         | Done                                                                              |
| In-app notifications + preferences        | ✓         | ✓   | ✓        | ✓ / ✓                         | Done                                                                              |
| Studio-decision email notifications       | —         | —   | —        | —                             | Not implemented (in-app only)                                                     |
| Deletion request                          | ✓         | ✓   | ✓        | ✓ / ✓                         | Request recorded, sessions revoked; **no retention period, Admin queue or purge** |
| Privacy page                              | —         | —   | ✓        | ✓                             | Done (informational)                                                              |
| Owner contact-channel disable (P1-MOD-01) | ✓         | ✓   | ✓        | ✓ / ✓                         | Done                                                                              |
| S81 findings A–D                          |           |     |          | ✓                             | Fixed (section 14)                                                                |
| Studio contact analytics (P1-STU-05)      | —         | —   | —        | —                             | Not started                                                                       |
| Admin contact analytics (P1-ADM-04)       | —         | —   | —        | —                             | Not started                                                                       |
| Admin Users (P1-ADM-01)                   | —         | —   | disabled | —                             | Not started                                                                       |
| Admin Audit Logs (P1-ADM-02)              | —         | —   | disabled | —                             | Not started                                                                       |
| Admin Settings (P1-ADM-05)                | —         | —   | disabled | —                             | Not started (implement or remove)                                                 |
| Studio team invitations (P1-STU-03)       | enum only | —   | —        | —                             | Not started (owner decides if the pilot needs it)                                 |

The S82 browser spec (`apps/web/test/account-s82.spec.ts`) runs against mocked API responses, and the acceptance journey has no S82 steps. No S82 flow is yet tested end to end in the browser.

## 13. Verification (this machine, 26 Dec 2026, commit `9809e7c`)

| Check                            | Result                                                                                                | S81 baseline |
| -------------------------------- | ----------------------------------------------------------------------------------------------------- | ------------ |
| `format:check`                   | Pass (after the line-ending fix)                                                                      | Pass         |
| `lint`                           | Pass (0 warnings)                                                                                     | Pass         |
| `contracts:check`                | Pass (no drift)                                                                                       | Pass         |
| `typecheck`                      | Pass                                                                                                  | Pass         |
| `db:validate` / fresh migrations | Pass / 23/23                                                                                          | 22/22        |
| API unit                         | **137/137** (13 suites)                                                                               | 137/137      |
| API integration                  | **134/134** (15 suites)                                                                               | 118/118      |
| `pnpm build` (api, web, admin)   | Pass                                                                                                  | Pass         |
| Marketplace browser (API mode)   | **132/132**                                                                                           | 108/108      |
| Fixture browser                  | **17 passed, 3 skipped**                                                                              | 17 / 3       |
| Admin browser                    | First run 21 passed, **1 failed**, 2 skipped; rerun alone 9/9 and full rerun **22 passed, 2 skipped** | 22 / 2       |
| Acceptance journey               | **3/3 Chromium + 3/3 iPhone WebKit**                                                                  | Passed       |
| `pnpm audit`                     | 1 critical, 3 high, 5 moderate (all transitive in dev tooling; see section 14)                        | —            |

Admin failure: `reference-rates.spec.ts:398` in WebKit, "Execution context was destroyed". The viewport loop calls `page.evaluate` while the "Apply filters" navigation is still settling. It happened while the Marketplace suite was running in parallel and did not recur in 4 later runs. It's a test race, not a product defect; fix by waiting for the URL or a load state before the loop. The S81 intermittent admin integration failure did not occur.

Logs: `tmp/recovery-audit/*.log`. Screenshots: `tmp/recovery-audit/screenshots/` (16 pages × desktop 1440 Chromium and mobile 390 iPhone WebKit, plus `report.json`); an earlier identical run is in `screenshots-run1/`. All 32 pages returned 200 with real content, no broken images and no placeholder text.

## 14. Security and quality findings

New in this audit:

| ID   | Severity    | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ---- | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-01 | Medium (UX) | Signed-in `/account`, `/account/security` and `/account/notifications` scroll horizontally at 390px (document 610–1105px wide). Cause: `.nav ul` in `apps/web/src/components/account/hub.module.css:45` is `overflow-x: auto` without `position: relative`, so the absolutely positioned `.sr-only` "unread" span (`account-hub.tsx:70`) escapes it. Fix: `position: relative` on `.nav ul`, plus a signed-in width test with an unread count. |
| F-02 | Low         | Admin evidence download log (`admin.controller.ts:219`) has `application_id` but no `evidence_id` (S81 open item, unchanged).                                                                                                                                                                                                                                                                                                                  |
| F-03 | Info        | `pnpm audit`: `cross-spawn` <7.1.1 (critical/high, Windows command injection) and `mysql2` ≤3.24.6 (high) arrive through the Prisma CLI; glob, minimatch and terser (moderate) through tooling. Not in the API runtime path; review when Prisma ships updates. No forced upgrade made.                                                                                                                                                         |
| F-04 | Info        | Deletion requests have no documented retention period or processing path (privacy requirement in P1-BUY-02).                                                                                                                                                                                                                                                                                                                                   |
| F-05 | Info        | Admin reference-rate browser test race (section 13).                                                                                                                                                                                                                                                                                                                                                                                           |

S81 open findings, re-checked in code:

| S81 finding                                                          | Now                                                                                                              |
| -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| M: SMTP start-up succeeds with bad credentials                       | **Partly fixed (S82):** `/v1/health/ready` authenticates SMTP (5 s, cached 60 s); start-up itself still succeeds |
| M: Recovery timing enumeration                                       | **Fixed (S82):** recovery and resend run after the response (`detachedEmailAction`)                              |
| M: First verification activates an unsolicited registrant's password | **Fixed (S82):** verification binds to the password chosen by the verifier; otherwise reset required             |
| M: Scanner readiness cached 30 s per path                            | **Open:** still keyed on scanner config, not binary identity (`private-evidence.store.ts:166`)                   |
| M: Concurrent contact selections can drop one                        | **Fixed (S82):** each selection is its own row, listed by session proof                                          |
| L: Grant revoke/re-provision race                                    | Open                                                                                                             |
| L: Staging evidence retention purge                                  | Open (D-16)                                                                                                      |
| L: Evidence download audit lacks id                                  | Open (F-02)                                                                                                      |
| L: Empty PNG IDAT passes                                             | **Open:** any IDAT, even zero-length, sets `imageData` (`image-metadata.ts:215`)                                 |
| L: Stale verification-link response                                  | **Fixed (S82):** `currentLink` ref ignores older outcomes                                                        |
| L: Progressive JPEG fill bytes untested                              | Open (no fixture)                                                                                                |
| L: Legacy linker requires HTTPS issuer                               | Open by design                                                                                                   |
| Shared rate limiting for multiple instances                          | Open (in-memory per process)                                                                                     |
| Supplier price publication/expiry (D-11/D-12)                        | Open (owner decision)                                                                                            |

Also confirmed: no Supabase code or dependency remains (only comments and a guard that rejects the old provider value); no cart, checkout or payment paths; design-lab and preview routes return 404 in production; the S82 Codex checkpoint findings referenced in code comments are applied. No Critical or High issue was found in application code. This was not a full penetration review.

## 15. Claude Code and VS Code configuration

- `CLAUDE.md` (new, concise): toolchain, ports, safety rules, checks and definition of done; it refers to `AGENTS.md` and these docs.
- No `.claude/` settings, hooks or MCP servers were added; permissions are left at the user's defaults. The `.agents/skills` (licensed third-party design skills) are untouched.
- `.vscode/extensions.json` (tracked): ESLint, Prettier, EditorConfig, Tailwind, Prisma, Playwright.
- `.vscode/settings.json` and `.vscode/tasks.json` (git-ignored, this machine only): workspace TypeScript SDK, Prettier on save, LF, Node 24 in the integrated terminal; tasks for database, build, owner-review stack, dev servers, checks and every test suite.
- Codex CLI is not installed, so no independent review was run.

## 16. Owner decisions needed

1. **Roadmap**: keep `docs/94` (S83 content/legal/decisions, S84 staging, S85 launch) or adopt the S83–S88 sequence from the recovery brief.
2. Is S82 done once the items in section 17 are finished, or do Admin Users/Audit Logs move into a separate Admin phase?
3. P1-STU-03: does the pilot cohort need Studio team invitations?
4. Account deletion retention period and process (who executes it, what is kept).
5. Should Studio decisions also be emailed (P1-NOT-01 as written)?
6. Still open: D-11, D-12, D-15 (legal text), D-16 (evidence storage), SMS provider contract and DLT IDs, SMTP live-test authorization, hosting and managed PostgreSQL.

## 17. Remaining backlog (priority order)

P0 for S82 completion: F-01 fix; email-address change with re-verification; Admin Users (search, view, audited suspend/reactivate, memberships, deletion-request queue); Admin Audit Logs (read-only over grant, lifecycle, reference-rate and review events); remove or implement Admin Settings; contact analytics in Studio and Admin ("contact confirmed" clicks only, aggregates); end-to-end browser coverage of S82 flows against the real API; acceptance-journey steps for account security. Then: Studio-decision emails (if approved), team invites (if approved), the open low findings (IDAT minimum, evidence id in the audit log, scanner identity), and the admin test race.

After S82: legal pages, Knowledge Hub launch content, D-11/D-12 supplier rates, SMS contract, staging infrastructure (backups, monitoring, scheduler, shared rate limiting), live integrations, launch QA, real supplier onboarding.

## 18. Recommended next phase: complete S82

Scope: the P0 list in section 17. Acceptance (`docs/94` §11 S82 row): every feature has API + DTO validation + OpenAPI + integration tests + browser tests at 320/360/375/390/430/desktop + keyboard checks; no "Later" entries remain in Admin navigation; no buyer contact data reaches suppliers; a CI-equivalent run is green on a fresh database; a `docs/97` S82 completion report and tracker entry are written. Work on `s82/buyer-accounts-notifications`; push and deploy only with approval.

## 19. Files changed by this audit

Created: `CLAUDE.md`, `.gitattributes`, `.vscode/extensions.json`, this document; tracker entry added to `plans/PHASE_TRACKER.md`. Local only (ignored): `.vscode/settings.json`, `.vscode/tasks.json`, `tmp/recovery-audit/`, `tmp/local-ui-demo/`. Outside the repository: Node 24.11.0 portable folder, Playwright browser cache, Docker image `postgres:17.7-alpine` and `pgvector` (inspection), project volume. Git: `core.autocrlf=false` (repository-local). The owner's `.env` and all application code are unchanged.

## 20. Addendum: roadmap resolved (26 December 2026)

The owner resolved the discrepancy in section 1 and item 1 of section 16 by adopting the S78–S88 roadmap from the recovery brief as authoritative. That roadmap is S83 Studio, S84 Admin, S85 content/legal/UI, S86 integrations/staging, S87 launch QA and S88 launch. `docs/94` §10.1 and §11 are marked superseded and kept as history.

The section 18 S82 acceptance criterion "no 'Later' entries remain in Admin navigation" moves to S84 with Admin Users, Audit Logs and Settings.

S82 completion: `docs/97_S82_BUYER_ACCOUNTS_AND_NOTIFICATIONS_COMPLETION.md`.
