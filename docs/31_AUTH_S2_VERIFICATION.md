# Authentication S2 verification

**28 November 2026 · Local migration current · Marketplace cutover pending**

## Migration and data

- Applied the reviewed `202611280002_self_hosted_auth` migration with Prisma after checking local PostgreSQL on port 5433. Prisma now reports all eight migrations current. The migration creates six tables and their indexes and foreign keys. Port 5432 was untouched.
- Created a fresh custom PostgreSQL backup at `tmp/auth-s2-before-a178526ad345.dump` (102,852 bytes, SHA-256 `33d4c5c46942301fd406d217c2a506e458c0da69078d1eb8de06c9ce2455506a`). A disposable restore matched all 30 pre-migration table fingerprints. After the migration, all 29 pre-existing data tables matched, and only Prisma migration history advanced. The database retained 8 demo companies and 24 teas. It contained no application users, memberships or contact intents at the time. Existing-account preservation was verified with disposable fixtures.

## Integration and cutover controls

- NestJS mounts the existing registration, login, phone verification and logout routes with Better Auth as a selectable marketplace provider. It also mounts `POST /v1/auth/email/confirm-link` and `POST /v1/auth/recovery/confirm-link`, exposed through the existing Next.js account proxy and forms. The forms submit tokens in the POST body and remove them from the browser address bar. The legacy code-based forms remain available in Supabase mode.
- The browser receives only the opaque, host-only HttpOnly marketplace cookie. The relay stores its Better Auth credential encrypted in PostgreSQL and rejects credentials from the other provider. NestJS validates the underlying database session, enforces both verifications for business and supplier-contact access, and binds a selected contact to the original application identity. Recovery revokes all Better Auth sessions for that identity.
- New accounts get an `AppUser` after dual verification. Registration creates no membership or admin grant. For an existing user, a trusted operator confirms the legacy subject and matching verified email using `pnpm --filter @assam/api auth:link-existing --identity-id=<uuid> --app-user-id=<uuid> --legacy-subject=<uuid> --confirm=LINK_VERIFIED_LEGACY_ACCOUNT`. The user must then verify the existing phone number. Linking preserves the account ID, issuer, subject, memberships and contact ownership.
- `MARKETPLACE_AUTH_PROVIDER` defaults to `supabase` and the current local configuration uses that default. Setting it to `better-auth` selects the marketplace cookie path independently. If live delivery configuration is incomplete, the selected path denies authentication and browsing stays available. The API rejects legacy marketplace sessions in this mode. The admin frontend retains its own Supabase login, encrypted host-only session and explicit database grant. `/v1/admin/me` rejects marketplace cookies and Better Auth credentials. Supabase remains required by admin, the legacy marketplace path, the API adapter and JWT validation. Native Better Auth issuance remains outside this slice.

## Verification

- Passed 43 API unit tests and 57 PostgreSQL integration tests. The new NestJS tests cover fail-closed configuration, CSRF, encrypted credentials, dual verification, recovery and logout revocation, explicit account mapping, manufacturer ownership, exact supplier contact continuation and marketplace/admin credential isolation.
- Passed the targeted email verification and recovery form test in Chromium and iPhone WebKit with synthetic delivery responses. Live SMTP, SMS and admin sign-in acceptance remain pending.
- Passed affected ESLint and formatting checks, API/web/admin typechecks, OpenAPI and contract generation, and production builds for all three apps. The production dependency audit reported zero known vulnerabilities.

## Delivery and next task

- The SMTP adapter requires `AUTH_SMTP_HOST`, `AUTH_SMTP_PORT`, `AUTH_SMTP_TLS` (`tls` or `starttls`), `AUTH_SMTP_USER`, `AUTH_SMTP_PASSWORD` and `AUTH_SMTP_FROM`, plus HTTPS marketplace and API origins for staging and production. Configure unique `BETTER_AUTH_SECRET` and `AUTH_PHONE_OTP_KEY`, alongside the existing relay secrets. [Nodemailer SMTP transport](https://nodemailer.com/smtp)
- The SMS option uses the existing MSG91 configuration keys for an India DLT Flow. Confirm MSG91 is the purchased provider and obtain its auth key, approved Flow template, OTP variable, registered sender and DLT mapping. Live delivery also requires `SELF_HOSTED_LIVE_DELIVERY=enabled`. No credentials were added or live messages sent. Test delivery exists only in isolated integration tests. [MSG91 Flow API](https://docs.msg91.com/sms/send-sms)
- Next, confirm the purchased SMS vendor and configure authorized SMTP and DLT credentials in staging. Verify one approved identity end to end, including recovery, existing account mapping, contact continuation and rollback to Supabase. Keep the API instances on the same provider setting during the switch. After marketplace acceptance, migrate and verify a separate admin session flow before removing Supabase.
