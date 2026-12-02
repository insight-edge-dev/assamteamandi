# S61B complete UI/UX rollout and local access

1 December 2026. Claude Code continued the S61B work that Codex started on 30 November without restarting it. Work proceeds in checkpoints A to F. A checkpoint is complete only after its checks pass.

| Checkpoint                               | Status                                                                                                                                                         |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A: demo accounts and manual login access | **Passed locally, 1 December 2026**                                                                                                                            |
| B: Marketplace design rollout            | **Passed locally, 1 December 2026.** All public routes use R5.1. Owner visual review is pending. See [the Checkpoint B report](63_S61B_MARKETPLACE_ROLLOUT.md) |
| C: Buyer account and auth UI             | Not started                                                                                                                                                    |
| D: Manufacturer Studio UI                | Not started                                                                                                                                                    |
| E: Admin UI                              | Not started                                                                                                                                                    |
| F: Cross-application visual QA           | Not started                                                                                                                                                    |

## Recovered Codex work

The repository has no commits, so Codex's work was identified by modification time rather than `git diff`.

- `apps/api/scripts/local-ui-demo.ts` (`pnpm --filter @assam/api demo:local`) is an opt-in launcher for a local demo. It provisions a separate database named `assam_tea_mandi_s61b_<random>` on port 5433 and runs NestJS on 4100, the Marketplace on 3100 and Admin on 3101.
- `docs/LOCAL_UI_UX_TESTING_GUIDE.md` holds the manual testing instructions.
- `tmp/local-ui-demo/` (Git-ignored) holds the credentials, the launcher state, offline messages and synthetic evidence.
- `tmp/s61b/manual-access.cjs` is the browser role check that was interrupted.
- Started for Checkpoint B: the homepage (`apps/web/src/app/page.tsx`), navigation, `ui.tsx`, `source-exploration/*`, both `globals.css` files and `packages/config/ui-theme.css`.

## Checkpoint A safety properties

- **Opt-in and local only.** The launcher requires all of the following, and refuses otherwise:
  - `NODE_ENV=development`, `DEPLOYMENT_ENV=development` and `ASSAM_LOCAL_DEMO=enabled`
  - an exact confirmation argument
  - a `.env` `DATABASE_URL` of exactly `localhost` or `127.0.0.1:5433/assam_tea_mandi`

  It was checked and refused `NODE_ENV=production`, `DEPLOYMENT_ENV=staging` and a missing opt-in. Port 5432 is never used.

- **Separate database.** It writes only to its own database, and only when that database carries the launcher's ownership comment. The project database is unchanged: 8 companies, 24 teas, 19 applied migrations. All four `tmp/*.attempt` reservations remain.
- **Real authorization paths.** Accounts were created with Better Auth `signUp`, email confirmation and phone verification. Companies went through Studio services and Admin application review. The administrator was granted access through the audited `scripts/provision-admin.ts`.
- **Offline delivery.** The only substitution is offline delivery, injected into the launcher's own NestJS process. Email links and SMS codes are written to `tmp/local-ui-demo/messages`, and the application still validates them. Live JSK and Resend are not used. Evidence scanning accepts only the generated synthetic PDFs.
- **Credentials stay local.** Passwords are random 32-byte values in the Git-ignored `tmp/local-ui-demo/credentials.json`. The folder is limited to the current Windows user. No passwords appear in source or documentation.

## Accounts

| Role                        | Email                                   | State                                                              |
| --------------------------- | --------------------------------------- | ------------------------------------------------------------------ |
| Verified Buyer              | `s61b-buyer@fixture.example`            | Email and phone verified                                           |
| Unverified Buyer            | `s61b-unverified-buyer@fixture.example` | Email verified, phone **not** verified. Sent to phone verification |
| Approved Manufacturer Owner | `s61b-approved-owner@fixture.example`   | Owns **Local Demo · Riverbank Tea Works**, APPROVED                |
| Pending Manufacturer Owner  | `s61b-pending-owner@fixture.example`    | Owns **Local Demo · Hillpath Tea Works**, IN_REVIEW                |
| Administrator               | `s61b-admin@fixture.example`            | One audited `AdminAccess` grant                                    |

Provisioning had already finished (`ready=true`) when this session started. The existing accounts were reused and no duplicates were created.

## Fixes made in this session

1. **Launcher under Git Bash.** The launcher stopped at its private-folder step because Git Bash resolves `whoami.exe` to MSYS's version, which doesn't support `/user`. It now calls `whoami.exe` and `icacls.exe` from `%SystemRoot%\System32`. The guard logic is unchanged.
2. **Cross-tenant test assertion.** When the pending owner opens Riverbank's Studio URL, the API's membership check returns `404 NOT_FOUND` (`studio.service.ts`). The web layer shows its generic message, "We could not complete that request." The test expected "Business not found". It now checks for the 404, the generic message and the absence of Riverbank's name. **This was not a security defect.**
3. **WebKit sign-out race in the test.** Admin sign-out is a server-action form that redirects to `/login`. The test navigated away before the action finished. It now waits for the redirect, then checks that `/dashboard` sends the user back to sign-in.

UX follow-up for Checkpoint D: map `NOT_FOUND` to a clearer message, for example "This business isn't available to your account."

## Verification

| Check                                                                              | Result                                                                                                                                                                                                                                                                                          |
| ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Builds of `@assam/web` and `@assam/admin`                                          | Passed (rebuilt so the demo serves the current source)                                                                                                                                                                                                                                          |
| `tmp/s61b/manual-access.cjs`, desktop Chromium 1440 px and iPhone 13 WebKit 390 px | **Both engines: Marketplace plus all five role cases passed**                                                                                                                                                                                                                                   |
| `tmp/s61b/admin-coverage.cjs` (Chromium)                                           | All 10 Admin routes return 200 for the administrator: dashboard, applications, revisions, contacts, companies, media, products, verifications, rates, Knowledge Hub. All 10 send anonymous visitors to sign-in. Approved owner, pending owner and unverified buyer are refused at Admin sign-in |
| Opt-in guard refusals                                                              | 3 of 3 refused                                                                                                                                                                                                                                                                                  |
| ESLint and Prettier on `local-ui-demo.ts`                                          | Passed                                                                                                                                                                                                                                                                                          |

The role checks cover the following:

- Verified buyer: sign-in, account page, `emailVerified`/`phoneVerified` true, sign-out returns 401.
- Unverified buyer: sent to `/account/verify-phone` with `phoneVerified=false`.
- Approved owner: Studio list, company page, tea catalog form, sign-out.
- Pending owner: in-review state, cross-tenant URL denied.
- Admin: dashboard, applications queue listing Hillpath, sign-out, protected URL sends the user to sign-in, buyer credential refused.

**Not yet verified:** the S60 integration regression after Codex's UI edits (deferred to Checkpoint B and F), the 320 to 1024 px matrix for the new homepage, and live JSK or Resend delivery (out of scope).

## Local URLs

| Surface             | URL                                             |
| ------------------- | ----------------------------------------------- |
| Marketplace         | http://127.0.0.1:3100/                          |
| Buyer account       | http://127.0.0.1:3100/account                   |
| Manufacturer Studio | http://127.0.0.1:3100/studio                    |
| Admin               | http://localhost:3101/login (then `/dashboard`) |
| NestJS API health   | http://127.0.0.1:4100/v1/health                 |

The ordinary development scripts still use 3000 (web), 3001 (Admin) and 4000 (API) against the project database. See [the local testing guide](LOCAL_UI_UX_TESTING_GUIDE.md).

## Checkpoint B summary (1 December 2026)

- **Scope:** the R5.1 rollout across the homepage, companies, profiles, teas, tea details, rates, regions, categories and the Knowledge Hub, plus the header and footer.
- **Illustrations:** three original geometric illustrations, each tied to real catalog terms.
- **Accessibility fixes:**
  - Filter labels are linked with explicit `htmlFor` and `id`.
  - Supplier and breadcrumb links have 44px touch targets.
  - Account and Studio links no longer prefetch, which saves the API's auth rate limit.
- **Demo:** the demo stack was restarted on each new build and is still running. Its data and identities are unchanged.
- **Harness:** `tmp/s61b/manual-access.cjs` now waits 65 seconds between engines, because both engines sign in from one loopback client and the API's auth limit is 20 per minute. The limit itself is unchanged.
- **Tests:**
  - S60 passed in both engines on the final build.
  - The rates and Knowledge fixture specs passed 4/4.
  - The five-role and Admin checks passed.

## S65 Gate 1: 2026 design system reset (1 December 2026)

The owner rejected the overall visual quality of Checkpoint B, so a new design system replaces R5.1 as the baseline.

- **Typography:** Bricolage Grotesque for display, Instrument Sans for interface text.
- **Colour:** taken from the logo pixels, with cool neutral surfaces and controlled gold.
- **Icons and imagery:** Phosphor icons, and licensed Assam photography with credits.
- **Benchmark screens:** the homepage, supplier discovery (`/companies`) and the buyer account dashboard, all on real data. The header and footer are global.
- **Verification:** S60 passed in both engines; the rates and Knowledge specs passed 4/4; the five-role and Admin checks passed; the 48-check responsive matrix and the keyboard pass are clean.
- **Status:** Gates 2–6 wait for owner approval. Checkpoint C (the buyer auth UI) is folded into Gate 3.

See [the S65 Gate 1 report](65_PREMIUM_2026_DESIGN_SYSTEM_RESET.md).

## S65 Gate 1.1 visual refinement (1 December 2026)

The owner kept the Gate 1 direction, and this pass refined the three benchmark screens:

- **Featured supplier:** the hero features only an eligible supplier with a real catalog.
- **Imagery:** all five category tiles are photographs.
- **Discovery:** results are a professional table.
- **Dashboard:** a compact two-column layout with inline profile editing on the existing API.
- **Global:** a neutral preview notice, and a menu contrast fix.
- **Verification:** S60, the five-role and Admin checks, the matrix and the keyboard pass are all clean.

The owner approved this direction on 1 December 2026. See [the Gate 1.1 report](66_S65_GATE_1_1_VISUAL_REFINEMENT.md).

## S65 Gate 2 Marketplace completion (1 December 2026)

The approved Gate 1.1 design system now covers every public Marketplace route, with no redesign:

- **Discovery:** profiles, the tea catalog and tea detail.
- **Rates:** the rates directory and rate detail.
- **Landing pages:** regions and categories.
- **Knowledge Hub:** the directory and articles.
- **Shared states:** loading, empty, restricted, not-found and error.

It also fixes the footer-logo boundary, sets 44px minimum targets, adds a phone-friendly product card and makes the header Search link focus the homepage field. The Phase 1 spec is updated (30/30). S60, the rates and Knowledge specs, the five-role and Admin checks, the 208-check matrix and the keyboard pass all passed. Rates and articles remain unseeded in the main database. Their populated layouts were checked only against an isolated synthetic fixture. Gate 3 awaits owner approval. See [the Gate 2 report](67_S65_GATE_2_MARKETPLACE_COMPLETION.md).

## S65 Gate 3 buyer account, authentication and contact (1 December 2026)

Sign-in, registration, verification, recovery, reset, the buyer dashboard and protected contact now use the approved design system. Gate 3 adds:

- complete loading, error, expiry, success and signed-out states;
- unsaved-edit protection on the dashboard;
- a clear "Contact unavailable" state for demo suppliers;
- an eligibility checklist before contact confirmation.

The security behaviour is unchanged. Web specs, S60 and the new Gate 3 acceptance test passed in both engines. The local demo has no contact-ready supplier, so the eligible contact journey is evidenced by the isolated acceptance run. See [the Gate 3 report](68_S65_GATE_3_BUYER_AUTH_COMPLETION.md).

## S70 session 1 (2 December 2026)

Manufacturer Studio now has its own workspace shell and a real-data Overview at `/studio/[id]/overview`; the business list opens it. Admin has a new shell and a dashboard of real pending counts. Demo suppliers show distinct original SVG marks; this is display-only and the database is unchanged. All suites, the role checks and the width matrix passed. See [the S70 master plan](70_S70_MODERNIZATION_MASTER_PLAN.md) and docs 71–74.

## S70 final completion (2 December 2026)

- **Studio:** `/studio` is a business-management page; the create form opens on request. Tea catalog drafts show a private, local card preview, and phones keep **Save tea draft** within reach.
- **Admin:** every queue uses one filter, table and status style. Application and change reviews have a summary header, grouped panels and a separate decision panel. The dashboard lists queues needing attention first.
- **Marketplace:** directory rows carry supplier excerpts and distinguish tea types from processing.
- **Verification:** all suites, a 368-check width matrix in both engines, the role-isolation checks and local performance measurements pass. Security behaviour and data are unchanged. See [the S70 final report](77_S70_FINAL_COMPLETION_REPORT.md).
