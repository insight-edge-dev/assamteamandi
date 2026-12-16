# Assam Tea Mandi - Codex Starter Pack

The original context pack was designed to be extracted directly into the EMPTY Windows folder:

Desktop/InsideEdge/assamteamandi

The original product context is preserved below. Phases 0 and 1 are owner-approved. Phase 2 account/session/contact code is implemented locally. Since S81, Better Auth (self-hosted) is the only identity provider; live email, SMS and recovery acceptance remains pending (see [S81 report](docs/95_S81_CORE_PLATFORM_HARDENING.md)). Private dashboards remain deferred.

Phase 2 local instructions/results and desktop/mobile screenshots: [verification report](docs/20_PHASE_2_LOCAL_WEB_VERIFICATION.md). `pnpm setup:local` preserves existing configuration and adds only missing random local session/encryption keys. Provider settings remain blank until separately approved; no fixed OTP or test-login bypass is available. The owner already owns SMS/DLT, and live messaging is not configured or sent.

## Local development

Requirements: Node.js 24.11.x (see `.node-version`), pnpm 11.9.0, Docker Desktop with a running Linux-container daemon for database checks. Dependency downloads require npm registry access; Docker needs permission to access its own configuration and daemon. No cloud accounts are needed.

From the repository root:

```powershell
pnpm install --frozen-lockfile
pnpm setup:local
pnpm db:up
pnpm db:generate
pnpm db:validate
pnpm db:deploy
pnpm db:check
pnpm db:status
pnpm db:seed
pnpm dev
```

`setup:local` creates an ignored root `.env` using a random local database password and preserves any existing file. Alternatively copy `.env.example` to `.env` and replace `REPLACE_WITH_LOCAL_PASSWORD` in both database settings. The web config, API dev/start scripts, Prisma config and database check explicitly load the root environment. Never use production credentials for these commands.

- Web: <http://localhost:3000> (database-backed marketplace; development/staging are noindex).
- API liveness: <http://localhost:4000/v1/health> (not a database readiness assertion).
- Development API docs: <http://localhost:4000/v1/docs>.
- Development OpenAPI JSON: <http://localhost:4000/v1/openapi.json>.

The API and web dev processes watch source changes. Ctrl+C stops the dev processes. `pnpm db:down` stops Compose without deleting its database volume. Project PostgreSQL binds to `127.0.0.1:5433` on the host and uses port 5432 inside its container; there is no remote database provisioning. Port 5433 avoids the existing PostgreSQL instance on host port 5432. Keep the port in your local DATABASE_URL consistent with `.env.example`; `setup:local` preserves existing files and will not rewrite an older URL automatically. The isolated CI database retains its own port 5432 mapping.

If Docker/API data access is unavailable, the web renders an honest unavailable state; it never substitutes hardcoded supplier data. Do not bypass Docker permissions or change unrelated system configuration. Foundation verification is in `docs/14_PHASE_0_VERIFICATION.md`; Phase 1 evidence is in `docs/15_PHASE_1_VERIFICATION.md`.

`db:seed` is an explicit local-only command, never an application-startup or production import. It creates visibly fictional, unverified demo companies/products and preserves existing records. `DEPLOYMENT_ENV` distinguishes development, test, staging and production independently of Next.js build mode. Set it explicitly in each environment: production APIs exclude all demo suppliers, products, media and aliases, and the web rejects demo responses. Development/staging metadata and robots directives remain noindex. A production build alone does not mean a public production environment. No production service is configured or deployed here.

Public routes: `/companies`, `/companies/[companySlug]`, `/teas`, `/companies/[companySlug]/teas/[productSlug]`, `/categories/[slug]` and `/regions/[slug]`. UUIDs remain internal stable identifiers. Historical company/product slugs resolve to permanent canonical redirects. Public APIs and taxonomy live under `/v1`; generated contracts are shared with future mobile consumers.

## Workspace and checks

```text
apps/web              Next.js App Router + Tailwind, local Outfit/DM Sans
apps/api              NestJS discovery services, PostgreSQL/Prisma, REST + OpenAPI
packages/contracts    Generated OpenAPI schema and TypeScript types
packages/config       Shared TypeScript defaults; root lint/format conventions
scripts               Local environment setup
```

```powershell
pnpm contracts:generate
pnpm format:check
pnpm lint
pnpm typecheck
pnpm build
pnpm --filter @assam/web exec playwright install chromium webkit
pnpm test
```

CI also checks generated-contract drift, Prisma validation and connectivity against an isolated PostgreSQL service. `pnpm contracts:check` compares regenerated files against Git; use it once generated files have been committed. Never edit generated API types directly. No remote repository or CI run is created automatically.

Individual checks: `pnpm test:unit`, `pnpm test:integration`, `pnpm test:web`. Integration/browser harnesses create uniquely named local test databases, deploy migrations, seed synthetic data and remove only their own databases afterwards. Browser tests use owned API/web processes on ports 4100/3100, preserving development servers on 4000/3000. The PostgreSQL role needs local CREATE DATABASE permission; production/non-local test targets are refused. Browser screenshots, traces and HTML reports are ignored artifacts under `apps/web/test-results` and `apps/web/playwright-report`. WebKit uses an iPhone profile but is not physical iPhone testing. Chromium tests full skip-link/Tab navigation; Windows WebKit's form-field tabbing is tested without changing OS/browser preferences.

`pnpm --filter @assam/api start` and `pnpm --filter @assam/web start` run the built applications. API documentation routes are disabled for `NODE_ENV=production`; local production-build verification does not deploy anything.

## Foundation boundaries

Authentication uses Better Auth (self-hosted, S81) with mandatory email confirmation and same-user phone confirmation; Supabase was removed. Web clients use an opaque HttpOnly session cookie; native (Flutter) clients use `POST /v1/auth/token` and `/v1/auth/token/revoke`. Private API modules enforce server-side authentication and organisation authorisation. Contact options are informational disclosures; no destinations or production resolution are exposed. Search throttling defaults to 300 requests/minute per API peer and can be configured with PUBLIC_RATE_LIMIT. A shared store/trusted-proxy policy must be reviewed before a multi-instance production deployment.

Prisma now includes the approved discovery schema, generated client and reviewed additive migration. `pnpm db:deploy` applies migrations to the explicitly configured database; nothing resets data or migrates automatically at application startup. Slug history reserves names, composite foreign keys enforce media ownership, and database checks separate demo/publication/verification states. The Phase 1 pre-migration backup is `/tmp/phase1-before.dump` inside the project container. Rollback strategy: roll back application code while retaining additive schema; restore the backup into a separate local database for review if needed. Do not drop live tables or reset the development volume. Future migrations use `pnpm db:migrate --name <descriptive_name>` after review. Connectivity smoke checks run only `SELECT 1` and refuse production/non-local targets.

Open choices remain in `docs/11_DECISIONS.md`. No object-storage provider, identity, SMS, email or paid-service integration is configured. Public media currently demonstrates approved project-authored monograms; real supplier photography, brochures and storage-provider integration need approved assets and later media workflows. Original requirements remain authoritative.

Phase 2 history (Supabase architecture, M1 proofs) is in `docs/17_PHASE_2_SUPABASE_ARCHITECTURE.md` and `docs/18_PHASE_2_M1_VERIFICATION.md`; it is superseded by the S81 decisions in `docs/11_DECISIONS.md`.

## Operator commands (S81)

All read `DATABASE_URL` from the root `.env`, never print it, and require an explicit dry run or confirmation token:

```powershell
pnpm db:bootstrap-taxonomy -- --dry-run                      # reference taxonomy for a fresh database
pnpm db:bootstrap-taxonomy -- --confirm=BOOTSTRAP_TAXONOMY
pnpm --filter @assam/api auth:prune-expired -- --dry-run     # expired sessions, links and quota windows
pnpm --filter @assam/api auth:prune-expired -- --confirm=PRUNE_EXPIRED_AUTH
```

Nothing schedules `auth:prune-expired`; run it daily from the host scheduler once hosting is chosen. With `DEPLOYMENT_ENV=production`, the API, web and admin refuse to start unless their public origins are the official ones in `packages/config/domains.cjs`, and the API requires SMTP email settings (`AUTH_EMAIL_DELIVERY=smtp`). See `.env.example` for every variable by surface.

## Brand implementation

The marketplace follows `docs/13_BRAND_DESIGN.md` and its approved image. All six fixed palette tokens remain in `apps/web/src/app/globals.css`; components use Tailwind utilities and shared primitives in `apps/web/src/components/ui.tsx`. Forest opacity variants provide restrained separators and accessible form borders/placeholder text. Small text uses Forest/Paper. The Paper/Forest presentation follows the approved light brand direction.

Outfit and DM Sans are self-hosted through the Fontsource variable packages (SIL Open Font License included). Synthetic company/catalog fixtures are visibly labelled, remain unverified and are blocked from production public discovery. No facility photographs, testimonials, credentials or market statistics are fabricated. Real licensed supplier imagery remains an owner-supplied asset dependency.

## What this project is

Assam Tea Mandi is a B2B directory and direct-connection platform for the complete tea industry: manufacturers, estates, factories, brands, wholesalers, exporters, distributors and bulk suppliers. Public company/product discovery is open; direct contact requires a normal-user account. Every business gets a standardized profile and self-service dashboard, moderated by admins.

Two planned extensions are included:

1. Supplier-controlled wholesale rate listings: grade, SKU, optional INR/kg price, MOQ and quote validity; contact the supplier directly.
2. Tea Knowledge Hub: original tea-industry guides, educational articles, market updates and editorial content.

No e-commerce checkout, platform-managed orders, payments or shipping.

## How to begin on Windows

1. Download this ZIP and extract its CONTENTS into Desktop/InsideEdge/assamteamandi. Do not end up with a double-nested assamteamandi-starter folder.
2. Open the assamteamandi folder in VS Code or Codex.
3. Create a Git repository if one does not exist. Do not upload secrets.
4. Open FIRST_CODEX_PROMPT.md and send its prompt to Codex.
5. Approve the architecture and open choices before asking Codex to implement the full platform.
6. Have Codex build and verify one phase at a time, beginning with plans/00_FOUNDATION.md.

## What is inside

- AGENTS.md: concise persistent instructions Codex reads in this repository.
- FIRST_CODEX_PROMPT.md: exact initial prompt for Codex.
- docs/: detailed product, UX, service, API, data, security and editorial specifications.
- plans/: staged implementation goals and phase acceptance checks.
- .env.example: configuration variable names only, with no secrets.
- .gitignore and .editorconfig: repository hygiene.
- references/: original planning PDF supplied by the project owner.

## Project governance

Confirmed requirements and proposed improvements are separated in docs/11_DECISIONS.md. New interpretations should be recorded there with date and approval status. The developer must not claim that proposed decisions have already been approved.

## Suggested stack

- Web: Next.js App Router + TypeScript + Tailwind CSS.
- Backend: NestJS REST API + TypeScript.
- Database: PostgreSQL; Prisma as the initially proposed ORM (confirm before implementation).
- Repository: pnpm workspaces.
- Media: S3-compatible object storage plus CDN.
- Auth: one OIDC-capable identity solution shared by web and future mobile; provider to be chosen.
- Future app: Flutter reusing the backend API.

Version: starter context pack, 17 November 2026.
