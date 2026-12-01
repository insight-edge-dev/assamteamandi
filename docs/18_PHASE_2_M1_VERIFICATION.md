# Phase 2 Milestone 1 - Supabase architecture proof

**Subsequent owner review:** M1 accepted; local M2, account UI and supporting contact work authorized. The results below are the historical M1 record. Current implementation and remaining live-provider limits are documented in docs/19_PHASE_2_M2_VERIFICATION.md and docs/20_PHASE_2_LOCAL_WEB_VERIFICATION.md. The owner already purchased SMS/DLT; no credentials or live delivery are requested now.

18 November 2026. **Local specification and offline proof complete; ready for owner review. Real Supabase authentication and messaging are NOT verified. Milestone 2 has not started.**

## Authorized scope and changes

The owner selected Supabase Auth, email/password login, mandatory email and same-user phone confirmation, delivery-only SMS integration, and a production preference for Supabase-managed PostgreSQL. Work was limited to revised specifications, environment placeholders, isolated proof scripts, one explicitly approved development dependency and non-destructive checks.

Updated plans/02_ACCOUNTS_CONTACT.md, plans/PHASE_TRACKER.md, architecture/data/API/security decision documentation and .env.example. Detailed deliverables, configuration, session trade-off, provider comparison/costs, database strategy and approval gates are in docs/17_PHASE_2_SUPABASE_ARCHITECTURE.md. No runtime auth endpoints, session store, live hook, provider credentials, database schema/migration or new UI were implemented.

Owner-approved command executed:

```powershell
pnpm --filter @assam/api add -D --save-exact standardwebhooks@1.3.0
```

The exact dev dependency and lockfile were added. pnpm also recorded a version-specific `minimumReleaseAgeExclude` entry for this explicitly requested release in pnpm-workspace.yaml; no global release-age setting was reduced. No Supabase SDK, JWT runtime verifier or session-store package was installed or assumed configured. The approved verifier is imported only by the offline proof, not application source. Existing pnpm/NestJS/Next.js/Prisma/PostgreSQL architecture remains.

## Repository findings

- apps/api uses NestJS 11, Prisma 7.10.1/pg adapter, zod, throttling, validation, structured error/logging and isolated PostgreSQL test harnesses.
- apps/web uses Next.js 16, React 19, Tailwind v4, self-hosted Outfit/DM Sans and Playwright Chromium/WebKit.
- No current provider identity/user/session/contact-channel schema or Supabase runtime integration exists. App CORS is presently public-read-only; credential relay, cookie/CSRF policy and route-scoped raw-body hook handling require reviewed future implementation. Current API binds to loopback, so a cloud hook cannot reach it without an explicitly approved HTTPS hosting/tunnel design.
- Prisma config continues to use the existing local DATABASE_URL; a proposed direct production migration URL is documentation only.

## Offline proof and repeatable commands

```powershell
pnpm --filter @assam/api exec tsx --test scripts/proofs/supabase-m1.test.ts
pnpm --filter @assam/api exec tsx scripts/proofs/database-snapshot.ts
pnpm db:check
pnpm db:validate
pnpm db:status
```

The contract proof is apps/api/scripts/proofs/supabase-m1.test.ts and is excluded from the API production build by the existing scripts exclusion. It contains no HTTP client or auth controller. SMS delivery uses injected in-memory functions only; no real credentials, network messages, OTP generator/validator or provider session is created. Synthetic codes/numbers are test inputs, not development bypass credentials. Supabase-user snapshots are fixtures and do not establish a real authenticated identity.

**25 offline tests passed; no skips.** They cover:

- Official Standard Webhooks verifier against independently HMAC-signed bytes, tampered bodies/IDs, missing signatures, stale/future timestamps and reserialized JSON rejection.
- Supabase versioned-secret normalization; valid duplicate retry handling in a local receipt-ledger model. A signature alone is explicitly shown not to prevent duplicates; distributed delivery guarantees are not claimed.
- Current signed `sms.phone` recipient preference, safe legacy fallback, rejection of ambiguous pending phone changes and non-recipient metadata.
- Six-digit OTP and E.164 projection; MSG91 Flow template/variable request mapping and a Twilio Messages alternative, without using vendor OTP-generation/Verify APIs.
- Provider failure and HTTP-200 application errors do not imply verification; accepted mock delivery creates no confirmation timestamp.
- Same-user UUID and expected phone checks, both confirmations required, stale/pending phone rejection and editable metadata/generic confirmed_at cannot fake confirmation.
- Proposed local-only mock policy rejects hosted issuers and staging/production. This tests the policy model; runtime configuration guards are not yet implemented.

## Existing data and Phase 1 preservation

Docker Compose reported the existing PostgreSQL container healthy on `127.0.0.1:5433`. Local connectivity, Prisma schema validation and migration status passed; one discovery migration remains up to date. No migration/deploy/reset/reseed command was executed.

The read-only snapshot runs a repeatable-read, read-only transaction over public tables, returning counts and content digests only. All **16 table fingerprints matched before and after M1**, including `_prisma_migrations`. Organization count remains 8; product count remains 24. Existing UUIDs, aliases and records were not changed. It refuses production/nonlocal/other-database targets. Fingerprints are preservation checks, not a cryptographic backup or performance benchmark.

docs/15_PHASE_1_VERIFICATION.md was not edited. Before/after SHA-256:

```text
69FA5F25DC2443E0FF36F4396565D09BD502800576B43977EE0033E47A3236DB
```

## Verified versus unverified

| Item                                                       | Actual result                                            |
| ---------------------------------------------------------- | -------------------------------------------------------- |
| Official docs/configuration/cost review                    | Completed; sources linked in architecture specification  |
| Offline hook/delivery/verification contract proof          | 25 passed                                                |
| Docker/PostgreSQL, Prisma validation/status                | Passed; existing healthy database, one applied migration |
| Existing data and migration-history preservation           | 16 unchanged table fingerprints; 8 companies, 24 teas    |
| Phase 1 verification report                                | Byte-identical SHA-256                                   |
| Lint, repository formatting and strict TypeScript          | Passed                                                   |
| Existing unit/foundation tests                             | 17 passed; no existing tests removed                     |
| Actual Supabase project configuration                      | Not performed; no project provisioned                    |
| Real signup/login/email confirmation                       | Not tested                                               |
| Same-user real SMS phone-change confirmation/resend/expiry | Not tested                                               |
| Recovery/refresh/logout against Supabase                   | Not tested                                               |
| Live signed hook delivery or carrier receipt               | Not tested; no deployment or SMS send                    |
| Production database import/cutover                         | Not performed                                            |

Offline proof validates selected contracts, not a real Supabase integration. The exact deployed Auth payload/version, phone-change behavior, rate limits, SDK state handling, provider receipt semantics and email/recovery callback flow require a configured development project and approved tests before acceptance.

## Review gates before Milestone 2

1. Approve NestJS transient credential/OTP relay and opaque encrypted server-session storage; default Supabase SSR token cookies are not an equivalent replacement.
2. Approve development project/region/plan, SMTP sender/provider and cost ceiling; no provisioning authority is inferred from architecture preference.
3. Select MSG91 Flow or alternative; provide reviewed DLT entity/header/content-template mapping and approve supported recipients/countries, limits and budgets. Live SMS requires separate explicit approval.
4. Approve a reachable HTTPS hook hosting arrangement or a separate isolated local Supabase Auth stack. Neither may replace the application database or silently change Docker/Windows configuration.
5. Confirm phone uniqueness/shared-number handling, purpose/retention/privacy policies, recovery/security-change rules and actual controlled test accounts/destinations.
6. Approve M2 dependencies/schema/session implementation only after reviewing this milestone. No manufacturer dashboards, enquiry forms, favorites or Phase 3 work.
