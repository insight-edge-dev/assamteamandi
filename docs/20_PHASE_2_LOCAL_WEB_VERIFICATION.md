# Phase 2 — Local accounts and supplier-contact implementation

Review resumed: **23 November 2026**. Earlier M2 implementation evidence is dated 18 November. M1 passed owner review and the owner authorized local M2, followed by account UI and supporting contact APIs. **Local code implemented; Phase 2 and real-provider acceptance remain incomplete.**

## Delivered code

The M2 identity/session foundation is detailed in [its report](19_PHASE_2_M2_VERIFICATION.md). It now supports the branded `/register`, `/login`, `/account/verify-email`, `/account/verify-phone`, `/account/recovery`, `/account/reset-password`, `/account/professional-profile`, `/account` and `/contact/continue/[intentId]` pages. Forms include required/optional fields, password-manager autocomplete, visibility control, international phone input, a six-digit code field, resend countdown, invalid/expired-code guidance, loading/error/session-expiry states and visible keyboard focus. Email and pending phone are restored from browser-session-owned server context, never URL parameters or local storage.

Next.js uses an explicit same-origin route/method allowlist, fixed configured upstream, bounded JSON request bodies, exact Origin checks, selected opaque cookies, no-store/no-referrer/noindex responses and no arbitrary redirect forwarding. NestJS remains the independent authorization source. Flutter can authenticate with Supabase and use the same `/v1/me` resources plus bearer-owned native contact intents; no provider tokens are returned through web endpoints.

Private ContactChannel destinations use authenticated encryption. ContactIntent ties organization/product/channel UUIDs together with composite foreign keys, a 30-minute expiry, a hashed random browser proof, the selected channel revision and a bound provider identity after authentication. An atomic conditional update prevents another account in the same browser taking over an already-bound intent. A bare UUID never authorizes the selection. Login rotates the session while preserving its exact supplier/product/channel context. Purpose is required before resolution; company/city remain optional.

Resolution checks authoritative current email/phone confirmation, active local account, full identity and purpose, ownership/expiry, current supplier/product publication, non-demo status, channel approval/activity/revision and safe destination format. An explicit confirmation prepares only the selected WhatsApp/phone/email/HTTPS destination, with an app-opening link/fallback. WhatsApp text includes public supplier/product context only. Registration contacts are never inserted or automatically forwarded. One unique CTAEvent per resolved intent records a click, not a delivered message or sale. No studio/admin channel-management interface was added.

## Truthful unavailable boundaries

Recovery regression review: a successful provider-confirmed password reset revokes all local authenticated sessions, binds the pending selection to the recovered provider identity, and creates a fresh **anonymous** session retaining only contact proof/intent context. It does not preserve provider credentials or the recovery email/code. The user signs in again; the exact selection remains available. The isolated HTTP test checks revocation, context retention, re-login and claim. This corrects the earlier implementation that destroyed the pending selection during reset.

Local Supabase credentials are not configured. `/v1/auth/status` reports `authenticationAvailable: false`, `sessionAvailable: true`, `phoneVerificationAvailable: false`. The actual UI displays this and disables unavailable submissions. All 8 fictional companies remain labelled, unverified and non-contactable. No live or fictional contact channels were seeded into the project database.

Both phone-change adapter methods stop **before any Supabase mutation** because its documented duplicate-pending-phone lookup can affect another account first. A post-verification UUID check cannot undo that mutation; a local reservation cannot guarantee upstream uniqueness against direct provider calls. No fixed OTP, auto-confirm operation, production test-login flag or environment bypass exists. The future phone adapter must not be enabled until an approved upstream guarantee is independently verified.

The owner already purchased SMS/DLT. No replacement was selected, credentials requested, hook configured, SMS sent, cloud project provisioned or site deployed. Real email confirmation, phone OTP, recovery and provider revocation/signing-key behavior remain **unverified** until a configured development project and separately authorized delivery tests are available. Email templates must support the explicit code-confirmation journey; auto-confirm must be disabled. Physical iPhone testing, production proxy/TLS trust, distributed abuse limits, provider budgets, retention/pruning and legal/privacy review remain launch work.

## Actual verification

| Check                                               | Result                                                                                                                                                   |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit/security tests                                 | 40 passed, 5 suites                                                                                                                                      |
| Isolated PostgreSQL/API integration                 | 44 passed, 4 suites                                                                                                                                      |
| Browser verification                                | 52 passed in Chromium and iPhone-profile WebKit; all 8 widths; 144 account and 112 marketplace captures; zero overflow                                   |
| Strict workspace TypeScript                         | Passed                                                                                                                                                   |
| Production API/contracts/Next.js builds             | Passed; new account and contact routes included                                                                                                          |
| OpenAPI / generated TypeScript contracts            | Regenerated successfully                                                                                                                                 |
| Prisma validation / connectivity / migration status | Passed; 3 migrations current on existing PostgreSQL at 127.0.0.1:5433                                                                                    |
| Data preservation                                   | Repeated 23 Nov against the pre-Phase-2 custom-format backup: all 15 existing domain-table counts and ordered row hashes unchanged; 8 companies, 24 teas |
| Phase 1 report preservation                         | SHA-256 unchanged: `69FA5F25DC2443E0FF36F4396565D09BD502800576B43977EE0033E47A3236DB`                                                                    |
| Local captures                                      | 8 real desktop/mobile captures; computed Outfit and DM Sans loaded; zero overflow in those captures                                                      |
| Final formatting/source lint                        | Passed                                                                                                                                                   |

The database proof restored the backup **only into a newly allocated isolated review database**, queried both databases read-only, then removed only that temporary database. The project database was never restored, reset or reseeded. Reproducible proof: `node apps/api/node_modules/tsx/dist/cli.mjs apps/api/scripts/proofs/phase2-preservation.ts`; results in `tmp/phase2-m2/data-preservation.json`.

HTTP security coverage includes default deny, real JWT cryptography/issuer/audience/expiry/not-before/role/anonymous rejection, fixation/CSRF/session expiry, encrypted refresh serialization, immediate suspension, cross-user profiles, privilege-field rejection, recovery-context binding, local session revocation, and logout during provider outage. Contact tests cover exact context restoration, ownership, purpose/verification gates, cross-supplier products, demo refusal, expired/cancelled/changed/suspended targets, private destinations and idempotent click records. Provider fixtures are strict test-only spies; browser fixtures use Playwright interception only. These do not confirm a real provider identity or OTP.

The initial browser run failed because its alert locator also selected Next.js's route announcer; the assertions now target alerts inside `main`. On resuming, Docker Desktop was stopped: the permitted status check reported the missing `dockerDesktopLinuxEngine` pipe. The sandbox separately denied reading `.docker/config.json`. Starting the installed Docker Desktop restored the existing container without changing permissions/configuration. A later isolated API startup exceeded the harness's original eight-second window; readiness polling is now bounded at 60 seconds, with per-request timeouts and measured startup output. No acceptance assertion was removed. Generated Playwright reports are excluded from source lint/formatting.

## Screenshots for owner review

These are real API-backed local pages captured on 23 November, showing the actual unconfigured-service state. They are **not** screenshots of successful live registration or OTP verification. Desktop: Chromium 1440px. Mobile: touch-enabled WebKit 390px. Capture script: `node scripts/capture-phase2.mjs`; computed-font/overflow evidence: `tmp/phase2-review/checks.json`.

| Surface              | Desktop                                                       | Mobile                                                       |
| -------------------- | ------------------------------------------------------------- | ------------------------------------------------------------ |
| Registration         | [Open](../tmp/phase2-review/register-desktop.png)             | [Open](../tmp/phase2-review/register-mobile.png)             |
| Sign-in              | [Open](../tmp/phase2-review/login-desktop.png)                | [Open](../tmp/phase2-review/login-mobile.png)                |
| Phone verification   | [Open](../tmp/phase2-review/verify-phone-desktop.png)         | [Open](../tmp/phase2-review/verify-phone-mobile.png)         |
| Professional profile | [Open](../tmp/phase2-review/professional-profile-desktop.png) | [Open](../tmp/phase2-review/professional-profile-mobile.png) |

Local review URL: http://127.0.0.1:3200/register (independent API on 4200). Start the ordinary development environment with `pnpm setup:local`, `pnpm db:up`, `pnpm db:deploy`, then `pnpm dev`; preserve existing environment values. The dedicated review preview uses the built web application with loopback overrides only. No Windows or Docker configuration was modified. Owner visual review and required live-provider checks are pending; no Phase 3 work has begun.
