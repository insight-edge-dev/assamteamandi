# Phase 0 verification

Date: 17 November 2026. Scope: approved repository foundation only.

Status: Phase 0 foundation complete. The owner approved the Tailwind refactor and project-local PostgreSQL port 5433. Loaded-font, keyboard, all six responsive widths, healthy database startup, SQL connectivity, Prisma validation and migration status checks passed. Phase 1 has not started and requires separate approval. The final port-resolution section below supersedes earlier database blockers, which are retained as history. Browser screenshot capture, remote CI execution and separate fresh-clone verification limits remain documented.

## Implemented workspace

```text
.github/workflows/ci.yml
.env.example                    Safe variable names and local placeholders
.node-version                   Node 24.11.0
package.json                    pnpm 11.9.0; root workflow scripts
pnpm-workspace.yaml             Workspace and dependency build policy
pnpm-lock.yaml                  Exact resolved dependencies
compose.yaml                    Loopback PostgreSQL with persistent local volume
eslint.config.mjs               TypeScript checks and scoped Next.js lint rules
prettier.config.mjs
apps/
  api/
    prisma.config.ts
    prisma/schema.prisma        Datasource only; no domain tables or migrations
    prisma/migrations/.gitkeep
    scripts/                    OpenAPI export; local SELECT 1 check
    src/
      common/                   Errors, request IDs/logging, app configuration
      config/                   Safe environment validation
      health/                   GET /v1/health and response DTO
      app.module.ts
      main.ts
    test/                       Environment and HTTP integration tests
  web/
    src/app/                    Temporary shell, brand tokens, metadata, favicon
    src/env.ts                  Public API URL validation
    next.config.ts              Root environment loading
packages/
  config/                       Shared strict TypeScript base
  contracts/
    openapi.json                Generated API document
    src/generated/api.ts        Generated consumer types
    src/index.ts                Type-only exports
scripts/setup-local.mjs          Preserves existing .env; random local password
```

The existing product context is retained. README now documents actual setup and commands. Approved decisions are recorded in docs/11_DECISIONS.md; AGENTS.md routes future visual work to the approved brand guide and image.

## Command results

| Check                                  | Result              | Evidence                                                                      |
| -------------------------------------- | ------------------- | ----------------------------------------------------------------------------- |
| Git initialization                     | Passed              | Local repository initialized; no remote or commit created                     |
| `pnpm install --frozen-lockfile`       | Passed              | Already up to date; exit 0                                                    |
| `pnpm peers check`                     | Passed              | No peer dependency issues found                                               |
| `pnpm setup:local`                     | Passed              | Existing local environment preserved                                          |
| `pnpm contracts:generate`              | Passed              | OpenAPI exported and TypeScript generated                                     |
| Contract reproducibility               | Passed              | SHA-256 hashes identical before/after regeneration of both generated files    |
| `pnpm format:check`                    | Passed              | All matched files use Prettier code style                                     |
| `pnpm lint`                            | Passed              | Zero errors or warnings on final source                                       |
| `pnpm typecheck`                       | Passed              | API, web and contracts; web generates route types first                       |
| `pnpm test`                            | Passed              | 2 suites; 14 tests passed                                                     |
| `pnpm build`                           | Passed              | API compilation, contracts typecheck, optimized statically rendered web shell |
| Final favicon web rebuild              | Passed              | `/`, `/_not-found` and `/icon.svg` generated                                  |
| `pnpm db:validate`                     | Passed              | Prisma schema is valid                                                        |
| `docker compose config --quiet`        | Passed with warning | Configuration valid; Docker config access warning persists                    |
| `docker compose up -d --wait postgres` | Blocked             | Docker configuration unreadable; daemon named pipe absent                     |
| `pnpm db:check`                        | Blocked             | Local PostgreSQL unavailable; nonzero exit                                    |
| `pnpm db:status`                       | Blocked             | Prisma schema engine cannot connect; nonzero exit                             |
| `git check-ignore .env`                | Passed              | `.env` is ignored                                                             |
| Remote CI execution                    | Not run             | Workflow added; no remote repository or hosted run requested                  |
| Separate fresh clone installation      | Not run             | Frozen install verified in this workspace; no remote/committed baseline yet   |

ESLint 9.39.5 reports its upstream end-of-support warning during dependency resolution. It is pinned because the official Next.js lint configuration's import, React and accessibility plugins declare ESLint 9 peers; ESLint 10 produced peer conflicts. No peer requirements were overridden. Revisit this compatibility limit when that plugin stack supports ESLint 10. Prisma uses stable 7.10.1 rather than the registry's 8.0.0 release candidate.

## HTTP and test coverage

The combined root `pnpm dev` command also passed: both application watchers started, the API compiled with zero errors, and actual requests to the web shell and API health endpoint returned HTTP 200. Next.js generated apps/web/AGENTS.md with framework-specific guidance during the first development launch; it is retained.

The API dev watcher compiled with zero errors and served actual HTTP 200 responses from `/v1/health`, `/v1/docs` and `/v1/openapi.json`. Liveness returns `{"status":"ok","service":"assam-tea-mandi-api"}` and does not claim database readiness. Development documentation is disabled by the production bootstrap condition.

Tests cover valid/invalid environment values and secret-safe validation errors, liveness, server-generated request IDs, safe 404/500 responses, response security headers, configured browser-origin policy, OpenAPI schema structure, validated DTO acceptance and 422 rejection of malformed/unexpected fields. The validation probe and failure controller exist only in tests; they are not application endpoints.

Generated ErrorDto documents stable `error_code`, `message` and `request_id`. Logs exclude URLs, headers, query strings, bodies and contact destinations.

## Brand, responsive and browser checks

Read docs/13_BRAND_DESIGN.md and inspected references/Brand_Direction_Modern_Tea_Market.png before implementing the shell. Applied the exact six tokens, solid Forest masthead, Paper background, restrained Sage panel, Outfit headings and DM Sans body. Font packages are local and include their SIL Open Font License. The SVG favicon is a temporary typographic monogram, not a final approved logo.

Inspected actual full-page browser screenshots at desktop 1440px and all required mobile widths. Native window resizing has a minimum size, so mobile checks used explicit device emulation and confirmed the actual `innerWidth`:

| Requested width | Actual inner width | Document scroll width | Overflowing content elements |
| --------------- | ------------------ | --------------------- | ---------------------------- |
| 320             | 320                | 320                   | 0                            |
| 360             | 360                | 360                   | 0                            |
| 375             | 375                | 375                   | 0                            |
| 390             | 390                | 390                   | 0                            |
| 430             | 430                | 430                   | 0                            |
| 1440            | 1440               | 1440                  | 0                            |

Browser checks confirmed both fonts loaded, body background `rgb(246,247,240)`, masthead `rgb(24,63,53)`, no external page resources and `noindex,nofollow`. Actual Tab/Enter input verified visible outlines, skip-link focus transfer to main, logical navigation order and the primary anchor's focus transfer to About. Mobile screenshots were inspected with reduced motion emulated; no decorative animation is present.

The browser tool denied saving screenshots into the local checkout because its configured workspace roots do not include that path. Inline screenshots were successfully captured and inspected instead; no permission workaround was used. No screenshot artifacts are claimed in this repository.

Final mobile Lighthouse audit of the production build:

- Accessibility: 100.
- Best practices: 100 (the initial missing-favicon error was fixed).
- SEO: 60, deliberately limited by `noindex,nofollow` on the temporary preview.
- Agentic browsing: 100; audit also reported CLS 0.043 as a near-perfect scored item.

Separate cold-cache local desktop trace: LCP 150ms; CLS 0.05; CPU 1x and no network throttling. These are local lab observations, not production/mobile performance promises. INP, real-device testing and field data are not established by this check. Automated accessibility scoring does not replace assistive-technology testing or owner visual review.

## Tailwind-first correction — 17 November 2026

Refactored the existing frontend in place at the owner's request. `page.tsx` now uses Tailwind utilities for layout, spacing, typography, colors, borders, responsive behavior, hover states and keyboard focus. Shared utility strings cover page width, focus rings and eyebrow typography. `layout.tsx` uses utilities for the global page presentation. `globals.css` contains only the Tailwind import, six exact brand variables and Tailwind v4 `@theme inline` color/font tokens. All previous custom component/layout selectors and media queries were removed. Outfit and DM Sans remain self-hosted; no component library or dependency was added.

Verified installed Tailwind and `@tailwindcss/postcss` 4.3.5; PostCSS 8 resolves through Next.js and the plugin. The existing `postcss.config.mjs` correctly enables `@tailwindcss/postcss`. The CSS-first theme remains in `globals.css`; no legacy JavaScript Tailwind config is needed.

Requested checks passed after the refactor: `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test` (14 tests, 2 suites), and `pnpm build`. Formatting was applied only to the three frontend source files. SHA-256 comparisons confirmed all 29 inventoried backend/Prisma/contracts source files and database/dependency configuration files were unchanged.

Captured before/after geometry and computed styles for 34 rendered elements at actual viewport widths 320, 360, 375, 390, 430 and 1440px. All measured element rectangles, typography and spacing matched, with no horizontal overflow. The only computed-style string difference was Tailwind's equivalent color-space representation for `border-forest/20`, replacing the original RGBA separator declaration. Phase 0 remains implemented with acceptance pending; this correction does not approve Phase 1 or resolve the existing database blockers.

Correction browser limitation: the refactored 360px full-page screenshot was captured and inspected. Further screenshot calls intermittently stalled with `Page.captureScreenshot timed out`; the final screenshot sweep and repeat keyboard-input checks could not be completed. All six before/after geometry/style checks had already completed successfully in the live browser. Focus, skip-link targets and anchor semantics remain in place, with utility-based focus styles. This limitation is not presented as a passing screenshot/keyboard retest.

## Repeat verification after Tailwind approval - 17 November 2026

No visual design, application source, architecture, Windows permissions or Docker configuration was changed for these checks. Used the existing production build through `pnpm --filter @assam/web start`.

### Browser fonts - passed

After awaiting `document.fonts.ready`, inspected computed styles on the rendered page:

| Element                        | Computed font family                    | Computed weight |
| ------------------------------ | --------------------------------------- | --------------- |
| H1 and panel H2                | `"Outfit Variable", Arial, sans-serif`  | 450             |
| Masthead identity              | `"Outfit Variable", Arial, sans-serif`  | 550             |
| Body, navigation and body copy | `"DM Sans Variable", Arial, sans-serif` | 400             |
| Main action link               | `"DM Sans Variable", Arial, sans-serif` | 600             |

The FontFaceSet contained `Outfit Variable` with status `loaded` and weight range `100 900`, and `DM Sans Variable` with status `loaded` and weight range `100 1000`. Explicit font checks returned true for both. This confirms loaded faces and applied computed styles, not just declared CSS family names.

### Keyboard and focus - passed

Repeated real Tab, Shift+Tab and Enter input at 375px mobile and 1440px desktop. Forward focus order was Skip to content, Assam Tea Mandi home, About the platform, Meet Assam Tea Mandi. All focused links were inside the viewport with solid 3px outlines and 5px outline offsets. Masthead links used Honey `rgb(240,189,98)` outlines; skip/main links used Clay `rgb(193,123,72)` outlines. The skip link became visible and Enter moved focus to `main` with `#main`. Both About links moved focus to the `about` section with `#about`; reverse tabbing moved from the main action back to navigation. No keyboard trap was observed in the tested sequence.

### Responsive layout - passed

Repeated live browser device emulation with reduced motion enabled. Waited for fonts before inspecting geometry. No header, main or footer content extended outside the viewport. The main action remained approximately 263.08 x 51.98px throughout.

| Requested/actual inner width | Client width | Scroll width | Main grid columns     | Overflow elements |
| ---------------------------- | ------------ | ------------ | --------------------- | ----------------- |
| 320                          | 320          | 320          | 280px                 | 0                 |
| 360                          | 360          | 360          | 320px                 | 0                 |
| 375                          | 375          | 375          | 335px                 | 0                 |
| 390                          | 390          | 390          | 350px                 | 0                 |
| 430                          | 430          | 430          | 390px                 | 0                 |
| 1440                         | 1440         | 1440         | 689.219px / 430.781px | 0                 |

Screenshot capture again stalled in the browser tool and was canceled; no new six-width screenshot sweep is claimed. The completed font, keyboard and responsive results above came from the live browser, independently of screenshots. Earlier screenshots and the Tailwind correction's 360px screenshot remain the available visual inspection evidence.

### Docker and PostgreSQL - blocker before port approval

Docker Desktop and `com.docker.backend` processes are running. The sandbox still cannot read the Docker user config or access its named pipe. An explicitly approved, read-only check in the user context succeeded: `docker info` returned server version `29.4.1`. This required no permission or configuration changes.

Initially `docker compose ps` showed no project containers. Both `pnpm db:check` and `pnpm db:status` failed for the configured local project database. Starting the previously approved Compose service pulled `postgres:17.7-alpine` and created the project network, volume and container, but startup failed:

```text
ports are not available: exposing port TCP 127.0.0.1:5432 -> 127.0.0.1:0:
listen tcp4 127.0.0.1:5432: bind:
An attempt was made to access a socket in a way forbidden by its access permissions.
```

Read-only listener inspection identified process `postgres`, PID `8160`, already listening on `0.0.0.0:5432` and `[::]:5432`. Windows TCP exclusion ranges did not include 5432 or 5433. No listener was found on 5433. The project container `assam-tea-mandi-postgres-1` is in `Created` state, not running or healthy. The existing PostgreSQL process was not stopped, altered or repurposed; its databases and credentials were not changed.

Permission requested: map only this project's PostgreSQL to `127.0.0.1:5433:5432` and update its local DATABASE_URL, example and setup instructions consistently. Do not apply this until the owner approves. After approval, rerun Compose startup, local SELECT 1, Prisma validation and migration status before marking database acceptance satisfied. No business migration or Phase 1 implementation is authorized by this request.

### Approved port resolution and final database verification

The owner subsequently approved project-local port 5433. Updated Compose to `127.0.0.1:5433:5432`, `.env.example` and only the port in the ignored local DATABASE_URL, preserving all credentials and other environment values. README setup instructions now explain host versus container ports and the separate CI mapping. Windows permissions, Docker Desktop configuration, the existing PostgreSQL process and application design/architecture were not changed.

| Command/check                                          | Actual result                                                            |
| ------------------------------------------------------ | ------------------------------------------------------------------------ |
| `docker compose config --quiet`                        | Passed, exit 0 in the approved user context                              |
| `docker compose up -d --wait postgres`                 | Passed; project container started and became healthy                     |
| `docker compose ps`                                    | `127.0.0.1:5433->5432/tcp`, healthy                                      |
| `pnpm db:validate`                                     | Passed; Prisma schema valid                                              |
| `pnpm db:check`                                        | Passed; live local PostgreSQL `SELECT 1` succeeded                       |
| Initial `pnpm db:status` on fresh database             | Exit 1: no migration history; database not yet managed by Prisma Migrate |
| Read-only public-table inventory before initialization | Empty; no application tables                                             |
| `pnpm db:deploy`                                       | Passed; no migrations found and no pending migrations to apply           |
| Repeated `pnpm db:status`                              | Passed, exit 0: `Database schema is up to date!`                         |
| Repeated `pnpm db:check`                               | Passed                                                                   |
| Public-table inventory after initialization            | Only `_prisma_migrations`; no business tables or domain migrations       |
| Existing PostgreSQL instance                           | `postgres` PID 8160 remained running on its existing host port 5432      |

The first migration-status failure was an uninitialized-history condition, not a remaining connection failure. Running the existing deploy script initialized only Prisma's metadata in this verified-empty project database. Fresh-local README instructions and CI now run `pnpm db:deploy` before migration status so they reproduce the successful sequence. CI retains its isolated port 5432 mapping; no remote CI run is claimed.

There are no remaining local database blockers. The project container is left running for development with its named volume intact. The earlier production-build, lint/typecheck/14-test results and repeated font/keyboard/responsive checks remain valid; no application source changed in this port-resolution task. Phase 0 is complete, and the Phase 1 proposal below still awaits separate approval.

## Historical Docker blockers before Desktop was running

```text
WARNING: Error loading config file: open C:\Users\ABHISHEK KUMAR\.docker\config.json: Access is denied.
unable to get image 'postgres:17.7-alpine': failed to connect to the docker API at npipe:////./pipe/docker_engine;
check if the path is correct and if the daemon is running:
open //./pipe/docker_engine: The system cannot find the file specified.
```

Docker permissions were not bypassed. No Docker config, Windows service, global Git configuration or unrelated system setting was modified. Once Docker Desktop is running and accessible in the intended user context, rerun `pnpm db:up`, `pnpm db:check` and `pnpm db:status`. Then verify CI against its isolated database before treating database acceptance as satisfied. There are no business migrations to apply or roll back in this phase.

## Next phase proposal — not started

After foundation acceptance and explicit Phase 1 approval, follow plans/01_DISCOVERY.md without changing the approved architecture or visual direction:

1. Review the public sitemap and settle ID/slug rules before migrations. Recommend UUID internal IDs with readable public slugs. Record decisions explicitly rather than silently resolving Open choices.
2. Confirm the migration prerequisites in docs/05_DATA_MODEL.md: identity-provider approach and separation of publication approval from business verification. Recommend keeping actual auth, membership and private verification-evidence implementation in their later phases; this provider-neutral Phase 1 boundary needs owner approval because the data-model document currently gates real migrations on those choices.
3. Add controlled business-role, tea-type, grade and region taxonomies, plus organization, product and basic media metadata models, constraints/indexes and reviewed migrations. Recommend Assam/India-focused demo taxonomy subject to D-01 approval, with a geography-extensible schema.
4. Add an explicit local/test seed command with clearly fictional businesses/products and mixed publication states. Never import fixtures into production automatically or invent live contacts, certifications or seller claims.
5. Implement `/v1/companies`, `/v1/teas`, their detail endpoints and taxonomy reads. Apply bounded pagination, validated filters/search, approved/published-only queries and public DTOs that exclude gated destinations and private data. Resolve the organization-scoped tea-slug versus detail-route ambiguity during sitemap/contract review. Regenerate OpenAPI and TypeScript types.
6. Implement the approved home discovery surface, company directory, tea discovery, standardized company/product profiles and category/region pages. Preserve the exact brand tokens, Outfit/DM Sans, Tailwind-first styling and accessibility patterns. Add functional loading, empty, invalid-route and error states; use licensed supplied imagery or clearly identified asset placeholders.
7. Add SSR metadata and canonical routes using configured origins. Keep auth/contact resolution, dashboards, upload providers, rate/Knowledge Hub features and deployment in their later approved phases; the Phase 1 UI must not imply unavailable contact actions work.
8. Verify migrations against isolated PostgreSQL, approval/suspension filtering, pagination, search/filter combinations, safe public response shapes, API contracts and web discovery flows. Repeat keyboard/mobile checks at all six widths, lint, formatting, types, tests and builds. Report evidence and pause for approval before Phase 2.

No Phase 1 code or domain migrations have been started. Approval of this proposal is separate from approval of a local PostgreSQL port adjustment.
