# Phase 1 verification

The later owner-requested UI polish and superseding screenshots are recorded in [Phase 1 visual polish](16_PHASE_1_VISUAL_POLISH.md).

**Status: Complete. Owner approval: 18 November 2026.** The project owner explicitly accepted the functional implementation, responsive layouts, visual polish and brand consistency. The original plan was approved on 17 November 2026 with amendments recorded in docs/11_DECISIONS.md. This documentation update preserves existing application functionality and database data. Phase 2 planning is authorized; implementation and migrations await separate approval.

## Milestone 1 - database foundation

Before changes, the project database contained only `_prisma_migrations`. A custom-format backup was created inside the project PostgreSQL container at `/tmp/phase1-before.dump` and copied to ignored workspace file `tmp/phase1-before.dump`. Migration was additive; no reset was performed. Tests used separate randomly named databases, removed by their harnesses.

Existing project data was preserved. No Windows permissions, Docker configuration or unrelated PostgreSQL instance was changed.

Milestone 1 passed: Prisma schema validation/client generation; additive migration `202611170001_discovery`; 6 isolated PostgreSQL constraint tests; existing 14 HTTP/environment tests; API typecheck. Migration status reports up to date. Test databases were created with random names and removed by the harness; development data was not reset. Tests verify supplier-scoped uniqueness, historical slug reservation, immutable product ownership, composite media ownership, demo verification restrictions and invalid data rejection. Prisma's query runtime requires Node's experimental VM-modules flag in Jest; the isolated integration runner supplies it. No authentication, dashboard, rates or blog models were introduced.

## Milestone 2 - public discovery API

Passed: 20 isolated database/API tests (including the 6 schema tests), existing 14 foundation tests, API typecheck and OpenAPI/TypeScript generation. DTO metadata is compiled with TypeScript for complete query documentation, while database connections are lazy so contract export does not query PostgreSQL. All public company/product/media paths enforce publication and production demo exclusion. Historical company/product aliases resolve to current supplier-scoped identities. Media DTOs omit storage keys and private evidence. The development seed explicitly created 8 fictional unverified companies, 24 demo teas and project-authored monogram artwork. Seed refuses production/non-local databases and preserves existing suppliers. No real supplier photographs or certifications are claimed.

## Milestones 3-4 - marketplace UI and public profiles

Implemented the functional home, company/tea directories, query-preserving pagination and filters, standardized company/product profiles, category/region discovery, contact-option disclosure and canonical metadata. Shared Tailwind components use the existing six brand tokens and local Outfit/DM Sans. No component library was added. Profiles deliberately do not stream a loading shell before alias resolution, preserving actual permanent redirects and missing-resource status codes. All 28 browser tests passed against production builds in Chromium and an iPhone 13 WebKit profile.

Verified journeys include company search, combined filters, clearing filters, empty results, query-preserving pagination, supplier catalog navigation, approved public monogram loading, contact disclosure, historical supplier/product redirects (HTTP 308), unknown listings (HTTP 404), invalid-filter errors and staging robots exclusion. No phone, email or WhatsApp destination links were present on tested profiles; API integration tests separately check public DTO allowlists and private media exclusion.

## Milestone 5 - final checks

| Check                                                     | Actual local result                                  |
| --------------------------------------------------------- | ---------------------------------------------------- |
| Frozen-lockfile dependency installation                   | Passed                                               |
| Lint and repository formatting                            | Passed                                               |
| Strict TypeScript, including browser test sources         | Passed                                               |
| Prisma generation, schema validation and migration status | Passed; database up to date                          |
| OpenAPI export and shared TypeScript generation           | Passed                                               |
| NestJS and Next.js production builds                      | Passed                                               |
| Unit/foundation tests                                     | 17 passed                                            |
| Isolated database/API integration tests                   | 20 passed, including 6 schema constraint tests       |
| Browser tests                                             | 28 passed: 14 Chromium and 14 iPhone-profile WebKit  |
| Responsive widths                                         | 320, 360, 375, 390, 430, 768, 1024 and 1440px passed |

The responsive matrix visits home, company directory, tea directory, company profile, product profile, category and region pages in both engines. Each check waits for the expected content heading and font readiness before measuring, rather than measuring the loading shell. All 112 page/width/engine combinations had zero document horizontal overflow. Computed heading styles use `Outfit Variable`; body styles use `DM Sans Variable`; both font faces were confirmed loaded through the browser FontFaceSet.

Chromium keyboard checks passed Tab to the visible skip link, Enter to main content, Tab into search and Shift+Tab back to a link. Focus outlines measure 3px. Windows WebKit defaults to form-field tabbing, skipping links; its native Tab-to-search, visible focus and Enter-to-submit checks passed. Full Safari link tabbing with user keyboard preferences and physical iPhone hardware remain unverified. No OS preferences were changed to alter this behavior.

The isolated browser harness uses ports 3100/4100 and a temporary database, migrates and seeds it, then cleans up its owned resources. It does not stop development servers or reset the project database. Integration tests prove that draft/rejected/suspended/future entries, unpublished parents, private media and production demo records are excluded, including alias lookup paths. Demo companies remain unverified. The seed is explicit, local-only and refuses production.

Browser artifacts are in ignored `apps/web/test-results/`; HTML results are in `apps/web/playwright-report/`. Representative screenshots copied to ignored `tmp/phase1-visuals/` include `home-1440.png`, `home-mobile.png`, `company-desktop.png`, `product-mobile.png` and `directory-mobile.png`. Representative desktop company and mobile home/product screenshots were visually inspected. Automated checks cover all widths; screenshots do not replace owner visual acceptance.

## Concrete preview and remaining limits

Run `pnpm dev` after the documented local setup, then review:

- `http://localhost:3000/`
- `http://localhost:3000/companies`
- `http://localhost:3000/teas`
- `http://localhost:3000/companies/borpathar-leaf-works`
- `http://localhost:3000/companies/borpathar-leaf-works/teas/breakfast-black-tea`
- `http://localhost:3000/categories/black`
- `http://localhost:3000/regions/assam`

No implementation blocker remains for the approved discovery scope. Owner visual acceptance was granted on 18 November 2026 as required by AGENTS.md. Real supplier photography and storage-provider selection remain future inputs: current media delivery serves only project-authored demo monograms, with an honest missing-photography state for teas. There are no real supplier or verification claims. Production excludes synthetic companies and their products/media.

Final environment recheck on 18 November: `docker compose ps` and the read-only database cleanup query could not connect because Docker's named pipe `//./pipe/dockerDesktopLinuxEngine` was absent: "The system cannot find the file specified." This does not invalidate the earlier successful migration and isolated test runs, but current PostgreSQL health and absence of leftover test databases could not be independently reconfirmed. The 2,159-byte pre-migration backup is present in `tmp/phase1-before.dump`. Start Docker Desktop before running the database-backed local preview, then run `pnpm db:up`, `pnpm db:check` and `pnpm db:status`. No Docker configuration or Windows permissions were changed.

Remote CI, physical-device Safari, a formal accessibility audit and a new performance benchmark have not been run. Local engine checks do not establish physical iPhone compatibility or production capacity. CI was updated to run the schema/API/browser checks; its remote result is not claimed here. Jest emits its experimental VM-modules warning, and the Prisma/pg runtime emits a query deprecation warning; checks pass. Existing Next/ESLint peer-version warnings remain documented rather than prompting an unrelated infrastructure upgrade.

Authentication, contact resolution, dashboards, wholesale rates, transactions and blog workflows remain unimplemented. The independent NestJS API remains the source of public discovery rules and generated contracts for Next.js and future Flutter clients. Phase 2 requires separate owner approval.

## Live marketplace visual review - 18 November 2026

The earlier Docker availability blocker is resolved. Docker Desktop and its Linux backend are running. `docker compose ps` shows the existing `postgres:17.7-alpine` project container healthy, bound to `127.0.0.1:5433`. `pnpm db:check` passed its PostgreSQL connectivity query, `pnpm db:validate` passed and `pnpm db:status` reports the one discovery migration up to date. No migration, reset or seed was needed during this review.

The existing NestJS and Next.js development servers were already running on ports 4000 and 3000 and were preserved. API requests to `/v1/health`, `/v1/companies?limit=50`, `/v1/teas?limit=50` and `/v1/taxonomy` succeeded. All 8 returned companies and all 24 returned products are synthetic demo entries. The local web server uses `API_BASE_URL=http://localhost:4000` and `DEPLOYMENT_ENV=development`.

Fresh browser verification against `http://localhost:3000` confirmed loaded API-backed content on `/`, `/companies`, `/teas`, `/companies/borpathar-leaf-works`, `/companies/borpathar-leaf-works/teas/breakfast-black-tea`, `/categories/black` and `/regions/assam`. Checks waited for the expected heading and visible demo content, rejected the unavailable state, and confirmed the directory totals of 8 companies and 24 teas. No hardcoded response replacement was introduced.

All seven pages passed another Chromium overflow sweep at 320, 360, 375, 390, 430, 768, 1024 and 1440px (56 live page/width checks). Nine fresh full-page screenshots were saved from these development servers: desktop at 1440px in Chromium and mobile at 390px in touch-enabled WebKit. Browser-computed styles confirm Outfit headings, DM Sans body text, both loaded font faces, and the exact six approved brand tokens. Screenshots show the approved Forest masthead, Paper backgrounds, restrained Sage surfaces and Honey accents, with visibly labelled fictional companies. The small floating Next.js development indicator is development tooling, not marketplace UI. Missing real product photographs remain explicitly disclosed.

Fresh screenshots and machine-readable results are in `tmp/phase1-owner-review-2026-11-18/`:

| Screenshot                     | Saved file                                                                     |
| ------------------------------ | ------------------------------------------------------------------------------ |
| Homepage desktop               | [Open](../tmp/phase1-owner-review-2026-11-18/homepage-desktop.png)             |
| Homepage mobile                | [Open](../tmp/phase1-owner-review-2026-11-18/homepage-mobile.png)              |
| Company directory desktop      | [Open](../tmp/phase1-owner-review-2026-11-18/company-directory-desktop.png)    |
| Company directory mobile       | [Open](../tmp/phase1-owner-review-2026-11-18/company-directory-mobile.png)     |
| Manufacturer profile desktop   | [Open](../tmp/phase1-owner-review-2026-11-18/manufacturer-profile-desktop.png) |
| Tea catalog mobile             | [Open](../tmp/phase1-owner-review-2026-11-18/tea-catalog-mobile.png)           |
| Individual tea product desktop | [Open](../tmp/phase1-owner-review-2026-11-18/tea-product-desktop.png)          |
| Category desktop               | [Open](../tmp/phase1-owner-review-2026-11-18/category-desktop.png)             |
| Region desktop                 | [Open](../tmp/phase1-owner-review-2026-11-18/region-desktop.png)               |

The seven requested screenshots were visually inspected against the approved guide/reference. No application code, Windows permissions, Docker settings or existing database data was changed during that live-preview check. The complete existing development environment is documented at `http://localhost:3000`. No preview blocker remained at the check. The subsequent polish was accepted by the owner on 18 November 2026; Phase 2 implementation has not started.
