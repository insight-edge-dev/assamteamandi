# 99. Production operations runbook

For the operator of the Assam Tea Mandi production server. Architecture and design reasons: [docs/98](98_ATM_P02_PRODUCTION_DEPLOYMENT_KIT.md). The kit: [`deploy/production`](../deploy/production/README.md).

## 1. Rules that always apply

- **This server is shared with other applications.** Do not restart, reload, stop, upgrade or reconfigure anything that is not `atm-*`. That includes their PM2 processes, services, sites, certificates, databases, users, cron jobs and runtimes. Never reboot the host, and never run a global package upgrade.
- **Use the kit scripts.** Every script is a dry run first. Review the output, then repeat the command with `--apply`.
- **Never run `pnpm start`, `db:seed`, `demo:local` or `prisma migrate reset` in production.** Never copy a local `.env` to the server.
- **Never print secrets.** Don't run `cat` on `/etc/atm/*.env` into a shared terminal, a log or a ticket. `check.mjs` reports names only.
- **Changes needing owner approval:** reloading Nginx, DNS, certificates, database restores, and secret rotation.
- **The live services stay off:** SMS (`SMS_DELIVERY_PROVIDER`) stays unset, and no live provider test runs without approval.

## 2. Quick reference

| Item           | Value                                                                                                                                                                                                                     |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Units          | `atm-api` (4400), `atm-web` (3400), `atm-admin` (3401), `atm-postgres` (5433), `atm-backup.timer`, `atm-prune.timer`, all under `atm.target` and `atm-runtime.slice` (builds: `atm-build.slice`; both inside `atm.slice`) |
| Logs           | `journalctl -u atm-api -u atm-web -u atm-admin -u atm-postgres --since -1h`; Nginx: `/var/log/nginx/atm-{web,admin,api}.{access,error}.log`                                                                               |
| Status         | `/opt/atm/bin/status.sh` (read-only)                                                                                                                                                                                      |
| Releases       | `/opt/atm/releases/<sha>`, `/opt/atm/current`, `/opt/atm/deployments.log`                                                                                                                                                 |
| Configuration  | `/etc/atm/{api,web,admin,migrate}.env` (root 0600), `/etc/atm/postgresql/`, `/etc/nginx/atm/`                                                                                                                             |
| Backups        | `/var/backups/atm/atm-<UTC>-<label>.dump` plus `.sha256`; configuration archives in `/var/backups/atm-config/`                                                                                                            |
| Database shell | `runuser -u atmdb -- env LD_LIBRARY_PATH=/opt/atm/pgsql/current/usr/lib/x86_64-linux-gnu /opt/atm/pgsql/current/usr/lib/postgresql/17/bin/psql -h /run/atm-postgresql -p 5433 -d atm`                                     |

## 3. First-time setup

Follow docs/98 section 15 in order:

1. read-only preflight
2. `prepare-server.sh`
3. `generate-secrets.sh`
4. the SMTP values
5. `check.mjs`
6. `setup-postgres.sh`
7. Nginx pending hosts
8. DNS
9. certificates
10. live hosts
11. first deploy
12. enabling units and timers
13. taxonomy bootstrap
14. the neighbour-impact comparison

The first Admin account can be created only after live email is approved and verified (blocker B-4). That account registers on the marketplace, verifies its email, and is then granted access with `admin:provision --user-id … --operator … --reason … --confirm=GRANT_ADMIN_ACCESS`. Run it like the taxonomy command in docs/98 §15, using `/etc/atm/migrate.env`.

## 4. Deploy

1. Pick the exact 40-character commit. It must contain `deploy/production`.
2. Run `/opt/atm/bin/deploy.sh <sha>` as a dry run. Read the migration plan it prints (`pending additive|conditional|breaking`).
3. Decide:
   - **All additive:** run `deploy.sh <sha> --apply`.
   - **Conditional:** read the listed reasons. Accept only if the currently running code tolerates the change (for example, it never reads the new enum value before the switch). Then add `--accept-conditional`.
   - **Breaking:** agree downtime with the owner, then add `--allow-breaking`. The ATM services stop before the migration.
4. The script runs everything else (docs/98 §8). Watch it to the end; a deploy takes the build time plus about a minute.
5. Confirm with `status.sh` and from a browser that holds an access cookie.

If a deploy refuses to start, read its last line:

| Message                                                   | Meaning                                                                     |
| --------------------------------------------------------- | --------------------------------------------------------------------------- |
| `MemAvailable … below 3.5 GiB`, `load average … too high` | The other workloads are busy. Try again later; never stop them to make room |
| `port … held by a non-ATM process`                        | Something else took an ATM port. Stop and report; do not kill it            |
| `the database has migrations this commit does not know`   | The commit is older than the database. Use `rollback.sh`                    |
| `configuration check blocked`                             | Run `check.mjs` (section 9) and fix the named variables                     |

## 5. Rollback and failed deploys

- **Automatic.** A deploy whose health check fails puts the previous release back by itself when its migrations allow it. The log line `deploy of <sha> failed and <previous> is serving again` confirms this.
- **Manual.** Run `/opt/atm/bin/rollback.sh [<sha>]`, then repeat it with `--apply`.
  - Without a commit, it goes back to the previous release in `deployments.log`.
  - Across conditional migrations it needs `--accept-conditional`.
  - It refuses across breaking ones.
  - It changes code only, never the database.
- **First deploy failed.** The ATM services are stopped and no release is current. The finished build and the migrated database are kept. Read `journalctl -u atm-api`, fix the cause and run the same `deploy.sh` command again. To go back to the empty database instead (owner approval), use the `pre-deploy-<sha>` dump with `restore.sh … --expect-empty`; the services then stay stopped.
- **`failed-needs-restore`.** Breaking migrations were applied and the new code is unhealthy, so the ATM services are stopped. With owner approval, restore the `pre-deploy-<sha>` dump (section 6). Then deploy or roll back the code.
- **Never** use a full server snapshot restore as an ATM rollback: it would roll back the other applications too.

## 6. Backups, checks and restore

- **Nightly.** Runs at 02:30 IST through `atm-backup.timer`, with a restore check into a scratch database. Check it with `systemctl status atm-backup.service` and `journalctl -u atm-backup --since -2d`.
- **On demand.** Run `/opt/atm/bin/backup.sh --apply --verify --label=manual-<reason>`. It runs as `atmdb` even when started as root.
- **Check an existing dump.** Run `/opt/atm/bin/verify-backup.sh /var/backups/atm/<file>.dump --apply`.
- **Empty backups fail.** After the first deploy, a backup without tables or migrations means lost data: stop and investigate. `--allow-empty` and `--expect-empty` exist only for the moment before the first deploy, and still prove that the database is empty.
- **Restore** (owner approval). Run `/opt/atm/bin/restore.sh /var/backups/atm/<file>.dump --confirm=RESTORE_ATM_DATABASE`, then repeat with `--apply`.
  - The previous database is kept as `atm_before_restore_<time>`.
  - Drop it only after the owner confirms the restore, with `dropdb` in the ATM instance (section 2, database shell).
- **Retention.** Nightly dumps are kept 14 days (at least 7); `pre-*` dumps 30 days.
- **Off-host copies** don't exist yet (blocker B-16). Until they do, a disk loss loses the backups too.
- **Configuration archive.** Run `/opt/atm/bin/config-backup.sh --apply` before any configuration change. It contains secrets: it stays root-only and on the server.

## 7. Nginx and certificates

- **Switching a host** between `pending` and `live`. Run `ATM_KIT=/opt/atm/current/deploy/production /opt/atm/bin/nginx-site.sh <web|admin|api> <pending|live> --apply`, then add `--reload` after approval. Before the reload, the script must pass `nginx -t` and the neighbour-impact check. If either fails, it restores the previous ATM state by itself.
- **IPv6.** If the host has no other site on `[::]:80` or `[::]:443`, set `ATM_NGINX_SKIP_IPV6="80"` (or `"80 443"`) on every `nginx-site.sh` run.
- **Gates** (`/etc/nginx/atm/private/`):
  - `web-access.conf` holds the temporary marketplace gate. At launch, replace its include with a comment.
  - `admin-access.conf` holds the Admin gate. It stays after launch.
  - `api-access.conf` includes `api-prelaunch.conf`; at launch, `api-public.conf`.
  - `robots.conf` holds the pre-launch noindex for the marketplace; empty it at launch.
  - People get in with `gate-access.sh` (`grant`, `renew`, `revoke`, `list`), from any network and without a reload.
  - After editing any of these files, re-run `nginx-site.sh` for the affected host with `--reload`.
- **`nginx -T` dumps** contain the edge key and other sites' configuration. Keep them in root-only directories and delete them after use.
- **Certificates.** `atm-api`, `atm-admin` and later `atm-web` are issued with `certbot --webroot -w /var/www/atm-acme`. They renew with the host's existing certbot timer, and the deploy hook runs `nginx -t && systemctl reload nginx`. Check them with `certbot certificates --cert-name atm-api`. Never edit other sites' certificates or renewal files.

## 8. Rotating secrets (owner approval)

1. Run `config-backup.sh --apply`.
2. Edit the value in every file that holds it. `check.mjs` enforces the pairing:
   - the ingress keys are in `api.env`, `web.env` and `admin.env`, and the edge key is also in `/etc/nginx/atm/private/edge-key.conf`;
   - `ADMIN_API_SHARED_KEY` and `ADMIN_SESSION_ENCRYPTION_KEY` are in `api.env` and `admin.env`.
3. Generate a value with `openssl rand -base64 32`, or `openssl rand -hex 32` for database passwords. Database passwords also need `ALTER ROLE … PASSWORD` in the ATM instance: run `roles.sql` after updating `/etc/atm/secrets/db-*.password`.
4. Run `check.mjs --stage=<stage> --permissions`.
5. Restart the ATM units (`systemctl restart atm-api atm-web atm-admin`). After an edge-key change, also re-run `nginx-site.sh … --reload`.
6. Consequences: rotating `AUTH_SESSION_SECRET`, `BETTER_AUTH_SECRET` or `ADMIN_AUTH_SECRET` signs everyone out. Rotating `AUTH_TOKEN_ENCRYPTION_KEY` makes stored encrypted tokens unreadable, so ask development before rotating it.

## 9. Environment checklist

Run `/opt/atm/runtime/node/bin/node /opt/atm/current/deploy/production/check.mjs --stage=infrastructure --permissions` (or `--stage=launch`). It must print `CONFIGURATION_VALID`.

It checks:

- **Origins:** official only (`assamteamandi.com`, `admin.`, `api.`).
- **Stage:** `NODE_ENV=production` and `DEPLOYMENT_ENV=production` everywhere.
- **Trusted ingress:** identical keys across the three files, and a loopback API URL.
- **Database:** URLs pinned to `127.0.0.1:5433/atm`, with `atm_app` for the API and `atm_owner` for migrations.
- **Secrets:** 32-byte keys, all distinct from each other and from the database passwords.
- **SMTP:** complete and coherent (465 with `tls`, or 587 with `starttls`), and the sender domain must equal `AUTH_SMTP_VERIFIED_DOMAIN`.
- **Cloudinary:** a warning at the infrastructure stage, required at launch.
- **No forbidden or unexpected variables:** no SMS or JSK, staging switches, demo, private-evidence, legacy OIDC or operator variables, and no server secrets in the web, Admin or migration files.
- **Permissions:** each file owned by root with mode 0600. `/etc/atm` itself must stay `root:atmdb 0710`; with a tighter mode PostgreSQL cannot read its configuration.

## 10. Readiness checklist before public launch

- [ ] Every launch blocker in docs/98 §16 is closed or explicitly accepted by the owner.
- [ ] `check.mjs --stage=launch --permissions` prints `CONFIGURATION_VALID`.
- [ ] `curl -s http://127.0.0.1:4400/v1/health/ready` shows `"database":"ok","email":"ok"`.
- [ ] A live email test is approved and done: registration, verification and password reset arrive.
- [ ] The first Admin is provisioned and can sign in at `https://admin.assamteamandi.com`.
- [ ] The taxonomy is bootstrapped. No demo companies, teas or users exist: `select count(*) from "Organization"` shows only real suppliers.
- [ ] The latest nightly backup and its restore check succeeded. The off-host copy is in place (B-16).
- [ ] The apex and `www` point to this server, `atm-web` is issued, and `nginx-site.sh web live` is done.
- [ ] `web-access.conf` and `api-access.conf` are open, `robots.conf` is a comment, and the Admin gate is still on.
- [ ] The privacy policy and terms pages are published.
- [ ] The final iPhone regression has passed against production.
- [ ] GitHub CI is green for the launch commit.
- [ ] The owner has given written launch approval.

## 11. Runtime updates

Update only in a reviewed commit that changes `versions.env`, never in place:

- **Node.js:** a new version directory under `/opt/atm/runtime`, with the `node` symlink swapped during a quiet period, followed by restarting the ATM units. `deploy.sh` stops if the private runtime is missing or has another version; it never falls back to the host's Node.js.
- **pnpm:** follows `packageManager` in `package.json`.
- **PostgreSQL minor:** unpack the new release beside the current one with `setup-postgres.sh --apply --fetch-only`. Take a backup, swap `/opt/atm/pgsql/current`, then `systemctl restart atm-postgres`.

Major PostgreSQL upgrades need a separate plan (`pg_upgrade` or dump and restore).

## 12. Removing Assam Tea Mandi from the server

Run `/opt/atm/bin/remove-atm.sh --confirm=REMOVE_ATM` as a dry run, then with `--apply`. Add `--reload-nginx` after approval. It does the following, in order:

1. removes the Nginx entry symlink
2. stops and disables the ATM units and deletes their files
3. writes a configuration archive
4. removes `/opt/atm`, `/etc/atm`, `/etc/nginx/atm` and `/var/www/atm-acme`

By default it keeps the database files, the backups and the `atm`/`atmdb` users. `--purge-data` removes those too. The certificates are removed separately with `certbot delete --cert-name atm-<host>`, after approval. Nothing outside ATM's paths and units is touched.
