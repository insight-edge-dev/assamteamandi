# Local Development, Deployment and Maintenance Plan

## Environments

- Local: disposable seed accounts, synthetic companies and test rates.
- Staging: production-like infrastructure with non-production data.
- Production: permission-restricted credentials and approved business data.

## Phase 0 developer experience

Codex should scaffold pnpm workspace, Next.js web, NestJS API, shared contracts/config, PostgreSQL local Docker Compose, lint/typecheck/test scripts, README update and CI.

Do not start with paid services or real production data. Use .env.example for variable names and keep local .env outside Git.

## Daily workflow

1. Read the matching plan and relevant documentation.
2. Make a narrow change with migrations/tests if required.
3. Run affected lint/typecheck/tests and at least one behavior check.
4. Update phase checklist, decisions and architectural notes if changed.
5. Commit with meaningful message; do not deploy by default.

## CI plan

- Dependency install with lockfile, formatter/linter, TypeScript checks.
- Unit tests for auth guards, role checks, quote validation, taxonomies and state transitions.
- Integration tests against isolated PostgreSQL.
- Contract tests for API consumers and at least core E2E browser flows.
- Dependency/secret scanning as available.

## Media and CMS operations

- Public media served from CDN; private evidence stored separately.
- Source attribution/license information for editorial visuals.
- Editors require approved source/reviewer before publishing technical content.
- Expired rates marked or hidden; background process or query semantics prevent stale 'current' quotes.

## Production checklist before any launch

- User-approved hosting/database/identity/media vendors and budget.
- DNS/domain ownership, approved branding, legal notices and privacy policy.
- Verified email/SMS deliverability and cost controls if SMS chosen.
- HTTPS, strict origin policies, access control, rate limiting and backup/restore testing.
- SEO sitemap, robots directives and noindex for private routes/staging.
- Error monitoring, alert routing, logs with sensitive fields redacted.
- Real-device mobile tests and accessible contact journey.
- Initial curated businesses, safe sample profiles and reviewed Knowledge Hub articles.
- Admin staffing and moderation response policy.

## Change management

No automatic public deployment or infrastructure purchase without owner approval. Record open operational decisions in docs/11_DECISIONS.md, and keep production keys out of any shared document or screenshot.
