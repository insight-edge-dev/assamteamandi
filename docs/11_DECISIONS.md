# Decision Log and Scope Control

## S81 core platform decisions - 16 December 2026

Approver: project owner, S81 "Core Platform Hardening & Production Foundations" instruction. These records supersede the domain, identity-provider and SMS-mechanism parts of the earlier entries below; everything else in those entries stands.

- **Official domains.** Marketplace `https://assamteamandi.com` (Studio at `/studio`, account at `/account`), admin `https://admin.assamteamandi.com`, API `https://api.assamteamandi.com`. `assammandi.com`, named in the 26 November entry below, is not an official domain. The origins live in `packages/config/domains.cjs`; with `DEPLOYMENT_ENV=production` the API, web and admin refuse to start unless their public origins match, and errors name the variable only. Staging and local hosts stay configurable. No DNS was changed, and the S79 Vercel presentation is untouched.
- **Better Auth is the sole marketplace identity provider.** The Supabase provider, its JWT verifier and dependencies were removed. `MARKETPLACE_AUTH_PROVIDER` may be empty or `better-auth`; any other value stops the API. Existing application users, company ownership and admin grants were preserved unchanged; an account created under the removed provider is attached to its Better Auth identity only through the explicit, confirmed `auth:link-existing` command, never automatically. Email verification cannot be bypassed and admin access is never granted automatically.
- **Native (Flutter) contract.** `POST /v1/auth/token` returns a short-lived bearer `{accessToken, tokenType, expiresAt}` for a verified account; `POST /v1/auth/token/revoke` ends that device session. Native tokens are only accepted as bearer credentials; web keeps the HttpOnly cookie session. Requests carrying both are refused.
- **PostgreSQL** remains the database; local development uses the project Docker container on host port 5433.
- **Media.** Cloudinary for approved public media (EXIF/GPS stripped on upload). Private evidence requires genuinely private storage: see D-16.
- **Email and SMS.** Account email uses SMTP; production requires `AUTH_EMAIL_DELIVERY=smtp` with complete TLS settings and fails closed otherwise. The SMS/DLT provider is configured later: production phone verification stays unavailable until a reviewed provider contract exists (no endpoints, DLT IDs, templates, sender IDs or response codes were invented).
- **Hosting** remains deferred; nothing was deployed.
- **Rates.** External reference prices (admin-published, source-attributed) and supplier quotes are separate records. The development-only reference snapshot was removed; no third-party prices were imported. Administrators can take down a published supplier quote with a recorded reason. D-11 and D-12 remain Open.
- **Knowledge Hub byline (owner decision, 16 December 2026).** Platform-authored educational articles show the public byline "Assam Tea Mandi Editorial Team" (JSON-LD `Organization`). The actual revision author, reviewer and audit history stay recorded internally, unchanged, and are not published. Today every article is written by platform editors in Admin, so no independently authored content exists to misattribute. A later phase adds configurable public author names, author profiles, guest contributors and genuine expert reviewers in Admin.

## Phase 3 S5 architecture and media decisions - 26 November 2026

Approver: project owner, attached Phase 3 S5 implementation instruction. The production main website is `assammandi.com` (`apps/web`); the separate internal admin website will be `admin.assammandi.com` (`apps/admin`, created in Phase 4). Both use the independent NestJS API and PostgreSQL. Admin identities require explicit provisioning, host-only sessions and API-enforced RBAC; public signup and manufacturer membership never confer admin authority. Cloudinary replaces the earlier proposed S3-compatible media vendor for production assets. Pending originals and derivatives require authenticated delivery; only explicitly approved media may become public. S4 private evidence continues to fail closed outside local development until malware scanning, authorized reviewer retrieval and retention controls exist. No domain or Cloudinary credentials are configured now. D-06 commercial product/media quotas remain open; S5 safety upload bounds do not set those quotas. Acceptance: additive migration and isolated tests, no pending public URLs, preserved approved media and database fingerprints, API contracts, and browser Studio checks.

Date of starter pack: 17 November 2026.

## Confirmed by project discussions and source PDF

- Assam Tea Mandi is a tea-industry B2B discovery and connection platform, not an e-commerce marketplace.
- Industry coverage includes manufacturers, estates, factories, tea brands, wholesalers, distributors, exporters and bulk suppliers.
- Guests may browse directories, products, profiles and approved public materials.
- Normal users must log in to initiate manufacturer contact; quick signup includes full name, email and phone. First-contact professional details include required purpose and optional company/location.
- Direct connection via WhatsApp, call, email, website and optionally an enquiry form. Original PDF gates contact destination access, including external website; decision may later be reconsidered.
- A business has a standardized company profile and dashboard, not a custom site builder.
- All public company profiles need admin approval. Verification is a separate process.
- Bookmarks, recently viewed, contact-click history, manufacturer analytics, team access, moderation, role isolation, audit and backups are part of overall feature backlog.
- The future Flutter/mobile app should use the same backend.
- Wholesale rate board and original tea education/blog content were requested as additions on 17 November 2026.

## Recommended defaults for implementation planning - not yet explicitly approved

- Start with India/Assam-focused categories and data, without preventing future geographic expansion.
- MVP includes a basic wholesale rate board with optional supplier-entered price, MOQ, SKU, grade and validity date; no price-based platform checkout.
- MVP includes a minimal admin-managed Knowledge Hub with a handful of sourced launch guides.
- Use a pnpm monorepo, Next.js web, NestJS API, PostgreSQL and S3-compatible media storage.
- Use Prisma for ORM, subject to technical confirmation.
- Start with PostgreSQL search and add specialist search only when evidence demands it.
- Defer manufacturer content-authoring rights, editorial contributions and paid sponsored content.
- Strong default: expired wholesale prices remain in history for the business but are not described as current to public users.

## Open choices to approve

| ID   | Question                                    | Recommended default                                                                                                                   |
| ---- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| D-01 | Launch geography                            | Assam/India-first                                                                                                                     |
| D-02 | Final public brand/domain                   | Approved 16 Dec 2026 (S81): Assam Tea Mandi at assamteamandi.com, admin.assamteamandi.com and api.assamteamandi.com                   |
| D-03 | Phone OTP at quick signup                   | 18 Nov 2026, mechanism superseded 16 Dec 2026 (S81): same-user phone OTP via Better Auth; SMS provider configured later               |
| D-04 | Identity provider                           | Superseded 16 Dec 2026 (S81): Better Auth (self-hosted) is the sole provider; email/password; PostgreSQL                              |
| D-05 | Required business evidence                  | Approved 26 Nov 2026: private business identity and representative authority evidence for publication; stronger separate badge review |
| D-06 | Free product/media quotas                   | Fair small-supplier allocation; exact limits TBD                                                                                      |
| D-07 | Public website links gated?                 | Preserve original PDF gate until explicitly changed                                                                                   |
| D-08 | Optional direct enquiry form                | Defer unless needed during pilot                                                                                                      |
| D-09 | Publication review policy for routine edits | Approved 26 Nov 2026: approved version remains public while changes await review                                                      |
| D-10 | Who may edit Knowledge Hub?                 | Admin/editor team only for launch                                                                                                     |
| D-11 | Who may publish wholesale price?            | Verified company owner/editor, with admin moderation rules                                                                            |
| D-12 | Rate expiry policy                          | Explicit validity interval, stale indicator or hide old quote                                                                         |
| D-13 | Premium subscriptions and sponsored results | After product validation, visibly labeled                                                                                             |
| D-14 | Launch manufacturers/buyer pilot            | Curated launch cohort before broad publicity                                                                                          |
| D-15 | Legal, privacy and marketplace disclaimers  | Specialist review before production                                                                                                   |
| D-16 | Private evidence storage vendor             | **Open.** Recommended: an S3-compatible private bucket in an India region, server-side encryption, signed short-lived reviewer URLs   |

## Decision update protocol

## Phase 3 publication decisions - 26 November 2026

Approver: project owner. D-05: Before a real supplier is published, an admin must privately review one applicable business identity document and evidence that the applicant may represent that business. Verification badges require a separate, stronger review; publication never grants a badge automatically. D-09: an approved public version stays visible while edits are drafted and reviewed separately. The existing approved row must not be overwritten by pending edits. These decisions authorize additive revision/evidence design and local implementation. They do not approve a storage vendor, production evidence handling, production credentials or public deployment. D-06 product/media quotas remain open.

Rationale: prevent unreviewed supplier claims and destination changes from appearing publicly while allowing businesses to keep a stable approved listing. Impacted work: Prisma revisions and private evidence metadata, tenant/admin APIs, standardized Studio UI, OpenAPI, and isolated authorization/publication tests. Acceptance requires no private evidence or pending fields in public APIs, no self-approval, explicit reviewer decisions and preservation of all existing published data.

## Local shipping authorization and Phase 3 ownership - 25 November 2026

Approver: project owner, attached Master Development & Shipping Execution Prompt. Local implementation through Phase 6 is authorized without routine milestone approvals. Production deployment, paid provisioning, credentials, live SMS and irreversible changes still require separate approval. This supersedes the historical Phase 2 statements below that Phase 3 work was unapproved.

Phase 3 S1 uses an explicit business-draft creation action by a dual-verified, active account to establish an OWNER membership. A buyer's profile company name grants no organization or admin permission. New businesses start private, unverified and unpublished. Membership checks remain in NestJS and the database has a composite organization/user membership key. Existing demo businesses receive no owner. The Studio API is versioned and remains independent of Next.js. Verification includes isolated guest/CSRF/cross-tenant tests, additive migration and a live-data preservation check; see docs/21_PHASE_3_S1_VERIFICATION.md.

D-05 evidence requirements, D-06 quotas and D-09 routine-edit publication policy remain open. Current Studio edits are limited to drafts/rejected records; changing an already approved contact destination disables that channel and returns it to draft. This conservative boundary does not decide the eventual live-revision workflow or approval evidence policy.

## Phase 1 final acceptance - 18 November 2026

Approver: project owner, explicitly accepted Phase 1 Public Marketplace & Discovery, including functional implementation, responsive layouts, visual polish and brand consistency. Marked Complete in plans/PHASE_TRACKER.md and docs/15_PHASE_1_VERIFICATION.md. Existing application functionality and PostgreSQL data are preserved. Verification evidence and screenshots remain in the Phase 1 reports.

At that point the owner authorized Phase 2 planning only. The initial Cognito/no-phone-OTP recommendation was not approved and is superseded by the Supabase decision below. No historical proposal authorizes cloud provisioning or implementation beyond the current milestone.

## Phase 2 architecture decision - 18 November 2026

**Subsequent owner approval:** M1 accepted; proceed with local M2 identity/session implementation, followed by account UI and supporting contact integration after foundation verification. The owner approved NestJS credential relay, opaque HttpOnly sessions with encrypted server-side provider tokens, Supabase email/password and mandatory dual confirmation. Dependencies and development types were separately approved for registry installation. The owner already owns an SMS/DLT service: do not purchase/select a replacement, request credentials or perform live delivery now. Preserve the existing database and Phase 1 evidence; review each additive migration on an isolated database first. No production provisioning, deployment or Phase 3 authorization.

Approver: project owner, attached Phase 2 Supabase Authentication & Database Architecture request. Supabase Auth replaces the earlier Cognito proposal. Email/password login; full name, email, password and phone required; both email and same-user phone SMS OTP confirmation mandatory. SMS delivery must be configurable through Supabase Send SMS Hook; Supabase remains the OTP generator/validator. D-03/D-04 are resolved accordingly. NestJS owns business authorization, users/profiles, contact intents/resolution, suspension, click events and privacy; Next.js/Tailwind and future Flutter preserve independent REST access.

PostgreSQL/Prisma remain; Supabase-managed PostgreSQL is the production preference. Preserve the existing Docker PostgreSQL database, all records/UUIDs and completed Phase 1 evidence. No cloud provisioning, live credentials/SMS, deployment, reset/reseed, destructive migration or Phase 3 work. Only M1 documentation, provider-contract/safe local proofs and non-destructive checks are authorized. M2 requires review/approval. Credential-relay/opaque-session implementation, provider budgets/DLT, reachable hook hosting and actual configured-project tests remain outstanding. See docs/17_PHASE_2_SUPABASE_ARCHITECTURE.md and docs/18_PHASE_2_M1_VERIFICATION.md.

The owner separately approved `pnpm --filter @assam/api add -D --save-exact standardwebhooks@1.3.0` for M1 offline signature/replay proof. This approves the exact dev verifier dependency, not live authentication or messaging.

## Phase 1 approvals - 17 November 2026

Approver: project owner in the Phase 1 implementation conversation. Approved the plan with these binding amendments:

- UUID internal identifiers; organization-scoped product slugs. Canonical web product URLs are `/companies/[companySlug]/teas/[productSlug]`. API product details use `/v1/companies/:companySlug/teas/:productSlug`; `/v1/teas` remains the cross-supplier directory. Reserve current and historical slugs; old URLs resolve to the current canonical URL through redirects.
- D-01: Assam/India-first taxonomy, extensible to other countries.
- Discovery-only migrations approved despite deferred identity provider and evidence policy. No user, membership, auth, private verification-case or contact-destination models in Phase 1.
- Publication approval and verification are independent. Demo companies remain unverified, visibly labelled and excluded from production public results. Development/staging remain noindex.
- Preserve the exact brand colors, Outfit/DM Sans and reusable Tailwind v4 components. No component library is approved.
- Proceed through Phase 1 milestones with tests and progress reports. Phase 2 remains unapproved. Other Open choices remain open.

Impacted files: Phase 1 Prisma schema/migrations, discovery API/DTOs, shared contracts, public web pages, environment validation, test fixtures and milestone documentation. Acceptance tests cover constraints, supplier scoping, historical slugs, publication visibility, demo exclusion, contact privacy, filters and browser accessibility/responsiveness.

For an approved choice, record: date, approver, decision, rationale, impacted files and acceptance tests. Never silently rewrite a previously confirmed product rule.

## Phase 0 approvals — 17 November 2026

Approver: project owner, explicitly approved in the implementation conversation.

| Choice         | Approved decision                                                      | Rationale                                                 | Files                                                                                | Verification                                                      |
| -------------- | ---------------------------------------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------ | ----------------------------------------------------------------- |
| Workspace      | pnpm workspaces                                                        | One TypeScript workspace for web, API and shared packages | package.json, pnpm-workspace.yaml, pnpm-lock.yaml                                    | Frozen install, workspace typecheck/build                         |
| ORM            | Prisma                                                                 | PostgreSQL schema and migration tooling                   | apps/api/prisma.config.ts, apps/api/prisma/                                          | Schema validation; database checks when local Docker is available |
| Local database | Docker Compose PostgreSQL with named volume and local-only credentials | Repeatable development without cloud services             | compose.yaml, .env.example, scripts/setup-local.mjs                                  | Compose validation, local connectivity and migration status       |
| Authentication | Defer provider; no working auth or permissive mock                     | Avoid committing to an unapproved identity provider       | Foundation API has only health and development documentation endpoints               | HTTP tests and route review                                       |
| Contracts      | OpenAPI with generated TypeScript types                                | Shared web/mobile contract independent of Next.js         | packages/contracts/, apps/api/scripts/export-openapi.ts                              | Regeneration, schema assertions and typecheck                     |
| Brand          | Exact six-color palette; Outfit headlines and DM Sans body             | Approved Modern Tea Market direction                      | docs/13_BRAND_DESIGN.md, references/Brand_Direction_Modern_Tea_Market.png, apps/web/ | Local shell screenshots; owner visual review remains required     |

These approvals do not resolve D-01 through D-15. D-04 remains open under the approved deferred-auth strategy. No domain models or real domain migrations are included; ID strategy and relevant identity/verification decisions remain prerequisites for those migrations.

### Approved local PostgreSQL port - 17 November 2026

Approver: project owner, explicitly approved project-local port 5433 in the implementation conversation. Map `127.0.0.1:5433:5432` in Compose and use host port 5433 in the local DATABASE_URL and `.env.example`. Preserve credentials, the existing PostgreSQL instance on port 5432, Windows permissions and Docker configuration. Rationale: an existing postgres process owns host port 5432. Impacted files: compose.yaml, ignored local .env, .env.example, README.md and verification/checklist documentation. Acceptance checks: Compose configuration validation, healthy container startup, local SELECT 1, Prisma schema validation and migration status. CI's isolated database mapping is unchanged. This approval does not authorize Phase 1.

# Phase 4 S1 implementation decision (28 November 2026)

The approved separate `admin.assammandi.com` frontend is implemented as `apps/admin` for local development. A PostgreSQL `AdminAccess` row is the sole platform-administrator grant in S1; it is not inferred from email, signup or organization ownership. NestJS checks it on every admin request after Supabase identity verification. The admin frontend uses a separate encrypted, host-only cookie and calls the API with a bearer token. No default privileged account was inserted; the manual provisioning command requires explicit operator, reason and confirmation. Read-only dashboard data and application queues are deferred. The Cloudinary environment audit confirmed root `.env` loading, server-only secrets and fail-closed provider selection. This is a local foundation, not live provider or deployment approval. See docs/29_PHASE_4_S1_VERIFICATION.md.

# S78 M3 scope note on D-11 (5 December 2026)

The owner's S78 M3 brief explicitly authorised one narrow case: **platform administrators may publish dated external wholesale reference prices**, attributed to a named public source. This record is separate from supplier rates. It does not resolve D-11 for supplier-published prices; that remains Open with its recommended default. Reference prices are never shown as a listed supplier's quote and never link to a cart or checkout. They stop appearing as current after their validity ends, which applies D-12's "explicit validity interval" default to this record only.

Reproducing a third party's rows needs the source's permission. That permission is not established, so no source rows are imported. Impacted files: `apps/api/prisma/migrations/202612050001_reference_rates/`, `apps/api/src/rates/reference-rate.*`, `apps/api/src/admin/reference-rate.controller.ts`, `apps/admin/src/app/reference-rates/`, `apps/web/src/components/rates/` and `apps/web/src/app/rates/page.tsx`. Acceptance tests: `apps/api/test/reference-rates.integration-spec.ts`, `apps/admin/test/reference-rates.spec.ts` and `apps/web/test/reference-board.spec.ts`. See `docs/91_S78_M3_EXECUTIVE_PRESENTATION_AND_RATES.md`.

# S82 decision record (26 December 2026)

## Approved by the owner (S82 continuation brief)

- **Roadmap.** The S78–S88 sequence is authoritative: S83 Manufacturer Studio completion, S84 Admin platform completion, S85 Marketplace content, legal pages and final UI/UX, S86 live integrations and staging, S87 security, accessibility, performance and launch QA, S88 real supplier onboarding and production launch. `docs/94` §10.1 and §11 are superseded and kept as history.
- **S82 scope.** Buyer accounts, account security and notifications, including the secure email-address change, minimal Admin review of deletion requests, notification verification and real-browser acceptance. Deletion stays review-only: no hard delete, and permanent deletion is gated on a retention policy (below).

## Proposed, awaiting owner confirmation (not applied in code)

None of these changes the table above. D-11, D-12, D-15 and D-16 stay **Open** until the owner confirms them.

- **D-11 / D-12 (proposed).** Verified manufacturers manage their own wholesale rates. Admin moderation and takedown with a recorded reason remain. Default validity is 7 days, configurable. The current rate policies are unchanged until this is confirmed.
- **D-15 (current text: "Legal, privacy and marketplace disclaimers | Specialist review before production").** Options:
  1. Specialist counsel drafts and reviews the Terms of Use, Privacy Policy (India DPDP Act 2023), marketplace disclaimer and cookie notice.
  2. The team drafts in S85 from a structured brief, using the product facts: no transactions, no payments, direct contact, the evidence review scope, and retention. Specialist review follows before S88 production.
  3. Launch with minimal disclaimers and review later. Not recommended.

  **Recommendation: option 2.** It keeps S85 moving and still meets "specialist review before production". The retention policy below should be settled in the same review.

- **D-16 (proposed).** Private evidence in S3-compatible private object storage in an India region, with server-side encryption and short-lived signed reviewer URLs. Provider undecided. Cloudinary stays for approved public media only.
- **S83 scope (proposed).** Team invitations and organization roles, manufacturer contact analytics, full notification integration, Studio decision emails (wired; live delivery from S86), and the remaining Studio workflows.
- **S84 scope (proposed).** Admin Users, Audit Logs and Settings, Admin contact analytics, operational deletion management (final processing once retention is approved), and moderation completion.

## Retention decisions required before deletion processing (R-1 to R-6)

Approval in Admin today records a decision only: the account stays closed and nothing is erased. Status Completed is unreachable. The owner must decide:

- **R-1** How long an approved request waits before erasure (proposed: 30 days, so mistakes can still be cancelled).
- **R-2** What is erased versus kept: saved suppliers and teas, notifications, preferences, professional profile, email-change requests, and contact clicks and selections. Proposed: erase all of these, and keep supplier-side aggregate counts only.
- **R-3** Audit and business records are kept: security events, admin grant history, deletion-review history, and verification and moderation actions. Proposed: keep the `AppUser` row as a tombstone (name, email and phone replaced; foreign keys stay valid), so no record loses its actor.
- **R-4** Sign-in identity: delete the credential, sessions and `SelfHostedUser`, and allow the email address and phone to be reused afterwards (proposed: yes).
- **R-5** Backups: how long erased data may persist in backups (proposed: until normal backup rotation, stated in the Privacy Policy).
- **R-6** Who may run final processing, and whether a second administrator must confirm (proposed: two-person rule, in S84).
