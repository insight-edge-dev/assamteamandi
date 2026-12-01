# Phase 4 S1: Cloudinary configuration and admin foundation

Status: **local foundation implemented; browser and live-provider verification pending**, 28 November 2026. Phase 4 is not Complete.

## Cloudinary environment audit

- The API `dev`/`start` scripts use Node `--env-file=../../.env`. Prisma, local database checks and the admin/web Next configurations also load the root ignored `.env`; runtime environment variables take precedence. There is no competing `apps/api/.env` in this checkout.
- The root `.env.example` already listed `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET`. Three empty placeholders were added to the ignored local `.env` without changing existing values. No actual Cloudinary credentials were supplied or printed. `CLOUDINARY_API_SECRET` is read only by the NestJS adapter.
- NestJS registers `MediaStorageRouter`, encrypted `LocalMediaStorage`, and `CloudinaryMediaStorage` in Studio/discovery. Development/test uploads use local encrypted files; staging/production uploads select Cloudinary. Missing/invalid credentials yield `MEDIA_STORAGE_UNAVAILABLE` rather than a local fallback. Public media routes enforce approval; pending replacement media stays private while the approved asset remains public. Existing S5 offline adapter tests cover these rules; no live Cloudinary call was made in S1.
- Root `.env` contains legacy `OIDC_*` and `OBJECT_STORAGE_*` names. Search of active `apps`, `packages` and `scripts` code found no references; they are obsolete placeholders and were left untouched. No Supabase Storage was added.
- `.gitignore` excludes `.env` and `.env.*` except example files; Git's tracked-file list contains no `.env` or `apps/api/.env`. This checkout reports all repository files untracked, so this is an ignore/tracking check, not a remote-history audit.

## Admin foundation

- Created `apps/admin` at local port 3001, with Next.js App Router, Tailwind CSS v4, approved palette, Outfit/DM Sans, responsive private sign-in, dashboard shell, collapsible mobile navigation, unavailable future sections, loading/error and unauthorized states. Every admin route carries no-store and noindex headers. `admin.assammandi.com` is the intended future host; no DNS or deployment was changed.
- Admin sign-in uses the configured Supabase password grant on the server, then calls the independent NestJS `GET /v1/admin/me`. Only a successful explicit grant check creates an encrypted, HttpOnly, SameSite Strict, host-only admin cookie. The cookie name differs from the marketplace session. It is Secure under production settings. No provider token or service-role credential is exposed to browser JavaScript. Without Supabase configuration and a separate admin encryption key, sign-in stays unavailable.
- The API accepts bearer credentials only on admin routes; marketplace cookies do not authorize them. Global JWT/provider identity validation and active-account checks run before `AdminAccessGuard`. The guard requires a live, unrevoked `AdminAccess` row; organization membership and email domains do not grant access. The response contains name, email and `dashboard:read` only, with no private phone or contact data.
- The additive `202611280001_admin_access` migration creates the explicit grant table. The `admin:provision` command requires a pre-existing active, dual-verified account plus explicit user ID, operator, reason and confirmation; the grant records actor and reason. No administrator was created or granted. Revocation/role management requires a later trusted operator workflow.
- Dashboard statistics and manufacturer application queue were deferred at the approved P3 boundary. The dashboard contains no fabricated metrics. Login recovery is an operator process pending live-provider setup.

## Database and tests

- Docker PostgreSQL was healthy on `127.0.0.1:5433`; port 5432 was untouched. Pre-migration snapshot: 29 tables, 8 organizations, 24 tea products.
- Backup `tmp/phase4-s1-before.dump` is a 101,035-byte custom PostgreSQL archive. Host/container SHA-256 matched: `36a57c4b46ba92e802577dd0942fbd53bb9f34a7ca5c48dc8f60d451d1c50ed4`. `pg_restore -l` succeeded; a full restore succeeded in a separate temporary database, which was removed afterward.
- The isolated integration harness applied all seven migrations to a disposable database. After correcting one assertion to accept either 401 or 403 for a denied cookie-only fixture, **48/48** integration tests passed. The new test covers guest denial, mixed credentials, missing/revoked grant, explicit grant success and marketplace-cookie isolation.
- `pnpm db:deploy` then applied only `202611280001_admin_access` to the existing project database. `pnpm db:check` and `pnpm db:status` passed. All **28 pre-existing non-migration table fingerprints** matched before/after; only migration history changed. New `AdminAccess` contains zero rows. Eight demo companies and 24 teas remain.
- API and admin typechecks passed; affected ESLint passed; API and admin production builds passed. OpenAPI and generated TypeScript contracts were regenerated. The first formatting check reported the generated `apps/admin/next-env.d.ts`; it is now excluded like the existing web equivalent, but the check was not rerun.
- The targeted Chromium/WebKit smoke command was **not executed**. Automatic approval review rejected the elevated command because its usage limit was reached; the action was not judged unsafe. The test file exists, but browser behavior and responsive results remain unverified.

## Next task

When command approval is available, run the targeted admin Chromium/WebKit smoke test, affected formatting check and final typecheck/build after the final cookie-setting edit. Then configure a development Supabase project and an administrator only with owner authorization; verify real-provider login and revocation. Build read-only dashboard/queue in a later S1 follow-up or S2. Live Cloudinary delivery remains separately pending.
