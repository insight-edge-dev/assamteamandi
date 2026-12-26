# Assam Tea Mandi — Claude Code instructions

Read `AGENTS.md` first: its product invariants, engineering expectations and visual direction apply here unchanged. This file adds what Claude Code needs to work safely in this repository. Keep it short; link to docs instead of copying them.

## What this is

B2B tea-industry discovery and direct-contact platform (assamteamandi.com). Buyers discover suppliers, teas and wholesale reference rates and contact suppliers directly. **No cart, checkout, payments, orders, escrow or commissions** — ever, without an owner decision.

## Repository

| Path                 | What                                                                                                |
| -------------------- | --------------------------------------------------------------------------------------------------- |
| `apps/web`           | Next.js App Router Marketplace, plus Manufacturer Studio (`/studio`) and Buyer Account (`/account`) |
| `apps/admin`         | Separate Next.js Admin app                                                                          |
| `apps/api`           | NestJS REST API, Prisma 7, PostgreSQL, Better Auth (self-hosted, sole provider)                     |
| `packages/contracts` | Generated OpenAPI + TS types (never edit `src/generated` by hand)                                   |
| `packages/config`    | Shared TS config, official domains (`domains.cjs`), ingress helpers                                 |
| `docs/`, `plans/`    | Specs, phase reports, `plans/PHASE_TRACKER.md` (current status)                                     |

Latest state and backlog: the highest-numbered recovery/phase doc in `docs/` (currently `docs/96_…`) and `plans/PHASE_TRACKER.md`.

## Toolchain

- Node **24.11.x** exactly (`.node-version`; `engine-strict=true` refuses Node 25+). On this machine Node 24 is a side-by-side portable install; prepend it to PATH for project commands:
  - Bash: `export PATH="/c/Users/Admin/AppData/Local/Programs/DevCLI/node/node-v24.11.0-win-x64:$PATH"`
  - PowerShell: `$env:Path = "C:\Users\Admin\AppData\Local\Programs\DevCLI\node\node-v24.11.0-win-x64;$env:Path"`
- pnpm **11.9.0**. Install with `pnpm install --frozen-lockfile` only; never regenerate the lockfile to fix an install.
- Git must keep LF: this clone sets `core.autocrlf=false` locally (Git for Windows defaults to `true`, which breaks `format:check`).

## Local services and ports

| Port               | Owner                                                                                                  |
| ------------------ | ------------------------------------------------------------------------------------------------------ |
| 5432               | **Unrelated PostgreSQL (another project). Never touch.**                                               |
| 5433               | Project PostgreSQL (`compose.yaml`, volume `assam-tea-mandi_postgres_data`)                            |
| 3000 / 3001 / 4000 | `pnpm dev` web / admin / API against `.env` (public pages only; no live auth delivery in development)  |
| 3100 / 3101 / 4100 | Owner-review demo stack (`demo:local`), and the browser-test harness — they collide; run one at a time |
| 3001 + 4106        | Admin Playwright suite (fixture API)                                                                   |

Owner-review stack (full auth with offline email/SMS harness, separate `assam_tea_mandi_s61b_*` database, credentials in git-ignored `tmp/local-ui-demo/credentials.json` — never print it):

```powershell
pnpm db:up; pnpm build
$env:NODE_ENV='development'; $env:DEPLOYMENT_ENV='development'; $env:ASSAM_LOCAL_DEMO='enabled'
pnpm --filter @assam/api demo:local provision --confirm=LOCAL_S61B_DEMO   # once
pnpm --filter @assam/api demo:local start --confirm=LOCAL_S61B_DEMO
```

Marketplace http://127.0.0.1:3100 · Studio /studio · Account /account · Admin http://localhost:3101 (keep the different hostnames) · API http://127.0.0.1:4100/v1/health. Details: `docs/LOCAL_UI_UX_TESTING_GUIDE.md`.

## Checks (CI order, `.github/workflows/ci.yml`)

`pnpm format:check` · `pnpm lint` · `pnpm contracts:check` · `pnpm typecheck` · `pnpm db:validate` · `pnpm test:unit` · `pnpm test:integration` · `pnpm build` · `pnpm --filter @assam/api test:web` · Admin: `pnpm --filter @assam/admin exec playwright test` · Journey: `pnpm --filter @assam/api test:acceptance`.

Integration, browser and acceptance harnesses create and drop their own uniquely named databases; they refuse non-local targets. Run `contracts:generate` after API DTO changes and commit the result.

## Database safety

- Never `prisma migrate reset`, `docker compose down -v`, volume removal or unreviewed destructive SQL against the project database.
- Before migrating a database that holds data: timestamped `pg_dump`, verify it restores into an isolated database, rehearse the migration there, compare, then apply.
- New migrations: additive, reviewed, `pnpm db:migrate --name <name>`. Seeds (`db:seed`, `demo:local`) are development-only.

## Secrets and external services

- Never print or commit `.env` values. The root `.env` holds owner credentials (SMTP, JSK SMS, Cloudinary). In `development`/`test`, live delivery is off (`liveDelivery()` returns null) and media routes to the local adapter; keep it that way.
- Never send real email/SMS, upload real evidence, deploy, push, or change DNS without explicit owner approval. The S79 Vercel presentation is separate; do not touch it.
- Do not resolve Open decisions in `docs/11_DECISIONS.md` (D-11, D-12, D-16, …) silently.

## Git and documentation

- Work on a phase branch (`sNN/<topic>`); commit focused changes; never force-push.
- Each phase ends with a numbered report in `docs/` (next free number) and a `plans/PHASE_TRACKER.md` entry that states only verified results, with exact test counts.
- Definition of done: API + DTO validation + OpenAPI + integration tests + browser tests (320–430px and desktop, keyboard), CI-equivalent run green, report written, nothing claimed as live-verified unless it was.
