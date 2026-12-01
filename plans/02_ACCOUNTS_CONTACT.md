# Phase 02 - User Accounts and Direct Contact

**Owner direction, 18 November 2026:** Supabase Auth replaces the previous Cognito recommendation. Email/password login; full name, email, password and E.164 phone required; both email confirmation and phone SMS OTP confirmation mandatory. PostgreSQL/Prisma/NestJS/Next.js remain. Supabase-managed PostgreSQL is the production preference; the existing Docker application database remains local.

**Current authorization, 18 November 2026:** M1 passed owner review. Implement M2 locally, then account UI and supporting API/contact integration after foundation verification. Additive migrations must pass against an isolated database first. The owner has already purchased SMS/DLT; do not request credentials, select another provider or send SMS now. No cloud provisioning, deployment, destructive database operations or Phase 3. Detailed architecture: [architecture specification](../docs/17_PHASE_2_SUPABASE_ARCHITECTURE.md). Historical M1 checks: [proof report](../docs/18_PHASE_2_M1_VERIFICATION.md).

## 1. Scope and ownership

Supabase owns passwords, credential validation, email challenges, phone OTP generation/expiry/verification, signing keys and provider sessions. NestJS remains the independent application backend: JWT/session authorization, local users, purpose profiles, account suspension, intent ownership, contact permissions/resolution, CTA clicks, privacy and audits. Next.js owns branded presentation and an allowlisted same-origin API proxy, not marketplace permission rules. Flutter uses the same REST resources later.

Keep discovery routes, UUIDs, slug history, public DTOs, approved palette, Outfit/DM Sans and Tailwind v4. Fictional companies remain labelled, unverified and non-contactable. No dashboards, organization membership workflows, enquiry forms, favorites, wholesale transactions, payments, rates or blogs in this phase.

## 2. Approved web session architecture

Preserve **opaque HttpOnly web cookies with encrypted server-side token storage**, rather than adopting token-bearing Supabase SSR cookies. Supabase's default SSR session uses access/refresh-token cookies; making those HttpOnly would still not make them opaque server-side sessions.

Custom forms submit registration/login/password/OTP bodies over HTTPS to NestJS via the same-origin Next.js proxy. NestJS calls Supabase Auth with a request-scoped SDK client configured with no persistent browser storage, no URL session detection and controlled refresh. No application password database, independent OTP validator or replacement token issuer. Request/response bodies, cookies, authorization headers, OTPs, email-link tokens and passwords are redacted across both servers and monitoring.

**Meaningful trade-off:** unlike the old hosted-login proposal, application servers now transiently process passwords and OTPs. Approve this credential-relay/session boundary before implementing it. M1 only documents/tests contracts; no auth controller or session store is mounted. The alternative is a browser Supabase client with token-bearing storage/cookies, which changes the previously proposed security model and is not silently adopted.

After authentication NestJS stores encrypted Supabase access/refresh credentials under a random, rotated web session ID. The browser sees only a host-only HttpOnly, Secure, SameSite=Lax cookie. A local HTTP exception applies only on loopback. PostgreSQL-backed session storage, CSRF tokens/Origin checks and exact-origin proxy rules apply to cookie-authenticated writes. Never forward cookies to caller-selected API hosts. Proposed absolute/idle limits remain 8 hours/30 minutes, with serialized refresh and atomic replacement of rotated tokens. Enforce application limits even if the chosen Supabase plan does not offer equivalent provider session controls.

JWT API access validates the configured project issuer, authenticated audience, pinned asymmetric signing algorithm/JWKS, expiry/not-before, valid user subject and non-anonymous user identity. Reject anon/service-role/secret-key credentials as end-user authorization. Do not carry Cognito `token_use`/`client_id`/custom-scope assumptions into Supabase's ordinary user tokens. `role=authenticated` is not an organization/admin role. Fetch an authoritative Supabase user for verification/security-sensitive checks; signature validation alone cannot establish current phone/email confirmation or account revocation.

Map `(project issuer, Supabase user UUID)` uniquely to a separate local application UUID. Never auto-link users by email/phone. Check local suspension/deletion-pending state on every private request. Reject conflicting bearer/session identities. Supabase outage or unverifiable provider status fails closed for private actions; public browsing is independent.

## 3. Required registration and same-user phone confirmation

1. Guest selects a supplier/product/channel; create an owned, expiring intent containing UUIDs and safe return context, never a destination.
2. Branded registration requires full name, email, password and E.164 phone. Validate Unicode names, bounds and international numbers; default the country selector to India. Forward email/password to Supabase signup. Store full name and pending phone only as untrusted onboarding input associated with the signup attempt. Do not assume supplying email and phone together to `signUp` verifies/attaches both identities.
3. Supabase confirms email using an allowlisted branded callback. Use a server-managed PKCE exchange or explicit email-code confirmation so access/refresh tokens never land in browser URL fragments or persistent storage. Disable auto-confirm. Email link scanners must not accidentally consume a confirmation on an unprompted GET; use a confirmation landing step and suppress query/body logging.
4. Require sign-in after confirmation if no valid matching session exists. Read the authoritative user and capture its stable UUID. Full registration is not complete yet; this is a restricted verification session, with no contact permission.
5. Under that same user's session call authenticated `updateUser({ phone: normalizedPhone })`, which starts a **phone-change** confirmation. Submit the code via `verifyOtp({ phone, token, type: 'phone_change' })`. Re-read the user; returned session/user UUID must match the captured UUID, email must remain confirmed, confirmed phone must equal the requested normalized phone, `phone_confirmed_at` must be present and no change may remain pending. Discard/revoke an unexpected identity result. Never call phone `signUp`, phone `signInWithOtp`, an admin auto-confirm operation or external OTP verification to complete this journey.
6. Supabase alone generates, expires and validates the code. The SMS service only delivers the supplied code. Success from the SMS API or hook is not phone verification. Neither `user_metadata.phone_verified`, `user_metadata.email_verified` nor generic `confirmed_at` proves dual confirmation. Use authoritative `email_confirmed_at`, `phone_confirmed_at` and current verified values.
7. Only then bootstrap/reconcile the local User with required full name/email/phone and provider-confirmed timestamps. No password, OTP, refresh token or guessed verification flag belongs in the User record. A phone collision triggers a safe recovery/support path, never account merging. Supabase primary phone uniqueness needs owner acknowledgement for shared business numbers.
8. Collect purpose once before first contact; company/city stay optional. These profile fields convey no privileges.
9. Resume the proven original intent and show the exact supplier/product/channel. Require an explicit user confirmation to resolve/open only that destination. Preserve context through verification, refresh, recovery/cancellation/retry while unexpired; recreate expired intents only after confirmation.

Direct calls to public Supabase signup may create incomplete provider identities. Mandatory application registration fields and both verifications must still gate local bootstrap/contact in NestJS. Do not claim arbitrary metadata is provider-enforced proof. A Before User Created policy hook is optional hardening requiring a separate feature/configuration review, not assumed available or implemented.

## 4. Login, refresh, recovery, changes and logout

Login uses email/password through NestJS to Supabase. Incomplete users resume email/phone verification rather than gaining contact rights. Fresh verified status is checked before sensitive contact use. Password recovery uses Supabase's reset challenge, a safe callback and a recovery-only session until password replacement succeeds. Protect recovery, resend and change routes against enumeration, CSRF and abuse; reauthenticate security changes. Recovery must not silently clear the phone gate or transfer another user's intent.

Refresh uses the session's encrypted provider refresh token through the Auth SDK, under a per-session lock; atomically store returned credentials before releasing it. Supabase refresh tokens rotate; bound retries/concurrency and fail closed on invalid/revoked sessions. Logout first invalidates the local session/cookie, then requests the selected Supabase sign-out scope; track provider failure without restoring local access. Offline JWT verification has a revocation window, so short token lifetime plus online provider status/session checks and immediate local suspension remain necessary.

Phone changes always require another same-user phone-change OTP; never copy a previous timestamp onto a new number. Email changes remain provider-confirmed and do not accept a client `verified` flag. Reconcile local mirrors only after provider success; handle partial failures idempotently. Keep account/profile/security routes noindex, no-store and outside shared caches.

## 5. Contact service and privacy requirements retained

Public pages expose channel type/label only. Private contact records belong to the supplier; an optional product must belong to the same supplier via composite FK and service checks. Anonymous intents require strong session/possession binding; UUID knowledge alone is not authorization. After login rotate sessions and transfer intent ownership atomically to the matching authenticated user. Proposed intent TTL is 30 minutes, not silently extended by resends or auth redirects.

Resolve checks both current verifications, full name/profile purpose, active local account, intent ownership/expiry, current organization/product publication, channel approval/activity and destination safety. Demos never resolve. A formerly valid target that is suspended, removed or changed is revalidated at resolution. Return selected destination only with no-store/no-referrer protections. Validate tel/mailto/WhatsApp/HTTPS URLs, prevent CRLF/open redirects/SSRF, and never fetch arbitrary contact URLs from the server.

WhatsApp text is editable and includes public supplier/product context only. Never insert registered user phone/email automatically. Idempotent CTA events describe clicks, not delivered messages, calls, leads or sales. Keep minimal private audit data, no OTP/destination/token contents. Proposed retention/exports/deletion policies remain approval items before real pilot PII.

## 6. Planned data and API changes, not implemented in M1

Additive Prisma-owned application entities: User, ProfessionalProfile, WebSession, ContactChannel, ContactIntent, CTAEvent, minimal SecurityAuditEvent and a short-lived SMS delivery deduplication ledger. Identity maps to a provider UUID without an FK/trigger into Supabase `auth.users`, so local application PostgreSQL can remain independent. No Prisma ownership of `auth`, `storage` or Supabase platform internals. No migration/reset/reseed in M1.

Planned `/v1` routes:

| Group            | Endpoints and boundary                                                                                                                         |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Web credentials  | POST `/auth/register`, `/auth/login`, `/auth/logout`; opaque cookie adapter, never return provider tokens to web JS                            |
| Email/recovery   | POST `/auth/email/resend`, `/auth/email/confirm`, `/auth/recovery/request`, `/auth/recovery/confirm`; approved PKCE callback if selected       |
| Same-user phone  | POST `/auth/phone/request`, `/auth/phone/resend`, `/auth/phone/verify`; restricted authenticated session, expected UUID/phone binding          |
| Own account      | GET `/me`, POST `/me/bootstrap`, PATCH `/me`, PUT `/me/professional-profile`; actor from validated session/bearer only                         |
| Safe options     | GET `/companies/:companySlug/contact-options`; channel types only, publication/demo guards                                                     |
| Intent lifecycle | POST `/contact/intents`; GET `/contact/intents/:id`; POST `/:id/claim`, `/:id/cancel`, `/:id/resolve`; owner/proof and both-verification gates |
| SMS hook         | POST `/auth/hooks/send-sms`; Standard Webhooks signed raw-body verification, not a browser auth cookie or publicly usable SMS endpoint         |

Detailed DTO/error schemas and generated OpenAPI/TypeScript follow only in approved implementation. Preserve current public APIs. Retain documented 401/403/404/409/422/429 and structured completion/verification/expiry errors without private-resource enumeration. Do not add a mobile password-proxy endpoint that emits tokens under the web contract; future Flutter authenticates with Supabase and calls protected NestJS REST with its access token.

## 7. Custom branded screens and Flutter compatibility

Design `/register`, `/login`, `/account/verify-email`, `/account/verify-phone`, recovery/password-reset, `/account/professional-profile`, `/account` and `/contact/continue/[intentId]` states using the approved components/tokens. Required/optional fields, resend countdown, expired/invalid code, retry, provider outage, duplicate phone and cancelled intent states must be explicit. Password/OTP inputs must avoid analytics capture; support password managers, appropriate autocomplete and an accessible single OTP field rather than inaccessible forced digit boxes. Never show success before Supabase confirms it.

Preserve keyboard focus/errors, reduced motion, browser back navigation and widths 320/360/375/390/430/768/1024/1440. No UI or authentication implementation in M1 while the credential-relay trade-off awaits approval.

Flutter later uses Supabase Auth email/password and the same-user update/phone-change flow, with secure OS-backed credential storage rather than an assumed SDK persistence default. Native email/recovery app links must be registered and tested. NestJS bearer authorization, local suspension, dual verification, profile and intent rules remain identical. This is Auth API/JWT integration; Supabase OAuth-server client registration and hosted Cognito/OIDC-login assumptions are not prerequisites.

## 8. Milestones and acceptance

| Milestone           | Deliverables                                                                                                                           | Exit                                                                                     |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| M1 - current        | Revised architecture/configuration/cost review, offline signed-hook/provider contract proof as permitted, non-destructive local checks | Document actual results and unverified cloud flows; stop for review                      |
| M2 - after approval | Approved SDK/session dependencies, reviewed additive migrations, JWT verifier and isolated identity/session foundation                 | No permissive mocks; test crypto/issuer/identity separation and data preservation        |
| M3                  | Registration, email confirmation, same-user SMS confirmation, login/refresh/recovery and suspension                                    | Actual approved development-project flows pass; local and remote failures recorded       |
| M4                  | Private channels/intents/resolve, purpose profile and click privacy                                                                    | Cross-user/tenant, expiry, suspended targets, malformed URLs, demos and idempotency pass |
| M5                  | Branded account/contact UX, profile changes, mobile/API contracts                                                                      | Existing marketplace regression, accessibility and all eight widths pass                 |
| M6                  | Final security, retention/operational handoff and owner review                                                                         | Actual provider tests plus automated security suite; no Phase 3 work                     |

Required tests: forged/expired/wrong-project JWT and service keys rejected; incomplete email/phone and forged metadata denied; no duplicate email/phone identities; exact UUID retained through phone change; resend/expiry/attempt limits; modified/stale webhook signatures and replay/duplicate handling; provider HTTP 200 application errors/timeouts; no accepted receipt treated as verification; CSRF/fixation/refresh races/logout; cross-user/tenant reads/writes; no public destination/contact/OTP/token leakage; exact intent restoration; safe deep-link fallback; no supplier disclosure of registration contacts.

Local mocks deliver to an isolated in-memory test sink only; they do not validate Supabase OTPs, mint sessions or mark phones verified. Live claims require a real, explicitly configured development project and separately approved messaging tests. Missing credentials are blocked checks, never silently passing tests.

## 9. Approvals still required

- NestJS credential relay plus opaque server session architecture, callback/PKCE strategy and proposed session limits.
- Supabase project/region/plan, approved email domain/SMTP, signing configuration and budget; no provisioning yet.
- SMS provider and exact DLT entity/header/template mapping, approved HTTPS hook hosting, international-recipient policy and spending caps. MSG91 Flow is a candidate, not a purchased/connected service.
- OTP/resend/attempt limits, phone-number collision/shared-number policy, recovery verification and retention/legal/privacy wording.
- Separate local Supabase Auth tooling, or an approved hosted development project plus secure reachable hook; neither replaces local application PostgreSQL.
- Any new dependencies requiring network installation, and real email/SMS test recipients/sends. No live SMS is authorized.

Supabase Auth, credential relay and opaque sessions are approved for local implementation. SMS/DLT has already been purchased; historic provider comparisons above are not a request to purchase/configure a replacement. External configuration and real-provider verification remain final integration tasks, separate from implemented code and offline evidence.

## 10. Current implementation notes

23 November review: local account UI and supplier contact service are implemented and verified by 40 unit, 44 isolated integration and 52 browser tests. All nine account/contact surfaces and seven marketplace surfaces were checked at all eight widths in two engines. Local code verification is not live M3/M6 completion. See [current report](../docs/20_PHASE_2_LOCAL_WEB_VERIFICATION.md) for screenshots and explicit remaining provider/owner acceptance tasks. No Phase 3 work is authorized.

- M1 accepted by owner; M2 implementation authorized, including the maintained Supabase/JWT/session dependencies and development types (explicit registry-install approval received).
- M2 adds only application identity/session tables; no modifications to Phase 1 discovery tables or Supabase internals.
- Supabase's documented duplicate-pending-phone issue can mutate the wrong provider account before a UUID check. Both phone-change operations fail closed **before any provider mutation**. Local phone reservations alone are insufficient against direct provider calls. No production bypass or fixed OTP is available. Enabling this requires an independently verified upstream safety guarantee; until then the API and UI report phone verification unavailable.
- Local tests use strict isolated provider fixtures and real JWT cryptography. They do not establish live email, OTP or recovery acceptance. See docs/19_PHASE_2_M2_VERIFICATION.md for actual results.
