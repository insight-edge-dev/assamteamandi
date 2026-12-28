# Production deployment kit

The Assam Tea Mandi production stack runs on a single Ubuntu 24.04 server. **That server also runs other, unrelated workloads.** Everything in this kit is built around one rule: ATM may never change, restart, slow down or replace anything that is not ATM's.

- How the stack fits together, and how the kit was checked: [docs/98](../../docs/98_ATM_P02_PRODUCTION_DEPLOYMENT_KIT.md).
- How to operate it (deploy, rollback, backups, removal): [docs/99](../../docs/99_PRODUCTION_OPERATIONS_RUNBOOK.md).

## Layout

| Path                | What                                                                                                                                                                                                                                   |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `versions.env`      | Pinned Node.js, pnpm and PostgreSQL versions, with SHA-256 checksums                                                                                                                                                                   |
| `env/*.env.example` | Templates for `/etc/atm/{api,web,admin,migrate}.env`. Each variable is tagged `[fixed]`, `[generated]`, `[pending]` or `[optional]`                                                                                                    |
| `check.mjs`         | Checks the environment files before launch. It prints variable names only, never values. Stages: `infrastructure` and `launch`                                                                                                         |
| `nginx/`            | `atm.conf` is the single entry point (enabled last, as `zz-assamteamandi.conf`). Also holds shared snippets, a live and a `pending` site variant for each host, and examples of the private includes                                   |
| `systemd/`          | `atm-api`, `atm-web`, `atm-admin` and `atm-postgres` services, `atm.slice` (ceiling for everything ATM) with its children `atm-runtime.slice` (services) and `atm-build.slice` (builds), `atm.target`, and the backup and prune timers |
| `postgresql/`       | Configuration and access rules for the private PostgreSQL 17 instance (127.0.0.1:5433), plus the role SQL                                                                                                                              |
| `scripts/`          | Server preparation, PostgreSQL setup, secret generation, deploy, rollback, backup and restore checks, restore, Nginx site switching, status, removal, the migration classifier and the Nginx neighbour-impact checker                  |
| `tests/`            | Node test suites, shell dry-run tests, real PostgreSQL and Nginx tests, and `rehearsal/`: the whole kit end to end on a throwaway Ubuntu 24.04 with real systemd                                                                       |

## Guarantees the scripts enforce

- **Dry run by default.** Nothing changes without `--apply`. Destructive operations also need an explicit `--confirm=` word.
- **`systemctl` only for `atm-*` units.** It is called only through `atm_systemctl`, which refuses any other unit. There are no `apt`, PM2, Docker or reboot calls anywhere. Nginx is reloaded only by `nginx-site.sh --reload`, and only after `nginx -t` passes and `nginx-defaults.mjs` proves that no other site changed.
- **Private runtime.** pnpm, builds, migrations and services run on ATM's own Node.js. A missing or different version is an error, never a fallback to the host's Node.js.
- **Capped builds.** Builds run sequentially as the unprivileged `atm` user, inside `atm-build.slice` (2.5 GB memory, one CPU, lowest CPU and I/O priority). They start only when the host has at least 3.5 GB available memory, 8 GB free disk and a load average below 1.5.
- **Migrations are classified before they run.** Each one is rated additive, conditional or breaking, and code rollbacks follow those classes. Every deploy first takes a backup and proves it restores.
- **Secrets stay out of logs and the repository.** They are generated on the server, never printed, and kept in `root:root 0600` files.

## Local validation

Run from the repository root on a workstation with Docker. It uses a PostgreSQL 17 image; nothing is installed on the host:

```sh
node --test deploy/production/check.test.mjs deploy/production/tests/*.test.mjs
docker run --rm -v "$PWD:/work:ro" -w /work postgres:17.7-alpine \
  sh -c 'apk add --no-cache bash >/dev/null && bash deploy/production/tests/run-in-container.sh'
```

The full rehearsal needs WSL with systemd instead of Docker. It boots a disposable Ubuntu 24.04 (2 CPUs, 8 GB, no swap), follows docs/98 section 15 with stand-in neighbours, builds and deploys for real, and removes ATM again. It includes the suites above. Nothing is installed in WSL and no server is contacted:

```sh
git bundle create /mnt/c/path/atm.bundle HEAD
bash deploy/production/tests/rehearsal/run.sh /mnt/c/path/atm.bundle <40-character sha>   # as root in WSL
```
