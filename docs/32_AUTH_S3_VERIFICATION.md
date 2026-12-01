# Authentication S3 verification

**28 November 2026 · Better Auth admin integration · Live acceptance pending**

## Admin sign-in and isolation

- The existing admin screens now use the NestJS sign-in, current-admin and logout routes. Sign-in requires the shared Better Auth identity to have verified email and phone, an explicit link to an active `AppUser` with matching contacts, and an active `AdminAccess` grant. NestJS rereads the grant for every protected request. A revoked grant leads to the access-restricted screen. An expired or revoked session leads to sign-in.
- Admin reuses the existing Better Auth credential, identity and PostgreSQL session tables. Admin sessions have a distinct signing secret, a server-assigned `admin_` session ID prefix and a one-hour absolute lifetime. Marketplace checks reject the admin scope. Admin rejects marketplace and legacy Supabase credentials. The Next.js admin server uses a separate encrypted host-only HttpOnly cookie with SameSite Strict and Secure in staging and production. Existing Supabase admin cookies expire at the application boundary when the new cookie format is deployed.
- Admin server actions require the configured admin origin. The API requires the same exact origin and a separate server-to-server key, and rejects ambient cookies. Logout revokes the stored admin session. Sign-in and logout record sanitized audit events. Existing administrator grant provisioning retains its recorded operator and reason.
- No schema or migration changes were required. The original eight migrations are current on local PostgreSQL port 5433. All authentication test writes occurred in disposable databases. No administrator was provisioned in the project database.

## Verification

- Passed 43 API unit tests and 58 PostgreSQL integration tests. The S3 cases cover readiness, the server key and origin checks, dual verification, explicit grants, both credential audiences, live grant revocation, expiry and persisted logout.
- Passed four targeted browser checks across Chromium and iPhone WebKit. The browser suite exercised the Next.js server actions with a loopback API fixture, including credential rejection, dashboard access, actual cookie headers, revoked access and logout. The PostgreSQL suite exercised the actual NestJS and Better Auth API.
- Passed affected ESLint, Prettier and API/admin typechecks, OpenAPI contract generation, and API/admin production builds.

## Remaining production requirements

- Configure an HTTPS admin origin and API endpoint, an API-only `ADMIN_AUTH_SECRET`, a separate 32-byte base64 `ADMIN_API_SHARED_KEY` on the API and admin server, and a separate 32-byte base64 `ADMIN_SESSION_ENCRYPTION_KEY` on the admin server. Admin readiness also requires the existing authorized Better Auth SMTP and purchased SMS/DLT configuration. Missing delivery configuration fails closed. Tests used synthetic delivery and no live messages were sent.
- Supabase remains required for the uncut marketplace. After both applications pass staging acceptance, retire the API's `@supabase/supabase-js` dependency, `SupabaseAuthProvider`, `JwtVerifier` and its `jose` dependency, hosted-provider environment variables and legacy authentication branches. Preserve existing application IDs, legacy issuer/subject references and the data used to reconcile existing identities.
- Next, confirm the purchased SMS/DLT provider and authorized SMTP configuration in staging. Verify a mapped administrator with an existing explicit grant across sign-in, revocation and logout, then verify marketplace contact continuation and rollback. Retire the legacy marketplace provider only after both staging checks pass.
