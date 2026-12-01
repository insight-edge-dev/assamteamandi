# Self-hosted authentication foundation

**28 November 2026 · Isolated foundation verified · Cutover pending**

## Library and compatibility

- Pinned Better Auth 1.7.28, the current stable release at verification. Its supported core server API and Prisma adapter ran against Prisma and Prisma Client 7.10.1 on PostgreSQL 17.7 with Node 24.11. NestJS 11.2.10 keeps the existing controller and guards. Better Auth is called directly on the server without the community NestJS integration package. [Better Auth release](https://github.com/better-auth/better-auth/releases/tag/v1.7.28) · [Prisma adapter](https://better-auth.com/docs/adapters/prisma) · [NestJS integration](https://better-auth.com/docs/integrations/nestjs)
- The proof exercises email/password, email verification links, PostgreSQL-backed sessions, signed bearer sessions for a future mobile API, and password recovery. Both Next.js 16.4.6 apps retain their existing auth clients. A bearer session was tested on the server, before NestJS and Flutter integration. [Email/password API](https://better-auth.com/docs/authentication/email-password) · [Bearer support](https://better-auth.com/docs/plugins/bearer)
- Better Auth documents that its built-in phone OTP flow does not guarantee strictly single-use acceptance under concurrency. The foundation uses a PostgreSQL transaction for consumption and ownership instead. [Phone OTP concurrency guidance](https://better-auth.com/docs/plugins/phone-number#consume-an-otp-on-the-server)
- The production dependency audit flagged Effect 3.20.0 through Prisma 7.10.1. A scoped pnpm override pins the upstream fix, Effect 3.22.1. The repeated production audit reported zero known vulnerabilities. [Effect advisory](https://github.com/advisories/GHSA-7589-6fvf-x4pw) · [Prisma tracking issue](https://github.com/prisma/orm/issues/31172)

## Implemented

- The reversible boundary is a server-side foundation with no HTTP routes mounted. It provides hashed credentials, email verification, database sessions with an eight-hour absolute lifetime, server-side logout, single-use password recovery with a hashed token identifier, and revocation of existing sessions on reset.
- Phone verification requires an email-verified signed session. Six-digit random codes have a five-minute lifetime, a five-attempt limit, a 60-second cooldown and a five-per-day limit per account and per destination. PostgreSQL serializes verification and phone claims. The challenge stores a keyed digest and nonce. The phone number is persisted as a verified attribute only after the claim succeeds.
- The protected lookup requires both verifications, an explicit link to an active `AppUser`, and matching verified contacts. It returns the existing application identity, including the legacy issuer and subject used by contact intents. Real account linking and provisioning remain for the cutover work. The foundation never grants admin access.
- Code defines the email link delivery and SMS code delivery interfaces. Test delivery is in-memory and instantiated only by an integration test that requires a disposable PostgreSQL database on port 5433. The running API has no test delivery path or new auth provider registration.

## Database preservation

- Migration `202611280002_self_hosted_auth` adds `SelfHostedUser`, `SelfHostedSession`, `SelfHostedAccount`, `SelfHostedVerification`, `SelfHostedPhoneChallenge` and `SelfHostedPhoneQuota`. The optional unique foreign key to `AppUser.id` preserves the existing application ID. All six tables are new.
- Created a custom-format backup of the project database on port 5433 and restored it into a disposable database. The 30 existing tables matched by row count and content fingerprint after restore, after applying the migration SQL to the copy, and on the project database. Eight organizations and 24 products remained. The source had zero application users, organization memberships and contact intents. An isolated integration fixture verified that linking an existing user preserves its ID, owner membership and contact-intent ownership.
- Backup evidence is in `tmp/auth-foundation-before-604e41d33d86.dump` (102,852 bytes, SHA-256 `78954696ceac502e6dab404ba03bbff39e02a0d87a5a71db1ecbd699c6bc4341`). The migration is still pending on the project database. Port 5432 was untouched.

## Verification

- Passed 43 API unit tests and 54 PostgreSQL integration tests. Six new integration tests cover credential hashing, verification gates, signed sessions and logout, single-use recovery and revocation, phone throttling and concurrent claims, and preservation of explicit account ownership. The existing NestJS integration cases cover default denial, contact intent continuation and isolation, Studio membership authorization, and explicit, revoked and cookie-only admin access.
- Prisma validation and client generation, affected ESLint and Prettier checks, API/web/admin typechecks, and production builds for API, web and admin passed. Browser regression and live delivery were outside this foundation check.

## Delivery and next slice

- Supabase remains active on the existing marketplace and admin paths. The API still has `@supabase/supabase-js`, its provider adapter, JWT verification and encrypted token relay. The admin sign-in action still uses the Supabase password grant and its separate encrypted, host-only cookie. `/v1/admin/me` still requires a live explicit database grant. Phase 4 S1 browser and live-provider acceptance remain pending.
- SMTP will need server address, TLS mode and port, credentials, verified sender and the approved public verification and recovery URLs. SMS needs the existing vendor adapter, credentials, approved DLT entity, sender header and template, the OTP placeholder, allowed destinations and delivery limits. Configure separate Better Auth signing and phone OTP HMAC secrets. No real email or SMS was sent.
- Next authentication slice: link existing accounts using a trusted legacy subject-to-`AppUser.id` mapping and re-verification where needed. Use verified password recovery for accounts whose credentials cannot be migrated safely. Wire the configured providers and NestJS routes in an isolated environment, preserving the existing browser forms, CSRF, sign-in state and contact continuation. Give admin a separate session audience and host-only cookie, enforce the existing grant on every request, and deny marketplace tokens at admin routes. Verify recovery, exact company/product/channel continuation, admin logout and grant revocation through the apps. Apply the reviewed migration to the project database after a current verified backup, then switch providers together after acceptance.
