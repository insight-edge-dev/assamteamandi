# Phase 2 M2 — Identity and session foundation

Follow-up review, 23 November 2026: the subsequent account/contact implementation passes 40 unit, 44 isolated integration and 52 browser tests. Both additive migrations are current and preservation was repeated against the pre-Phase-2 backup. See [the current local web report](20_PHASE_2_LOCAL_WEB_VERIFICATION.md). The counts below retain the original M2 checkpoint; no live-provider acceptance is claimed.

Date: 18 November 2026. M1 accepted by owner; local M2 and subsequent account UI authorized. **Implemented and locally tested; real-provider acceptance pending.** No live Supabase project, email, SMS or recovery test was performed. The owner already owns SMS/DLT; no provider purchase, credential request or live delivery is authorized now.

## Implemented

- Additive Prisma application identities, purpose profiles, opaque PostgreSQL sessions, separate encrypted credentials and phone reservations. Stable local UUID distinct from provider subject; issuer/subject and phone constraints, email uniqueness and expiry/name/normalization checks.
- Request-scoped Supabase SDK adapter, independent NestJS authorization, asymmetric JWT/JWKS checks, authoritative user lookup and immediate local suspension checks. Explicit public discovery annotations; new routes private by default.
- HttpOnly SameSite=Lax host-only opaque cookie (Secure and `__Host-` prefix in production), session regeneration on authentication, 30-minute idle/8-hour absolute limits, AES-256-GCM token encryption bound to session ID, row-locked refresh and atomic rotated-token replacement.
- Same-origin CSRF protection for cookie writes, validated DTOs, structured sanitized errors, no-store account responses, own-account/profile endpoints, registration/email/recovery adapters and best-effort provider logout after local revocation. No tokens returned to browser JavaScript.
- Both phone-change operations fail closed before calling Supabase. Its documented duplicate-pending-phone issue can mutate the wrong account before a post-verification UUID check. Local reservations alone cannot prevent direct upstream calls. No switch bypasses this guard.

## Actual checks

| Check                                    | Result                                                                                                             |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Isolated migration and integration suite | 38 passed, 4 suites; separate temporary local database                                                             |
| Unit/security suite                      | 22 passed, 4 suites                                                                                                |
| Strict workspace typecheck / lint        | Passed                                                                                                             |
| Prisma validation                        | Passed                                                                                                             |
| OpenAPI / TypeScript regeneration        | Passed                                                                                                             |
| API/contracts/Next.js production builds  | Passed                                                                                                             |
| Development migration / health / status  | Applied only `202611180001_identity_sessions`; connectivity passed; schema current                                 |
| Existing data preservation               | All 15 pre-existing domain-table counts and ordered row fingerprints unchanged; 8 organizations and 24 TeaProducts |
| Backup                                   | Custom-format pre-migration dump in ignored `tmp/phase2-m2/before.dump`                                            |
| Phase 1 acceptance report                | Preserved; no change requested                                                                                     |

Integration tests exercise real PostgreSQL session storage, session fixation, stale/missing/foreign-origin CSRF, encryption, concurrent refresh, expiry, suspension, cross-user profile separation, DTO privilege-field rejection, logout outage, default deny and bearer/cookie ambiguity. Provider fixtures are strict test-only spies; a separate real ES256/JWK test rejects forged, expired, wrong-project/audience, service-role and anonymous JWTs. The fixtures are not available through an application environment flag or production route.

The initial HTTP test failures came from constructing Supertest login requests before fetching the CSRF cookie. Fetching it first fixed the harness; authorization was not weakened. An initial formatting command included `.prisma`, which Prettier does not parse; Prisma validates that schema separately.

## Remaining verification and operational limits

Real Supabase registration, email confirmation, same-user phone confirmation, recovery, remote signing-key rotation and mobile app-link integration remain unverified. Phone mutation remains unavailable until upstream safety can be demonstrated; no SMS delivery is attempted. Local setup generates only missing session secrets and preserves existing database/provider settings. Production requires HTTPS, trusted reverse-proxy configuration, managed secrets, audited retention/pruning and provider integration acceptance. Account UI/browser evidence follows in the next milestone report. Phase 2 is not Complete.
