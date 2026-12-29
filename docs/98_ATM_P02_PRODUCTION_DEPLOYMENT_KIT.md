# 98. ATM-P02: production deployment kit

Date: 26 December 2026. Branch `infra/p01-production`, in the separate worktree `assamteamandi-infra`. It was created from `cca3b3bc1bff4216f1b10555e277ce39609f8e24`, the S82 completion commit.

This is a local commit only. Nothing was pushed or merged. The production server was not contacted or changed. No package was installed, no DNS record changed, and nothing was deployed. No email or SMS was sent.

## 1. Summary

P02 delivers the repository side of the first production deployment: a kit in `deploy/production/` (index: [README](../deploy/production/README.md)), this report, and the [operations runbook](99_PRODUCTION_OPERATIONS_RUNBOOK.md). The kit has been validated locally as far as that is possible without the server (section 14). It is ready for P03, the server preparation, which needs the approvals in section 15.

The production host is shared with other independent applications. The kit therefore isolates ATM by construction:

- its own system users and directories
- its own PostgreSQL instance and runtime
- loopback-only ports that were confirmed free
- a capped systemd slice
- an Nginx entry point that loads last
- a service wrapper that refuses any unit that is not ATM's

A checker proves, on the real `nginx -T` output, that enabling ATM leaves every other site's configuration and default server unchanged.

## 2. Authorization boundary

P02 authorized only preparing and locally validating the repository-side kit.

Not done, and outside this phase:

- server changes or connections
- pushing or merging
- package installs
- DNS changes
- deployment
- CI or CD changes
- staging infrastructure
- hardening of the shared host

The existing CI workflow is unchanged.

## 3. Files

| Area        | Files                                                                                                                                                                                                                                                                   |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pins        | `deploy/production/versions.env`                                                                                                                                                                                                                                        |
| Environment | `env/api.env.example`, `web.env.example`, `admin.env.example`, `migrate.env.example`; `check.mjs`, `check.test.mjs`                                                                                                                                                     |
| Edge        | `nginx/atm.conf`; `nginx/snippets/{acme,proxy,tls,security-headers}.conf`; `nginx/sites/{web,admin,api}{,.pending}.conf`; `nginx/private/*.example`                                                                                                                     |
| Services    | `systemd/atm-{api,web,admin,postgres,backup,prune}.service`, `atm-{backup,prune}.timer`, `atm.slice`, `atm-runtime.slice`, `atm-build.slice`, `atm.target`                                                                                                              |
| Database    | `postgresql/postgresql.conf`, `pg_hba.conf`, `pg_ident.conf`, `roles.sql`                                                                                                                                                                                               |
| Scripts     | `scripts/lib.sh`, `prepare-server.sh`, `setup-postgres.sh`, `generate-secrets.sh`, `deploy.sh`, `rollback.sh`, `backup.sh`, `verify-backup.sh`, `restore.sh`, `config-backup.sh`, `nginx-site.sh`, `status.sh`, `remove-atm.sh`, `migrations.mjs`, `nginx-defaults.mjs` |
| Tests       | `tests/migrations.test.mjs`, `nginx-defaults.test.mjs`, `scripts.test.sh`, `postgres.test.sh`, `run-in-container.sh`                                                                                                                                                    |
| Docs        | this report, `docs/99`, the `plans/PHASE_TRACKER.md` entry                                                                                                                                                                                                              |

No application code was changed.

## 4. Architecture

```
 Internet ──► shared Nginx (80/443)
                │  zz-assamteamandi.conf → /etc/nginx/atm/atm.conf (loads last)
                │  per host: access gate · noindex (pre-launch) · edge key stamped
                │  forwarding headers stripped · 12 MB body cap · atm_ rate limits
                ├─ assamteamandi.com ─────────► 127.0.0.1:3400  atm-web   (Next.js)
                │   (www → 301 apex)                 │ server-side calls over loopback,
                ├─ admin.assamteamandi.com ───► 127.0.0.1:3401  atm-admin (Next.js)
                │                                    │ calls api.… over HTTPS
                └─ api.assamteamandi.com ─────► 127.0.0.1:4400  atm-api   (NestJS)
                                                     │ atm_app (DML only), scram
                                         127.0.0.1:5433  atm-postgres (PostgreSQL 17,
                                                     own binaries, user atmdb)
  atm.slice: everything ATM ≤ 5 GB, ≤ 1.5 vCPU, half CPU weight
    atm-runtime.slice: API + web + Admin + PostgreSQL ≤ 2.5 GB
    atm-build.slice: deploy builds ≤ 2.5 GB, ≤ 1 vCPU, nice 19, idle I/O
  Outside the host: SMTP (account email) · Cloudinary (media, launch stage)
```

The API accepts the client address only from the `X-ATM-Client-IP` header. That header counts only when it comes with the edge key, or with the relay key from a loopback peer (S81 trusted ingress). Nginx overwrites both headers on every request.

## 5. Services, ports, users and paths

| Unit               | Listens                             | Runs as | Memory (high / max) | Notes                                         |
| ------------------ | ----------------------------------- | ------- | ------------------- | --------------------------------------------- |
| `atm-api`          | 127.0.0.1:4400                      | `atm`   | 512M / 768M         | `node dist/src/main.js`, V8 heap 512 MB       |
| `atm-web`          | 127.0.0.1:3400                      | `atm`   | 512M / 768M         | `next start --hostname 127.0.0.1 --port 3400` |
| `atm-admin`        | 127.0.0.1:3401                      | `atm`   | 384M / 512M         | `next start --hostname 127.0.0.1 --port 3401` |
| `atm-postgres`     | 127.0.0.1:5433 and a private socket | `atmdb` | 640M / 768M         | `Type=notify`, `jit=off`                      |
| `atm-backup.timer` | n/a                                 | `atmdb` | 512M                | 02:30 IST, dump plus restore check            |
| `atm-prune.timer`  | n/a                                 | `atm`   | 384M                | 03:30 IST, expired auth state                 |

The four ports were confirmed free and unreferenced on the host during P01b. `deploy.sh` and `prepare-server.sh` check them again: a port held by any process outside an `atm-*` unit stops the run.

`pnpm start` is never used: the API start script reads `../../.env`, and the Next start scripts default to ports already taken on the host.

| Path                                          | Owner and mode    | Purpose                                                                                 |
| --------------------------------------------- | ----------------- | --------------------------------------------------------------------------------------- |
| `/opt/atm/releases/<sha>`, `/opt/atm/current` | `atm`             | Built releases; `current` is swapped atomically                                         |
| `/opt/atm/runtime`                            | root              | Private Node.js 24.11.0 and Corepack pnpm 11.9.0. The host's global Node is not touched |
| `/opt/atm/pgsql/<release>`                    | root              | Unpacked PostgreSQL 17 binaries                                                         |
| `/opt/atm/bin`                                | root              | Installed kit scripts                                                                   |
| `/etc/atm`                                    | `root:atmdb 0710` | Only `atmdb` may pass through it, to its two directories below; nobody else can enter   |
| `/etc/atm/*.env`                              | `root:root 0600`  | Environment files, read by systemd                                                      |
| `/etc/atm/secrets`, `/etc/atm/postgresql`     | `root:atmdb 0640` | Role passwords and database configuration                                               |
| `/var/lib/atm-postgres/17/data`               | `atmdb 0700`      | Database files                                                                          |
| `/var/backups/atm`                            | `atmdb 0700`      | Dumps (`0600`) and checksums                                                            |
| `/etc/nginx/atm`                              | root              | ATM Nginx files; `private/` is `0700`                                                   |
| `/var/www/atm-acme`                           | root              | ACME webroot                                                                            |

The three Node services run with `ProtectSystem=strict`, a private `/tmp`, an empty capability set, `NoNewPrivileges`, a system-call filter, `ProtectProc=invisible` and related settings. Only `.next/cache` is writable. `systemd-analyze security` scores them 1.5 and PostgreSQL 2.9, both rated "OK".

## 6. Resources and builds

Host baseline from P01b: 2 vCPU, 7.9 GB RAM, **no swap** (the owner did not authorize one), 96 GB disk. Over nine days of history, the other workloads peaked at 8.6% CPU and 16.6% memory.

- **Hierarchy.** systemd nests slices by name, so `atm-runtime.slice` and `atm-build.slice` are both children of `atm.slice`. The parent caps everything ATM does at 5 GB and 1.5 vCPU, with half the default CPU weight. Under contention, even during a build, the other workloads keep at least 0.5 vCPU and win CPU time.
- **Running services.** The four services and the backup and prune jobs share `atm-runtime.slice`: 2.5 GB memory. Against a build they have five times the CPU weight.
- **Builds.** They run only during a manual deploy, on the server: `pnpm install --frozen-lockfile`, Prisma generate, then the API, web and Admin builds, one after another. Each step is a transient unit in `atm-build.slice`: 2.5 GB memory, 1 vCPU, nice 19, idle I/O, a 1.5 GB V8 heap and a 40-minute limit. A build is throttled from 2 GB (file cache is dropped first) and killed at 2.5 GB, inside its own cgroup. One that stays stuck at the throttle ends at the time limit. Either way it cannot take memory from the ATM services or push the host into out-of-memory. If the host itself ever ran short, the kernel would choose the build first (`OOMScoreAdjust=900`).
- **Preflight.** A deploy starts only with at least 3.5 GB available memory, 8 GB free disk and a load average below 1.5.
- **Worst case.** Services and a build at their caps would hold 5 GB. Existing workloads peak at about 1.3 GB. Without swap that leaves about 1.5 GB of headroom, which is why the preflight exists. Typical use is far lower.

Building on the Windows workstation was rejected: the native modules (sharp, Prisma engines, esbuild) need Linux binaries. Building on a GitHub-hosted Ubuntu runner is the future model (section 13).

## 7. PostgreSQL isolation

The P01 plan was to install the PGDG `postgresql-17` package with apt. P02 found that this would replace the host's shared `libpq5`, used by the existing database server and its clients, with the 17/18 series. The brief forbids upgrading existing application dependencies, so that plan was dropped.

The kit now uses PostgreSQL 17.12 (PGDG build `17.12-1.pgdg24.04+1`), unpacked with `dpkg-deb -x` into `/opt/atm/pgsql`:

- **No package changes.** No apt, no dpkg database entry, no maintainer scripts, no `postgresql-common` and no default cluster.
- **Verified chain.** The PGDG key must match the pinned fingerprint. It verifies the signed `InRelease` file, which pins the `Packages.gz` hash, which must list each pinned `.deb` hash. The files are hash-checked again after download.
- **Library check.** Every shared library the binaries use must resolve. LLVM is not shipped, so `jit=off`. ICU 74 and libxml2 come from the host. The private libpq is used only through the units' `LD_LIBRARY_PATH`.
- **Isolation.** The instance has its own OS user (`atmdb`), data directory, socket directory, port (127.0.0.1:5433) and configuration.
- **Access rules.** `pg_hba` allows peer access for `atmdb` on the socket and scram passwords on loopback for `atm_owner` and `atm_app` on database `atm`, and rejects everything else.
- **Roles.** `atm_owner` owns the database and runs migrations. It is not a superuser; `pg_trgm` is a trusted extension, so it can create it. `atm_app` gets data changes only, through default privileges, and cannot read `_prisma_migrations`.
- **Fallback, if the owner prefers.** A new database and roles in the existing PostgreSQL 16 server. Not recommended: it shares an instance with other workloads.

Sizing: `shared_buffers` 256 MB, `effective_cache_size` 1 GB, `work_mem` 8 MB, 40 connections, checksums on.

## 8. Deployment procedure

`deploy.sh <40-character sha>` is manual and a dry run by default:

1. Take the deploy lock.
2. Resource and port preflight; confirm `atm-postgres` is up.
3. `git fetch` into `/opt/atm/repo`; the commit must exist (optionally reachable from `ATM_DEPLOY_REF`).
4. `git archive` into `releases/<sha>.tmp`; stop if any `.env` file is present.
5. Run `check.mjs` from that commit, including the permission check.
6. Plan the migrations against the live database (section 9). Stop if the database has migrations the commit doesn't know (an older release).
7. Take a `pg_dump` labelled `pre-deploy-<sha>` and restore it into a scratch database. Before the first deploy the database is empty; that is accepted only on a true first deploy, and only when the live database and the restored copy are both proven to hold no object at all.
8. Run the capped builds (section 6).
9. Check the artifacts.
10. Run `prisma migrate deploy` as `atm_owner`, then revoke the app role's access to the migration table.
11. Swap the `current` symlink atomically.
12. Restart `atm-api`, then `atm-web` and `atm-admin`. Nothing else.
13. Check liveness and readiness on loopback. Readiness requires database `ok` and email `ok`; email may be waived only with `--allow-email-not-ready`.
14. Record the result in `deployments.log` and keep three releases.

If the health check fails, the previous release returns automatically, provided every applied migration was additive, or conditional and accepted. If a first deploy fails, there is nothing to return to: the ATM services stop, no release stays current, and the same commit can be deployed again after the fix. After breaking migrations the ATM services are stopped and `restore.sh` is the path, with owner approval.

## 9. Migration compatibility

`scripts/migrations.mjs` classifies each migration by what it means for the previous code still running against the new schema:

- **Additive:** new tables, nullable or defaulted columns, plain indexes, constraints on new tables.
- **Conditional:** new enum values (the previous Prisma client cannot read them), new rules on existing tables, data backfills, triggers on existing tables, dropped indexes, and anything it doesn't recognize.
- **Breaking:** drops and renames, column type changes, `NOT NULL` columns without a default, deletes.

Effect on deploys and rollbacks:

- Deploy: conditional needs `--accept-conditional`. Breaking needs `--allow-breaking`, and the services are stopped before migrating.
- Rollback: refused across breaking migrations; conditional needs `--accept-conditional`.
- The first deploy accepts all classes, because no earlier code exists.

On the 24 repository migrations: 19 additive, **5 conditional**, none breaking. The conditional ones:

- `202611260002_media_lifecycle`
- `202611280003_initial_application_review`
- `202611280005_media_moderation`
- `202611280009_rate_contact_intent`
- `202612260001_s82_email_change_deletion_review` (new enum values)

## 10. Shared-host protection policy

The kit enforces these rules in code, not only in prose:

1. **Service control.** `systemctl` is reached only through `atm_systemctl`, which allows only `atm-*` units and a fixed set of verbs. Nothing in the kit calls apt, PM2, Docker or reboot, or changes firewall rules, users other than `atm` and `atmdb`, cron, other sites or other databases.
2. **No package installs.** If a later step ever needs apt, it must run with `NEEDRESTART_MODE=l` so that no service restarts automatically.
3. **Nginx files.** ATM adds files only under `/etc/nginx/atm` plus one symlink that loads last. Its listen directives carry no `default_server`, `http2` or `ipv6only`. Every server name is an `assamteamandi.com` name, and every zone and variable is `atm_`-prefixed.
4. **Hosts without certificates.** Before its certificate exists, a host answers ACME challenges only and refuses the TLS handshake, so a request can never fall through to another site's certificate.
5. **Nginx changes.** `nginx-site.sh` dumps `nginx -T` before and after a change and runs `nginx -t`. `nginx-defaults.mjs` then proves three things: every listen socket keeps its default server, no new socket appears, and every other server block is byte-identical. Any failure restores the previous ATM state. The graceful reload runs only with `--reload`.
6. **IPv6.** If no other site listens on `[::]:80` or `[::]:443`, `ATM_NGINX_SKIP_IPV6` drops ATM's IPv6 listeners for that port rather than opening a socket ATM would own.
7. **Resource caps** are as in section 6.
8. **Secrets** are generated on the server, never printed, and never placed in an argv. They live in `0600` root files, and `check.mjs` reports names only.
9. **Recovery.** Rollback is code-level. Restore works inside the ATM instance and keeps the previous database. A full server snapshot restore is never an ATM rollback.

The host's existing security posture is outside this kit and was not changed. Its risks are recorded privately for the owner and listed as launch blocker B-13.

## 11. Backup, restore and rollback

- **Nightly backup.** `atm-backup.service` runs `pg_dump -Fc` with a SHA-256 checksum. It then restores the dump into a scratch database inside the ATM instance only, compares the table count and applied migrations, and drops the scratch database. A backup without tables or migration history fails.
- **Retention.** Nightly dumps are kept for 14 days (always at least 7); `pre-deploy` and `pre-restore` dumps for 30 days.
- **Restore.** `restore.sh <dump> --confirm=RESTORE_ATM_DATABASE --apply` verifies the dump and stops the three ATM app services. It takes a pre-restore dump, restores into `atm_restore_<time>` and swaps database names, keeping the old one as `atm_before_restore_<time>`. It then reapplies grants, starts the services and checks health.
- **Rollback.** `rollback.sh [<sha>]` switches code only, subject to the migration classes in section 9.
- **Not covered:** backups stay on the same disk. An off-host copy is launch blocker B-16.

## 12. CI diagnosis

GitHub shows the `CI` workflow as active, but it has **zero runs ever**, including for `cca3b3b`. The repository side checks out:

- **Workflow file:** `.github/workflows/ci.yml` has been on `main` since `5865612` (2 December 2026). It is ASCII with LF line endings and no BOM, and it parses.
- **Triggers:** `push` and `pull_request`, unfiltered.
- **Job:** `verify` on `ubuntu-latest`, 18 steps, using `actions/checkout@v4`, `pnpm/action-setup@v4` and `actions/setup-node@v4`, with `permissions: contents: read`.
- **Repository:** public, organization-owned, not a fork, not archived.

There is no repository-side reason for zero runs. The Actions permission endpoints need an authenticated owner. The most likely cause is that Actions is disabled or restricted at repository or organization level. Owner checks, in order:

1. Organization → Settings → Actions → General → Policies: allow actions for this repository.
2. Repository → Settings → Actions → General: "Allow all actions and reusable workflows", not "Disable actions".
3. The organization's billing or account standing, and any verification notice on the account.
4. Push any commit, or use "Run workflow" if a `workflow_dispatch` trigger is added later. The run should appear.

P02 did not change CI.

## 13. Future CD plan (not implemented)

Once CI runs:

1. A GitHub-hosted Ubuntu 24.04 job builds the same tree with the same commands. It publishes a release tarball with a SHA-256 checksum and a build attestation.
2. `deploy.sh` gains an artifact mode: on a manual command, the server downloads the artifact for an exact commit, verifies it and skips steps 8 and 9 (no server builds).
3. A GitHub environment with required reviewers gates the publish step. The server keeps the pull model: no SSH key or server credential goes into GitHub, and there are no automatic deploys.

## 14. Validation results

Run on 26 December 2026 on the workstation. Docker used the `postgres:17.7-alpine` image already present (no image pull); the throwaway container ran as root with the worktree mounted read-only. The systemd checks used WSL Ubuntu 26.04 (systemd 259).

| Check                                                                                                             | Result                                                                                                                                                                                                             |
| ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `check.test.mjs` and the classifier and comparator suites (Node 24.24.0, container)                               | **25/25 passed**                                                                                                                                                                                                   |
| Same suites on Windows, Node 24.11.0                                                                              | 24 passed, 1 skipped (POSIX permission test; it passes in the container)                                                                                                                                           |
| `bash -n` on every script                                                                                         | passed                                                                                                                                                                                                             |
| shellcheck 0.11.0 (`-S warning`)                                                                                  | passed                                                                                                                                                                                                             |
| Shell dry-run and guard tests (`scripts.test.sh`, bash 5.3, sandbox root with shims)                              | **55/55 passed**                                                                                                                                                                                                   |
| PostgreSQL 17.7, real (`postgres.test.sh`)                                                                        | **33/33 passed**                                                                                                                                                                                                   |
| Nginx 1.28.3, real: `nginx -t` on 3 site combinations next to neighbour sites                                     | 3/3 passed                                                                                                                                                                                                         |
| Neighbour impact (`nginx-defaults.mjs` on real `nginx -T`)                                                        | no impact in all 3 combinations, with the ATM blocks counted in each comparison; an added IPv6 :80 socket is detected and avoided with `ATM_NGINX_SKIP_IPV6=80`                                                    |
| Live edge probes                                                                                                  | allowlisted API request reaches the upstream (502 without one); Admin address gate 403; `www` 301 to apex; ACME path from the webroot; pending host refuses TLS; neighbour still 200                               |
| `systemd-analyze verify` (all 11 units)                                                                           | no syntax or unknown-key messages; only the expected "executable not found" for paths that exist on the server                                                                                                     |
| `systemd-analyze security`                                                                                        | API, web, Admin 1.5; PostgreSQL 2.9 (all "OK")                                                                                                                                                                     |
| PGDG chain, real network (`setup-postgres.sh --apply --fetch-only` as an ordinary user in a temporary WSL prefix) | key fingerprint, signed `InRelease`, index hash and all three `.deb` hashes **verified**, packages unpacked. The library check then stopped, as designed, on ICU 74 and libxml2, which the 26.04 test system lacks |
| ESLint (repository config) and Prettier on the kit                                                                | passed                                                                                                                                                                                                             |
| Secret and co-tenant scan of the kit                                                                              | no keys, passwords, server addresses or other workloads' names                                                                                                                                                     |

Defect found and fixed during validation: the first version of `nginx-defaults.mjs` counted only server blocks nested in `http {}`. Real `nginx -T` output prints each included file as its own top-level section, so the parser found no servers and every comparison passed trivially. The new IPv6 test exposed this. The parser now reads file sections; a dump without server blocks always fails; and the container run requires that the ATM blocks were actually compared.

What the real PostgreSQL test proves:

- The committed `postgresql.conf` and `pg_hba.conf` load. The live values are listen `127.0.0.1`, port 5433, `jit` off, 40 connections and 256 MB buffers.
- `roles.sql` is idempotent.
- All 24 migrations apply as the non-superuser owner, including `pg_trgm`.
- The app role can read and write but cannot create, drop or alter, cannot read migration history, cannot reach other databases, and rejects a wrong password.
- `backup.sh --verify` proves the restore and drops the scratch database. A tampered dump is rejected.
- `restore.sh` restores the backed-up data, keeps the previous database, keeps the grants and object ownership, and touches only ATM units.

**Not validated in P02** (section 17 closes most of these):

- library resolution and relocated start of the PGDG binaries on Ubuntu 24.04 (read-only preflight in P03)
- the systemd sandbox at runtime
- real Next.js and Nest builds inside the 2.5 GB build cap
- Corepack offline pnpm
- certbot webroot issuance
- Nginx 1.24 (the server version) versus the 1.28 tested
- which IPv6 sockets the host's Nginx already has
- SMTP readiness against the live provider (needs approval)

## 15. P03: approvals and exact commands

### Approvals P03 needs (none are granted by this report)

| #   | Approval                                                                                                                                                             |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A1  | Push `infra/p01-production` so the server can clone it (or approve copying a `git archive` of it to the server)                                                      |
| A2  | Server preparation: users `atm` and `atmdb`, ATM directories, private Node.js and pnpm, the repository clone, ATM unit files, `daemon-reload`                        |
| A3  | Start `atm-postgres` (127.0.0.1:5433) and create the roles and database                                                                                              |
| A4  | Add the ATM Nginx files and do graceful `nginx` reloads (once for the pending hosts, once per host going live)                                                       |
| A5  | DNS records for `admin.` and `api.` pointing at the server. The apex and `www` move from the S79 Vercel presentation is a later, separate approval                   |
| A6  | Let's Encrypt certificates `atm-api` and `atm-admin` with certbot `--webroot`. This adds two renewal configurations to the shared certbot, and renewals reload Nginx |
| A7  | Owner SMTP credentials in `/etc/atm/api.env`. The API's readiness probe will authenticate to the SMTP server; no mail is sent                                        |
| A8  | The commit to deploy. The `infra/p01-production` head contains S82 plus this kit; `main` does not contain S82                                                        |
| A9  | The access gate (section 18): who gets a slot. No address is ever allowlisted                                                                                        |

Live email tests, first-admin provisioning, Cloudinary, SMS and public launch are later approvals.

### Commands (operator on the server, as root)

Read-only preflight:

```sh
umask 077; mkdir -p -m 700 /root/atm-p03 && cd /root/atm-p03   # nginx -T dumps include private includes of every site
free -m; uptime; df -h / /opt /var
ss -Hltn '( sport = :3400 or sport = :3401 or sport = :4400 or sport = :5433 )'   # expect nothing
ss -Hltn '( sport = :80 or sport = :443 )'          # which IPv4/IPv6 sockets already exist
ldconfig -p | grep -E 'libicu(i18n|uc)\.so\.74|libxml2\.so\.2|libssl\.so\.3|liblz4\.so\.1|libzstd\.so\.1|libldap|libgssapi_krb5\.so\.2'
nginx -T > nginx-before.txt 2>&1; nginx -t
for t in git curl tar xz sha256sum gpg gpgv dpkg-deb runuser systemd-run flock openssl certbot; do command -v $t >/dev/null || echo "missing $t"; done
timedatectl show -p NTPSynchronized
```

Stop and report instead of continuing if:

- a port is in use
- a library is missing (installing one needs a separate approval)
- a tool is missing
- `nginx -t` fails on the untouched configuration

Kit and host preparation (A1, A2):

```sh
git clone --depth 1 --branch infra/p01-production https://github.com/insight-edge-dev/assamteamandi.git /root/atm-kit
git -C /root/atm-kit rev-parse HEAD                  # record; must equal the approved commit
K=/root/atm-kit/deploy/production
bash $K/scripts/prepare-server.sh                    # dry run: review
bash $K/scripts/prepare-server.sh --apply
bash $K/scripts/generate-secrets.sh --apply          # writes /etc/atm/*.env, role passwords, edge key
stat -c "%a %U:%G" /etc/atm                          # expect 710 root:atmdb
nano /etc/atm/api.env                                # owner fills AUTH_SMTP_HOST/USER/PASSWORD (A7)
/opt/atm/runtime/node/bin/node $K/check.mjs --stage=infrastructure --permissions
```

PostgreSQL (A3):

```sh
bash $K/scripts/setup-postgres.sh                    # dry run
bash $K/scripts/setup-postgres.sh --apply --fetch-only   # verify and unpack; library check
bash $K/scripts/setup-postgres.sh --apply            # initdb, start atm-postgres, roles
```

Nginx, pending hosts first (A4, A9):

```sh
cd /etc/nginx/atm/private
for f in web-access admin-access api-access robots; do install -m 600 $K/nginx/private/$f.conf.example $f.conf; done
bash $K/scripts/gate-access.sh init --apply          # then: grant <web|admin> <slot> --apply
# If the preflight showed no [::]:80 (or [::]:443) socket: export ATM_NGINX_SKIP_IPV6="80" (or "80 443")
ATM_KIT=$K bash $K/scripts/nginx-site.sh api pending --apply          # checks only, no reload
ATM_KIT=$K bash $K/scripts/nginx-site.sh api pending --apply --reload
```

DNS (A5): the owner creates `api` and `admin` A records (and AAAA only if IPv6 is served). Then check from the workstation: `curl -I http://api.assamteamandi.com/.well-known/acme-challenge/x` should return 404.

Certificates and live hosts (A6, A4):

```sh
for h in api admin; do
  certbot certonly --webroot -w /var/www/atm-acme -d $h.assamteamandi.com --cert-name atm-$h \
    --deploy-hook 'nginx -t && systemctl reload nginx'
  ATM_KIT=$K bash $K/scripts/nginx-site.sh $h live --apply --reload
done
```

First deploy (A8). The marketplace host stays pending until the apex DNS move:

```sh
SHA=<approved 40-character commit>
/opt/atm/bin/deploy.sh $SHA --stage=infrastructure           # dry run: review the plan
/opt/atm/bin/deploy.sh $SHA --stage=infrastructure --apply
systemctl enable atm.target atm-api.service atm-web.service atm-admin.service atm-postgres.service
systemctl enable --now atm-backup.timer atm-prune.timer
systemd-run --uid=atm --gid=atm --wait --pipe --collect -p EnvironmentFile=/etc/atm/api.env \
  -p WorkingDirectory=/opt/atm/current/apps/api -E PATH=/opt/atm/runtime/node/bin:/usr/bin:/bin \
  -- /opt/atm/current/apps/api/node_modules/.bin/tsx scripts/bootstrap-taxonomy.ts --dry-run    # then --confirm=BOOTSTRAP_TAXONOMY
/opt/atm/bin/status.sh
nginx -T > /root/atm-p03/nginx-after.txt 2>&1
/opt/atm/runtime/node/bin/node /opt/atm/bin/nginx-defaults.mjs /root/atm-p03/nginx-before.txt /root/atm-p03/nginx-after.txt
```

If the first deploy fails its health check, it stops the ATM services and leaves no release current. Fix the cause and run the same command again: the finished build is reused. Right after a build the retry can be refused because of the load average; wait a few minutes.

Then check from any network:

- `curl https://api.assamteamandi.com/v1/health` returns 200.
- `https://admin.assamteamandi.com/login` loads after the access password.
- Without the access cookie, the Admin answers 403.

`db:seed` is never run in production: the demo data stays out.

After the comparison, delete `/root/atm-p03/nginx-*.txt` and `/root/atm-kit` (`shred -u` for the dumps).

## 16. Launch blocker register

| #    | Blocker                                                                                                                                                                                                                                                                       | Owner of the fix                  |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| B-1  | JSK DLT entity ID                                                                                                                                                                                                                                                             | Owner                             |
| B-2  | JSK DLT template ID                                                                                                                                                                                                                                                           | Owner                             |
| B-3  | Reviewed SMS provider contract and integration (SMS stays off in production until then)                                                                                                                                                                                       | Owner, then development           |
| B-4  | Live SMTP delivery verification (readiness proves login only)                                                                                                                                                                                                                 | Owner approval, then P03+         |
| B-5  | Cloudinary production credentials and verification (`check.mjs --stage=launch` fails without them)                                                                                                                                                                            | Owner                             |
| B-6  | Decision D-16, private evidence storage (evidence uploads return 503 in production until decided)                                                                                                                                                                             | Owner                             |
| B-7  | Real suppliers onboarded                                                                                                                                                                                                                                                      | Owner                             |
| B-8  | Demo data kept out of production (only `db:bootstrap-taxonomy`)                                                                                                                                                                                                               | Operator, verify at launch        |
| B-9  | Privacy policy                                                                                                                                                                                                                                                                | Owner                             |
| B-10 | Terms of use                                                                                                                                                                                                                                                                  | Owner                             |
| B-11 | Final iPhone regression, including the S82 acceptance WebKit rerun that was stopped                                                                                                                                                                                           | Development                       |
| B-12 | GitHub CI running (section 12)                                                                                                                                                                                                                                                | Owner settings                    |
| B-13 | Shared-host security posture accepted, or hardened by its owners, or ATM moved to a dedicated server (private P01 audit)                                                                                                                                                      | Owner decision                    |
| B-14 | Owner launch approval                                                                                                                                                                                                                                                         | Owner                             |
| B-15 | Apex and `www` DNS moved from the S79 Vercel presentation, then the `atm-web` certificate and `web` live site                                                                                                                                                                 | Owner approval                    |
| B-16 | Off-host copies of the database backups (target and encryption to be chosen)                                                                                                                                                                                                  | Owner decision                    |
| B-17 | `apps/web/src/components/contact-options.tsx` fetches the API through the public edge instead of the loopback ingress. All visitors then share the server's address and one rate-limit bucket. It needs a one-line change to use `readRelayConfig(...).api` like `lib/api.ts` | Development                       |
| B-18 | At launch: open `web-access.conf` and `api-access.conf` and empty `robots.conf` (docs/99 section 7). The Admin gate stays                                                                                                                                                     | Operator, at launch               |
| B-19 | Phone verification has no SMS delivery in production, and `admin:provision`, Studio and supplier contact all require a verified phone. Until B-1 to B-3 are closed, or the owner approves another audited method, nobody can become Admin                                     | Owner decision, then development  |
| B-20 | API rate limits count per address (for example 20 sign-ins per minute). Mobile carriers put many users behind one address, so real users could be refused                                                                                                                     | Development, before public launch |

## 17. P03R: defects found by rehearsal, and their fixes (28 December 2026)

The P03 preflight ran the first-time setup end to end for the first time and found defects that the P02 suites, which tested the parts separately, had missed. Local work only: no server was contacted, and nothing was pushed or deployed.

| #    | Root cause                                                 | Effect before the fix                                                                   | Fix                                                                                                                                        |
| ---- | ---------------------------------------------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| K-1  | `atm_unit_allowed` did not list `atm-build.slice`          | `prepare-server.sh` stopped halfway                                                     | The three ATM slices are allowed by exact name; foreign units are refused before anything changes                                          |
| K-2  | `generate-secrets.sh` reset `/etc/atm` to `root:root 0750` | `atmdb` could not reach its configuration; PostgreSQL did not start                     | One shared function sets `root:atmdb 0710`; `setup-postgres.sh` checks readability first                                                   |
| K-3  | The restore check always required migration history        | The backup before the first deploy failed                                               | An empty database is accepted only on a true first deploy and only when proven empty, live and restored. The default check became stricter |
| K-4  | systemd nests `atm-build.slice` in `atm.slice` by name     | Builds and services shared one 2.5 GB cap                                               | `atm-runtime.slice` and `atm-build.slice` are siblings under a 5 GB, 1.5 vCPU parent (section 6)                                           |
| K-5  | `readlink -f` succeeds for a link that does not exist      | Every first deploy stopped at the migration plan, looking for a release named "current" | `current_release` reports "none"; a dangling link is an error                                                                              |
| K-6  | A crash-looping release uses up its units' start limit     | systemd refused to start the good release, so automatic and manual rollback failed      | Start limits are cleared before every restart; a failed restart leads to the health check, not to an abort                                 |
| K-7  | A failed first deploy left its release current             | The same commit could not be deployed again                                             | The services stop and no release stays current; the build is reused                                                                        |
| Node | Corepack's launcher takes `node` from PATH                 | The host's global Node.js 20 ran the pnpm setup                                         | The private runtime comes first on PATH. Its version is checked before a deploy and inside the build                                       |

Two smaller corrections: a normal stop of the Next.js services (exit code 143) no longer counts as a failure, and `scripts.test.sh` now returns a failing exit status when a test fails (it always returned success before).

### Rehearsal

`tests/rehearsal/run.sh` boots a disposable Ubuntu 24.04 with real systemd 255 and cgroup v2, limited to 2 CPUs and 8 GB without swap. Stand-in neighbours (Nginx 1.24 with five sites, PostgreSQL 16, an application on global Node.js 20) run beside ATM. The run follows section 15 with real builds and deploys: **128/128 checks passed**, including the Node suites 25/25, guard tests 100/100, PostgreSQL tests 52/52, the Nginx suite and shellcheck.

| Measured                                        | Result                                                                                                                    |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Build while the services run                    | 84 s; build peak 2,047 MiB, of which 1,800 MiB cannot be reclaimed; services peak 445 MiB; all ATM 2,481 MiB; no OOM kill |
| Neighbour during that build                     | no missed probe; the API missed 1 of 82 during its own restart                                                            |
| Runaway build                                   | held at 2,127 MiB by the throttle; with the throttle lifted, killed at 2.5 GB; the services kept running in both cases    |
| CPU with neighbour, services and build all busy | neighbour 133 %, ATM 66 % (services 54 %, build 11 %) of one core                                                         |
| ATM alone at full load                          | 150 % of one core, its quota                                                                                              |

The web build needs about 1.8 GB, close to the 2 GB throttle. If the application grows, builds slow down before they fail; watch the build time.

### Still to be checked on the server

- the real CPU speed, and so the build time there
- I/O priorities (`IOWeight` depends on the disk scheduler)
- certbot issuance and renewal, DNS, and the public path including IPv6
- SMTP readiness against the live provider
- start at boot, and the behaviour next to the real workloads

## 18. Access gate without addresses (A9, 28 December 2026)

The owner requires access from any network and device, so the address allowlists of P02 are gone.

- **Marketplace and Admin.** The password is asked for on `/__atm/access` only, over HTTPS, and exchanged for a `__Host-` cookie (Secure, HttpOnly, SameSite=Lax, 30 days). Nothing depends on the client address. This is an extra password gate, not MFA.
- **Slots.** `scripts/gate-access.sh` manages 12 slots per host, one person each: 24-character random passwords stored as SHA-512 hashes, 256-bit cookie tokens, expiry enforced by the server, and revocation without a reload. A used slot is never given to someone else.
- **API.** No password gate, because it would break `Authorization: Bearer`, CORS preflight and images. Before launch only health, approved media and contact options are public; web and Admin use loopback.
- **Forwarding.** Browser Basic credentials are removed before the applications.
- **Brute force.** The password page allows 60 requests per minute and address with a burst of 30, separately for each host.
- **Also fixed.** `nginx-site.sh` now restores every ATM file after a rejected change, not only the links. `setup-postgres.sh` no longer enables boot start unless `--enable-at-boot` is given (A3 finding). The API sends `noindex` from Nginx, because the application does so only outside production.
