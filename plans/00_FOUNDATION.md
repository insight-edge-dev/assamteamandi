# Phase 00 - Repository Foundation

## Goal

Create a working developer workspace for Assam Tea Mandi with a shared API-first architecture, no product feature implementation yet.

## Scope

- Initialize Git if needed and keep this context pack intact.
- Scaffold pnpm TypeScript workspaces: apps/web, apps/api, packages/contracts, packages/config.
- Configure Next.js App Router and Tailwind CSS web shell.
- Configure NestJS modular API, health endpoint under /v1/health and OpenAPI.
- Configure PostgreSQL locally through Docker Compose, ORM/migration scaffolding after ORM choice.
- Environment validation with safe .env.example; never put real keys in Git.
- Basic lint, formatting, typecheck, test and build scripts.
- Add minimal CI for install, lint, typecheck, tests and build.
- Document actual local commands in README without overwriting business requirements.

## Before writing

Present plan and ask for the few implementation-blocking choices: ORM, auth integration approach, identity provider or safe temporary stub strategy, package manager and local database approach. Recommend practical defaults.

## Acceptance

- Fresh clone and install instructions can bring up the workspace.
- Web route renders a temporary branded shell, API health endpoint responds, OpenAPI generated.
- Local PostgreSQL starts and migration tool can connect without production secrets.
- Lint, typecheck, test and build scripts run successfully, or limitations reported with evidence.
- No checkout/payment/order models; no actual auth implementation based on unapproved provider.

## Stop condition

Show repo tree, run results and next-phase proposal; wait for owner to approve Phase 01.

## Implementation review — 17 November 2026

Owner approved the Phase 0 plan and all five defaults before implementation. Workspace, web shell, API health/OpenAPI, generated contracts, local environment validation, Compose/Prisma tooling, CI and documentation are implemented. The approved brand guide/image were read and inspected before web-shell work.

- [x] Git initialized; original product context retained.
- [x] pnpm workspace and pinned dependencies/lockfile.
- [x] Next.js/Tailwind shell with local Outfit/DM Sans and fixed brand tokens.
- [x] NestJS health endpoint, DTO validation, safe errors/logging and OpenAPI.
- [x] Prisma datasource/migration scaffolding; no business tables.
- [x] Local environment setup, shared configuration and generated contracts.
- [x] Formatting, lint, typecheck, 14 tests and production builds pass.
- [x] Desktop and all five required mobile browser widths inspected.
- [x] CI workflow and actual local commands documented.
- [x] Owner approved the Tailwind refactor; repeat loaded-font, keyboard/focus and all six responsive-width checks passed.
- [x] Owner approved project-local port 5433; PostgreSQL is healthy, SELECT 1 and Prisma validation pass, and migration status reports up to date after metadata initialization. Existing PostgreSQL on 5432 is untouched.
- [x] Foundation verification complete. Phase 1 remains unstarted and requires separate owner approval.

Evidence, repository tree, limitations and the next-phase proposal are in docs/14_PHASE_0_VERIFICATION.md. Do not start Phase 1 without approval.
