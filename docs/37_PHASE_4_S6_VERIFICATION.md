# Phase 4 S6 verification

28 November 2026. Business verification is locally implemented. Phase 4 remains open pending staging acceptance.

## Workflow

- Published businesses can request verification in Studio using two distinct private documents for business identity and representative authority. Access is limited to company owners with verified accounts. Studio shows submission and decision dates, the selected documents, correction or rejection reasons, and expiry or revocation. Owners can submit a new case after corrections, rejection, revocation or expiry.
- Admins can filter the paginated queue by company and verification state. The detail shows the submitting owner, publication state, evidence metadata, protected downloads and earlier decisions. Approval requires explicit confirmation of both selected documents. Corrections, rejection and revocation require reasons. Each decision records the case version, reviewer and time. Revocation records its own actor, time and reason alongside the original approval.
- Approval independently rechecks the current administrator grant, business eligibility, evidence identity, private retrieval and accepted malware scan. A reviewer cannot decide a case for their own business. A case becomes immutable after a decision except for a separately recorded revocation. Concurrent or stale decisions are rejected. The initial validity period is 365 days, with renewal available after expiry.

## API

| Endpoint                                               | Purpose                                                 |
| ------------------------------------------------------ | ------------------------------------------------------- |
| `GET /v1/studio/organizations/:id/verification`        | Owner-only case state and submitted metadata            |
| `POST /v1/studio/organizations/:id/verification`       | Submit two document IDs for a new case                  |
| `GET /v1/admin/verifications`                          | Queue with `company`, `status` and `page` filters       |
| `GET /v1/admin/verifications/:id`                      | Case, owner, evidence metadata and decision history     |
| `GET /v1/admin/verifications/:id/evidence/:evidenceId` | Authorized, scanned private attachment                  |
| `POST /v1/admin/verifications/:id/decision`            | Confirmed approval, correction, rejection or revocation |

## Public badge

Company discovery and profile responses derive `verified` from an explicit, current and unrevoked verification for a published, genuine business. The same rule applies to verification filters. The public API exposes only the existing boolean. Legacy organization flags alone grant no badge. Fresh responses use `Cache-Control: no-store` so revocation, expiry and lost publication eligibility take effect on the next authoritative read. The marketplace displays the badge on company cards and profiles.

## Verification

- Passed 64 PostgreSQL integration tests. The S6 tests exercised admin queue authorization, Studio submission and cross-company isolation, scanner denial, protected downloads, reviewer confirmation, correction, rejection, conflicts of interest, stale and concurrent decisions, expiry, revocation, publication gates, audit history and public response privacy.
- Passed 43 API unit tests, scoped ESLint and Prettier, Prisma validation, contract generation, typechecks and production builds for the API, admin and marketplace.
- Passed four targeted Chromium and WebKit checks using isolated UI fixtures. They covered admin evidence access, confirmation and revocation, Studio corrections and resubmission, and the public badge disappearing on a fresh read. Both private workflows were checked at 320, 360, 375, 390, 430 and 1440 pixels.

## Database preservation

The additive `202611280007_business_verification` migration adds the verification case and tenant-scoped evidence link tables. It performs no backfill and creates no verification approvals.

The 128,036-byte backup `tmp/phase4-s6-before-e85cc9f7d135.dump` was restored and all 38 fingerprints, including migration history, matched before rehearsal. SHA-256 is `8010849f53f8eff305b175c67cb18cf4812a34d898e4fa171b31e04358d06f7d`. After isolated rehearsal, the migration was applied to the project database on port 5433. All 13 migrations are current, all 37 existing data-table fingerprints match, and 8 demo companies and 24 tea products were preserved.

## Provider blocker and next task

Staging and production verification approval and document access fail closed. Local integration tests exercised the encrypted private evidence store with isolated scan verdicts. Live private evidence storage and real malware-scanner acceptance remain pending.

The next task is to approve a private-evidence storage provider for staging and verify authenticated retrieval and real malware scanning with clean, rejected and unavailable outcomes. Then run the complete staging verification and revocation workflow with an authorized supplier and a separate reviewer.
