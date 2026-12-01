# Technical Architecture

Phase 3 S5 owner decision, 26 November 2026: production uses `assammandi.com` for the existing Next.js marketplace/account/Studio app (`apps/web`) and `admin.assammandi.com` for a separate future Next.js admin app (`apps/admin`, to be built in Phase 4). Both use the independent NestJS `/v1` API; sessions are host-only and do not grant cross-app privileges. The API must enforce explicit admin provisioning and RBAC. Cloudinary is the approved production media provider. Pending media uses authenticated delivery, and only approved media may be exposed publicly. Private business evidence remains fail-closed until storage, scanning, reviewer retrieval and retention controls are verified. No production domains, credentials or services were configured by this decision.

Phase 4 S1 implementation, 28 November 2026: `apps/admin` now exists on local port 3001. Its server-owned, encrypted host-only cookie is independent of `apps/web` sessions. It obtains Supabase identity tokens server-side, and the NestJS `/v1/admin/me` endpoint verifies a bearer identity and an explicit unrevoked `AdminAccess` grant. Only `dashboard:read` is exposed in S1. Admin review actions and metrics remain future work; no administrator is provisioned by migration or signup. Root `.env` supplies local API, Prisma and Next configuration; deployment runtime variables take precedence. See docs/29_PHASE_4_S1_VERIFICATION.md.

Phase 2 local update (23 November 2026 review): independent NestJS now owns the provider adapter, JWT/default-deny guards, opaque PostgreSQL sessions, encrypted provider credentials, CSRF, profile and contact authorization. Next.js account pages use an allowlisted same-origin relay; Flutter can use verified bearer JWTs and the native intent adapter. No Supabase browser persistence or direct frontend database access was introduced. Real provider/phone safety/operational acceptance is pending; see docs/20_PHASE_2_LOCAL_WEB_VERIFICATION.md. Existing discovery services and supplier-scoped URLs remain.

## Goals

- One secure backend API that serves public website, manufacturer/admin dashboards and a future Flutter mobile app.
- Search-friendly public pages, mobile speed, modular code and operationally simple launch.
- Hard separation of public content, company-private data and user-private identity.
- No microservices until measured scale or independent team ownership justifies them.

## Proposed monorepo

assamteamandi/

- apps/web: Next.js App Router and Tailwind UI.
- apps/admin: separate Next.js admin UI on `admin.assammandi.com` (Phase 4; not created in S5).
- apps/api: NestJS REST API with OpenAPI.
- packages/contracts: shared API types/contracts, validation or generated client.
- packages/config: shared tsconfig, formatting/lint conventions.
- docs and plans: current product/engineering source of truth.

Use pnpm workspaces. Do not create code-generation dependencies until scoped and chosen in the Phase 0 plan.

## Domain modules

1. Auth: OIDC integration, login callbacks, claims, verification, protected contact permissions.
2. Users: identity profile, professional purpose, favorites, recent views, privacy settings.
3. Organizations: legal/trading identity, memberships, company roles and lifecycle.
4. Catalog: tea types, grades, teas, brands and product media.
5. Rates: wholesale rate entries, validity, availability and quote disclaimers.
6. Discovery: company/product/rate search and controlled taxonomy.
7. Contact: short-lived intents, authorized destinations, click events.
8. Media: object storage, upload validation and moderation metadata.
9. Moderation: approvals, correction requests, verification and audit.
10. Editorial: Knowledge Hub articles, sources, reviews and publication.
11. Analytics: privacy-minimized views, searches, rate/product interest, CTA clicks.

## Network boundaries

- Browser -> Next.js web for public SSR and app UI.
- Web and later Flutter -> versioned NestJS JSON REST API.
- API -> PostgreSQL, Cloudinary protected media storage and approved external providers.
- Media delivery -> CDN/public transformed assets, private evidence served through authorized signed access only.

API schemas must be usable by mobile without Next.js cookies, page routes or server actions as the sole access pattern.

## Data and search

PostgreSQL with proper foreign keys, uniqueness, lifecycle states, migrations, indexed filters and transaction boundaries. Initial search can use PostgreSQL full text and relevant indexes. Audit before introducing Elasticsearch/Meilisearch or separate queues.

Media object storage must separate public logos/product images from confidential verification evidence. Validate file type, size, dimensions and actual content server-side before publication.

## Authentication

Owner decision, 18 November 2026: Supabase Auth with email/password, required full name/email/password/phone and mandatory email plus same-user SMS phone confirmation. Supabase owns credentials/challenges; NestJS owns application authorization, local users, suspension, purpose and contact access. Next.js-only identity/business rules and custom password/OTP verification are not permitted. Proposed opaque server-side web sessions require an approved NestJS credential-relay boundary; default Supabase SSR token cookies are not assumed equivalent. Flutter uses Supabase-issued identities and independent NestJS bearer REST APIs. See docs/17_PHASE_2_SUPABASE_ARCHITECTURE.md; only Phase 2 Milestone 1 is authorized, with no live configuration or migrations.

## API practices

- REST endpoints under /v1, documented with OpenAPI.
- DTO/input validation, bounded pagination, structured error responses.
- Permission and organization-scope checks on every private read/write.
- Public approved listing endpoints separate from private studio/admin endpoints.
- Rate limiting for auth, search, contact intents and upload.
- Idempotent or deduplicated event processing where relevant.
- Request IDs and redacted structured logs.

## Operational baseline

- Docker Compose for local PostgreSQL and any approved local dependencies.
- One-command local dev, lint, typecheck, tests and builds.
- CI checks on pull requests.
- Preview/staging before production; no production write from local tests.
- Database migrations reviewed and backup/restore verified.

## Future mobile compatibility

Flutter will use /v1 auth/profile/discovery/contact/catalog endpoints with the same permission checks, document types and errors. Keep presentation strings and domain logic outside the browser-only layer.

## Why this over a pure Next.js backend?

The future mobile app should not require rewriting business logic hidden inside route components. A standalone modular API yields a clear integration contract and preserves independent web/mobile release cycles.
