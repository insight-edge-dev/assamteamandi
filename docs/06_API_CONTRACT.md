# Proposed REST API Contract (/v1)

## Implemented Phase 2 local API (23 November 2026 review)

The generated OpenAPI file in `packages/contracts/openapi.json` is the current source of DTO/route truth; the older inventory below also lists future features. All runtime routes are served by independent NestJS. Authentication/provider acceptance is still pending live integration.

| Boundary                      | Implemented routes                                                                                                            |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Public account state          | GET `/v1/auth/status`, `/auth/csrf`, `/auth/context` (session-owned onboarding values only; no-store)                         |
| Credential relay              | POST `/v1/auth/register`, `/auth/login`, `/auth/logout`                                                                       |
| Email / recovery              | POST `/v1/auth/email/resend`, `/auth/email/confirm`, `/auth/recovery/request`, `/auth/recovery/confirm`                       |
| Restricted phone adapter      | POST `/v1/auth/phone/request`, `/auth/phone/resend`, `/auth/phone/verify`; currently fail before any unsafe provider mutation |
| Own account                   | GET/PATCH `/v1/me`, POST `/v1/me/bootstrap`, PUT `/v1/me/professional-profile`                                                |
| Safe public contact options   | GET `/v1/companies/:companySlug/contact-options`; channel types only, no destinations                                         |
| Browser-bound selections      | POST `/v1/contact/intents`, GET `/v1/contact/intents/:id`, POST `/:id/claim`, `/:id/cancel`, `/:id/resolve`                   |
| Bearer-only native selections | POST `/v1/contact/mobile-intents`, GET `/v1/contact/mobile-intents/:id`, POST `/:id/resolve`                                  |

Web writes require opaque-session CSRF and exact Origin checks. The Next.js `/api/account/*` adapter permits only these explicit account/contact paths/methods, a fixed configured upstream, bounded JSON bodies and selected session cookies. It does not forward arbitrary browser bearer headers, targets or redirects. The native adapter validates Supabase user JWTs directly; no provider tokens are returned under the web contract.

Contact resolution requires current dual verification, full identity, active account, professional purpose, ownership/expiry, current publication and active approved channel revision. Fictional demo suppliers cannot resolve. Outcomes include 401, 403, intentionally undisclosed 404, 409 state conflicts, 410 expired/cancelled intent, 422 DTO validation, 429 throttling and 503 unavailable provider/safety configuration. Private responses are no-store; resolutions additionally use no-referrer. No SMS hook is mounted in this local implementation.

This is an endpoint inventory, not a ready OpenAPI schema. Codex must formalize DTO schemas and status/error codes during implementation, then generate OpenAPI documentation and typed clients.

Phase 2 M1 update, 18 November 2026: Supabase Auth is selected with mandatory email and same-user phone confirmation. The proposed auth/verification/session and hook routes are in plans/02_ACCOUNTS_CONTACT.md and docs/17_PHASE_2_SUPABASE_ARCHITECTURE.md. They are not implemented or added to generated contracts in M1. NestJS remains the authorization source for both web and future Flutter clients; existing discovery contracts remain unchanged.

## Public read-only

GET /v1/companies?q=&region=&role=&verified=&page=&limit=
GET /v1/companies/:slug
GET /v1/teas?q=&type=&grade=&origin=&page=&limit=
GET /v1/companies/:companySlug/teas/:productSlug
GET /v1/taxonomy/roles
GET /v1/taxonomy/tea-types
GET /v1/taxonomy/grades
GET /v1/taxonomy/regions
GET /v1/rates?grade=&region=&price_max=&page=&limit=
GET /v1/rates/:id
GET /v1/articles?category=&tag=&q=&page=&limit=
GET /v1/articles/:slug

These return only published, approved, non-sensitive data and no contact destinations that are intentionally gated.

Phase 1 approved routing amendment: company and product slugs are resolved through reserved slug-history records. Detail responses contain current canonical slugs; web routes permanently redirect old supplier/product URLs. Products remain unique within their supplier and retain stable UUIDs. Public discovery also exposes GET /v1/taxonomy (the combined taxonomy bundle), GET /v1/taxonomy/processing-methods and approved fixture artwork through GET /v1/media/:id. OpenAPI in packages/contracts/openapi.json is the concrete Phase 1 contract, including bounded filters, pagination and response schemas. Development/staging demos are labelled and unverified; production public queries exclude them across lists, details, aliases and media.

## Normal user / account

GET /v1/me
PATCH /v1/me
PUT /v1/me/professional-profile
GET /v1/me/favorites
POST /v1/me/favorites
DELETE /v1/me/favorites/:id
GET /v1/me/recent
GET /v1/me/contact-events
DELETE /v1/me/history (policy-controlled)

User identity is supplied by the validated auth session/token, never by a user_id field from a client request.

## Direct contact

POST /v1/contact/intents
POST /v1/contact/intents/:id/resolve

Create accepts organization, optional product/rate and selected channel. Resolve checks authenticated normal user, completed purpose, company and channel status, rate limiting and short expiry, then returns an appropriate safe destination. Store CTA click event without automatically forwarding user registration data.

## Company Studio (authenticated organization membership)

POST /v1/studio/organizations
GET /v1/studio/organizations/:id
PATCH /v1/studio/organizations/:id
POST /v1/studio/organizations/:id/submit
GET /v1/studio/organizations/:id/approval-status
GET /v1/studio/organizations/:id/analytics
GET /v1/studio/organizations/:id/teas
POST /v1/studio/organizations/:id/teas
PATCH /v1/studio/organizations/:id/teas/:teaId
POST /v1/studio/organizations/:id/teas/:teaId/archive
GET /v1/studio/organizations/:id/rates
POST /v1/studio/organizations/:id/rates
PATCH /v1/studio/organizations/:id/rates/:rateId
POST /v1/studio/organizations/:id/rates/:rateId/archive
GET /v1/studio/organizations/:id/media
POST /v1/studio/organizations/:id/media/upload-intent
PATCH /v1/studio/organizations/:id/contact-channels/:id
POST /v1/studio/organizations/:id/members/invite (follow-up phase)

All routes enforce membership and role capability on every request.

## Admin

GET /v1/admin/organizations/pending
POST /v1/admin/organizations/:id/approve
POST /v1/admin/organizations/:id/request-changes
POST /v1/admin/organizations/:id/reject
POST /v1/admin/organizations/:id/suspend
GET /v1/admin/verifications/pending
POST /v1/admin/verifications/:id/decide
GET /v1/admin/reports
POST /v1/admin/reports/:id/resolve
GET /v1/admin/analytics
POST /v1/admin/articles
PATCH /v1/admin/articles/:id
POST /v1/admin/articles/:id/submit
POST /v1/admin/articles/:id/publish
POST /v1/admin/rates/:id/moderate

## Error and security conventions

- Public list endpoints paginated and bounded.
- 401 unauthenticated, 403 insufficient permission, 404 missing or intentionally undisclosed, 409 state conflict, 422 invalid field input, 429 rate limited.
- Avoid disclosing whether a hidden private resource exists to unauthorized callers.
- All writes require validation, immutable server-derived actor identity and audit on sensitive changes.
- Use stable, documented error_code and request_id fields.
- Version endpoints consistently; maintain old contract for published mobile clients when possible.
- Never treat UI-only guards as sufficient.

## Contract-test scenarios

1. Guest browsing public companies/teas/articles/rates succeeds.
2. Guest resolving a protected contact destination returns 401; raw contact destination not leaked.
3. Registered user without purpose is directed to completion; no contact destination returned.
4. Registered user with purpose resolves exact original company/product/channel when active.
5. Member of organization A cannot read/update organization B's private resources.
6. Published but unverified company is not assigned a verified badge.
7. Expired rate is excluded from current rate search and cannot masquerade as valid.
8. Draft/rejected article never appears in public article list.
