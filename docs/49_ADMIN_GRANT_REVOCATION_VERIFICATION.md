# Prelaunch Safety S3 — Administrator Grant Revocation

Locally verified on 29 November 2026 using Better Auth Admin sessions and PostgreSQL on port 5433.

## Operator procedure

- Run `pnpm --filter @assam/api admin:revoke` from the approved provisioning shell. Supply the target's AppUser UUID, normalized email and current `AdminAccess.grantedAt` as canonical UTC ISO 8601 with milliseconds. Pass `--user-id`, `--email`, `--expected-granted-at`, `--operator`, `--reason` and `--confirm=REVOKE_ADMIN_ACCESS` as `--name=value` options. Keep the 10–500 character reason to the operational purpose and incident reference.
- The trusted shell supplies `ADMIN_GRANT_OPERATOR_ID`, `ADMIN_GRANT_OPERATOR_DATABASE_URL` and a canonical base64-encoded 32-byte `ADMIN_GRANT_OPERATOR_KEY`. Supply the matching key as one line on standard input through the approved secret store. Keep this configuration and database credential out of application runtimes. Operator authorization is based on this provisioning channel. A dashboard grant or browser session carries no grant-management authority.
- The transaction locks and verifies the matched grant, checks its timestamp, sets `revokedAt` and inserts an audit event. Repeating the same operation returns `ALREADY_REVOKED` without another event. Submitting the old version after recovery fails with `GRANT_VERSION_CONFLICT`.
- For owner-authorized recovery, run `pnpm --filter @assam/api admin:reprovision` with the same identity and grant version, a separate reason and `--confirm=REPROVISION_ADMIN_ACCESS`. Recovery requires a revoked grant and a matching active, email- and phone-verified linked identity. It invalidates prior Admin sessions, preserves marketplace sessions and requires fresh Admin sign-in. The existing `admin:provision` command remains the first-grant path.

## Audit and authorization

The grant journal stores the operator, authenticated PostgreSQL login, target AppUser ID, action, reason, timestamp and prior grant metadata. It preserves the original grant and revocation history across recovery. Safe JSON outcomes report failures to the operator log with a timestamp and, where validated, the target and operator. Production retention of those logs depends on the operator environment. Session tokens, passwords, keys and database credentials are excluded.

NestJS reads the current grant on every protected request and checks that the session was created during the current grant. The existing Next.js bridge makes uncached calls to NestJS and sends a denied dashboard session to `/unauthorized`. Local tests exercised NestJS with the real bridge authorization headers. Next.js behavior was checked in code and via its build.

## Verification

- Two focused PostgreSQL suites passed, with 10 tests total. The new tests covered denied operator attempts, invalid or missing reasons, wrong target, stale versions, concurrent and duplicate revocation, audit contents, explicit recovery and preservation of the marketplace session.
- A signed-in administrator reached `/v1/admin/me` and the application queue before revocation. The same still-valid Better Auth session received `403` on the following current-admin, queue and product moderation requests using the bridge credential. A request without the bridge credential received `401`. Re-login could not restore access. After authorized recovery, the original credential received `401` and a fresh session succeeded.
- Scoped ESLint and Prettier checks, Prisma generation and validation, API typecheck and build, and the Admin build passed. The UI was unchanged, so browser tests were skipped.

## Database preservation

Migration `202611290001_admin_grant_events` adds the journal table, constraints and index. A fresh custom-format backup restored into an isolated database with all 48 original table fingerprints matching, including migration history. After rehearsal and local application, all 47 pre-existing data-table fingerprints still matched. All 19 migrations are current. The 8 demo companies and their 24 tea products were preserved, and the local journal is empty. The backup is retained in the ignored local `tmp` directory.

## Remaining work

Staging still requires an authorized operator shell, access to the staging database under a designated operator login, secret delivery, retained operator logs and a synthetic administrator for live revocation verification. These checks were local.

**Next task — Prelaunch Safety S4.** Add a reversible staging-only release control for wholesale rates and verify eligibility, expiry, suspension and protected enquiry behavior. Keep production rate publication gated.
