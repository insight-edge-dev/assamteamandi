# Company suspension and reactivation verification

28 November 2026. Prelaunch Safety S1 is implemented and verified locally.

## Admin controls and API

The Admin **Manufacturers** screen lists genuine, previously published companies and shows their current status and private history. Suspension and reactivation require a reason, confirmation, the expected status and the current version. The API checks the existing Admin session and rereads the explicit grant inside the transaction. Concurrent or stale requests return a conflict. Each successful action records the administrator, timestamp, reason and both states in an append-only application history.

| Method and endpoint                       | Purpose                                                                |
| ----------------------------------------- | ---------------------------------------------------------------------- |
| `GET /v1/admin/companies`                 | Search and paginate eligible company records                           |
| `GET /v1/admin/companies/:id`             | Read current publication status, version and private lifecycle history |
| `POST /v1/admin/companies/:id/suspend`    | Suspend a genuine approved company                                     |
| `POST /v1/admin/companies/:id/reactivate` | Restore an eligible suspended company to its approved state            |

Studio shows the owner's company as suspended and omits lifecycle actions, reasons and administrator identities.

## Safety and contact policy

Suspension withdraws company and tea discovery, detail pages, media and brochures, verification badges and wholesale rates through their server-side company eligibility checks. Public media delivery rechecks eligibility after loading bytes. Existing approval transactions that can publish supplier changes coordinate with suspension and retain their eligibility checks.

The same transaction cancels all unexpired, uncancelled contact intents for that company. Contact creation, claim and resolution lock the company before touching intent records. Cancelled browser and mobile intents remain unusable after reactivation. Buyers start a fresh enquiry. Other companies' intents and historical click events remain intact.

Reactivation preserves the original publication date and review history. Eligible approved records can reappear under their existing rules. Pending, rejected, revoked, expired and archived records retain their prior states and eligibility restrictions.

## Verification

- Two focused PostgreSQL lifecycle tests passed. They covered missing or revoked grants, Studio denial, demo exclusion, required reasons and confirmation, stale and concurrent decisions, company and product visibility, direct image and brochure denial, badges, rates, pending approvals, contact invalidation and company isolation.
- Fourteen existing wholesale-rate and contact integration tests passed in the same isolated verification cycle. Four targeted Chromium and WebKit checks passed for Admin controls and the Studio suspension notice. Browser checks used loopback API fixtures.
- Scoped lint and formatting, Prisma validation, OpenAPI and TypeScript generation, affected typechecks and API, Admin and marketplace builds passed.

## Database preservation

Migration `202611280012_company_lifecycle` adds the lifecycle history table and an index for company-scoped contact cancellation. Migration verification used a fresh custom-format backup and an isolated rehearsal on PostgreSQL port 5433.

The backup restored all 47 original tables, including migration history. All 46 pre-existing data-table fingerprints matched after rehearsal and after applying the migration to the local project database. All 18 migrations are current. The 8 demo companies and 24 tea products were preserved, and the local lifecycle history table is empty.

Backup `tmp/company-lifecycle-before-1427328bdcca.dump`, 167,872 bytes, SHA-256 `20131404c0a489202ab08c469f352bf809e54ef404cd59807ebd0689ffbf0328`.

## Remaining blockers and next task

Phase 5 staging acceptance and Phase 6 remain open. Authorized HTTPS staging, isolated PostgreSQL, live Better Auth delivery, approved storage and scanner readiness, and recovery rehearsal are still required. Rate and brochure release gates remain pending their own acceptance.

**Next task:** Prelaunch Safety S2, trusted ingress and per-client rate limiting. Confirm the intended proxy topology and verify client separation and forwarding-header handling across the proxy and both Next.js relays before staging QA.
