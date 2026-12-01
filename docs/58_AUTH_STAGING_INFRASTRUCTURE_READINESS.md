# Auth Live Delivery S6 — HTTPS staging infrastructure

| Check                      | Result                                                                                                                                                                     |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `STAGING_INFRASTRUCTURE`   | **BLOCKED** — owner-approved host, names and access policy are pending.                                                                                                    |
| `HTTPS_CONFIGURATION`      | **BLOCKED** — proxy template prepared. Certificates, host installation and live edge verification are pending.                                                             |
| `DATABASE_ISOLATION`       | **READY as configuration** — the staging project, volume, loopback port, database and role are distinct. Provisioning, migrations and restore rehearsal remain host tasks. |
| `BETTER_AUTH_STAGING_MODE` | **READY locally** — existing marketplace-only, single-recipient mode passed focused checks.                                                                                |
| `RESEND_STAGING`           | **BLOCKED for acceptance** — provider diagnostic receipt was confirmed in S5. Staging needs a scoped key and one explicitly authorized registration recipient.             |

## Topology and reused components

On one dedicated Linux staging host, use Nginx to terminate HTTPS for the proposed `staging.assamteamandi.com` and `api-staging.assamteamandi.com`. The browser reaches Next.js at loopback port 4300 through Nginx. The existing Next.js account relay reaches NestJS at loopback port 4400 and reasserts client identity with the relay key. The named API proxy has the same tester allowlist. The proxy overwrites client assertions using the HTTPS socket peer and private edge key, clears forwarding headers, disables caching and adds `X-Robots-Tag: noindex, nofollow, noarchive` across both hosts. Unlisted clients are denied. Keep internal listeners firewalled and avoid a CDN or another proxy in front of this template.

NestJS already binds to loopback and reconstructs HTTPS only for an authenticated immediate peer. The marketplace uses host-only Secure HttpOnly session cookies and existing CSRF/origin checks. This checkpoint reuses those controls, the S5 Better Auth email-only mode, Resend SMTP, existing Prisma migrations and the repository's Compose/PostgreSQL convention. Admin, JSK, rates and brochure release are outside this acceptance window.

## Owner decisions and stage-only files

1. Approve a dedicated staging host and both names, identify the host operator, and supply approved tester IPs or a private VPN egress. Authorize the operator separately before DNS or server changes. Obtain a trusted certificate covering both names, using a method that keeps the application restricted. The template listens on IPv4 HTTPS only. Publish only addresses the edge actually serves.
2. Use a dedicated staging checkout without the local root `.env`. Copy the three [environment templates](../deploy/auth-staging/) to private `api.env`, `web.env`, and `db.env` files under `/etc/assam-auth-staging`. Use restrictive ownership and permissions. Keep the DB and provider credentials in their respective service files. Generate six distinct random 32-byte base64 keys for ingress and auth, and one random 32-byte hex password for PostgreSQL. Only the edge and relay keys are shared between the application processes. Use the hex password in the staging DB file and the staging API's connection string. Never paste secret values into command arguments, source, reports or logs.
3. Authorize one registration-verification email to a named owner-controlled recipient. Place that exact address as the sole value in `AUTH_LIVE_EMAIL_RECIPIENTS`, and use a staging-scoped Resend sending key. The configured sender is `no-reply@mail.assamteamandi.com`. Keep `SELF_HOSTED_LIVE_DELIVERY` blank, `SELF_HOSTED_STAGING_EMAIL_ONLY=enabled`, and JSK configuration absent. No customer data or existing production sessions belong in this staging instance.

## Operator commands after infrastructure approval

From the dedicated checkout, install the locked dependencies with the repository's Node and pnpm versions. Run the read-only preflight first. It reads only the three supplied files, makes no connections, and returns field names without values.

```sh
cfg=/etc/assam-auth-staging
node deploy/auth-staging/check.mjs "$cfg/api.env" "$cfg/web.env" "$cfg/db.env"
(
  cd apps/api
  env -i PATH="$PATH" HOME="$HOME" node --env-file="$cfg/api.env" node_modules/prisma/build/index.js generate
)
pnpm --filter @assam/api build
(
  cd apps/web
  env -i PATH="$PATH" HOME="$HOME" node --env-file="$cfg/web.env" node_modules/next/dist/bin/next build
)
```

The staging database is the service in `deploy/auth-staging/compose.yaml`. Its Docker project and persisted volume are separate. The only host publish is `127.0.0.1:55432`. Verify port availability and the intended Docker context before starting. Keep Docker Compose output that contains secret-bearing configuration private. The following examples assume the default local Docker socket on the approved staging host.

```sh
stage_db() {
  env -i PATH="$PATH" HOME="$HOME" docker compose --env-file "$cfg/db.env" -f deploy/auth-staging/compose.yaml "$@"
}
stage_db config --quiet
stage_db up -d --wait postgres
stage_db port postgres 5432
stage_db exec -T postgres psql -U assam_auth_staging -d assam_auth_staging -Atc 'SELECT current_database(), current_user'
```

Confirm the published port is `127.0.0.1:55432`, and both SQL values are `assam_auth_staging`. Check migration status before applying. An empty first-install database is expected to show pending migrations. Stop on identity mismatch, unexpected existing data or unexpected migration-history divergence.

```sh
stage_prisma() (
  cd apps/api
  env -i PATH="$PATH" HOME="$HOME" node --env-file="$cfg/api.env" node_modules/prisma/build/index.js migrate "$@"
)
stage_prisma status
```

Before deploying migrations, create a fresh custom-format backup with restrictive permissions. Verify it by restoring into a separate disposable staging-only database and checking expected tables and row counts. Keep the restore database isolated from the app, and stop if the restore fails. Run the following deployment commands only after the identity, backup and migration review pass:

```sh
stage_prisma deploy
stage_prisma status
```

To retain a backup, use `stage_db exec -T postgres pg_dump -U assam_auth_staging -d assam_auth_staging -Fc` and redirect into a new restricted file under the host backup directory. Use `pg_restore --exit-on-error` against the separate restore target. For rollback, close the edge, stop both applications, preserve the affected staging volume and logs, restore the verified snapshot into a fresh staging-only volume or instance, and restart the previous application revision with matching schema. Never use a development or production database as a restore target.

Start these commands in separate supervised services under dedicated service accounts, with separate restricted logs:

```sh
# API service command, working directory apps/api
env -i PATH="$PATH" HOME="$HOME" node --env-file=/etc/assam-auth-staging/api.env dist/src/main.js

# Marketplace service command, working directory apps/web
env -i PATH="$PATH" HOME="$HOME" node --env-file=/etc/assam-auth-staging/web.env node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 4300
```

Install the [Nginx template](../deploy/auth-staging/nginx.conf) on the dedicated edge with both TLS certificate files. Create the private `allowlist.conf` containing only approved `allow` directives and `edge-header.conf` containing a single `proxy_set_header X-ATM-Ingress-Key` directive with the same private edge key as the two applications. Restrict both files to the edge operator. Run `sudo nginx -t` before loading the config. From an approved tester network verify both TLS hostnames, a no-store/noindex response and the account status showing email links enabled and phone verification unavailable. From an unapproved network verify denial for both hosts and no direct access to ports 4300, 4400 and 55432. Verify exact-origin CSRF behavior and the Secure HttpOnly cookie in the browser. Keep request bodies, tokens and proxy keys out of logs. The nginx configuration disables access logging for these hosts.

## Registration acceptance

After the operator signs off on the edge and database, submit one registration for the approved test recipient. Confirm one actual Resend message arrived, that its link opens the marketplace staging origin's verification page, and that following it marks the original staging identity email-verified with phone verification still unset. Confirm verification itself creates no session, then sign in with the test password. Verify the phone step is unavailable, claiming or resolving protected supplier contact does not reveal a destination, and Manufacturer Studio denies access. Use only synthetic staging data. Authorize a password-recovery send separately. Close the acceptance window by removing the tester edge access and disabling the API email-only opt-in.

## Offline verification and limits

Four staging configuration tests passed. They cover port and database isolation, credential separation, origin and ingress validation, one recipient, disabled full delivery and rejection of secrets in the web file. Docker Compose validated the staging template with synthetic configuration. Thirty-two focused ingress, auth-security and mocked provider tests passed. Scoped lint, formatting and API and marketplace typechecks passed. Nginx was unavailable locally, so syntax validation and live edge checks remain pending on the authorized host. Deployment, stage migration and backup restore remain unverified. No PostgreSQL listener was contacted during this checkpoint, no provider message was sent, and the four diagnostic reservations were left intact.
