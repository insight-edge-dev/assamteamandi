# Phase 01 - Public Marketplace and Discovery

## Goal

Implement fast public exploration of approved companies, tea catalogs, categories, regions and profiles.

## Scope

- Define initial controlled taxonomy for company types, tea types, grades and Indian regions with editable admin-compatible model.
- Implement organizations, products and basic media models/migrations.
- Public read APIs for approved companies and products with pagination, validated search/filter inputs.
- Home page, directory, product discovery, company profile, tea product details, category/region routes.
- SEO metadata and canonical slugs, mobile-first responsive navigation, loading/empty/error states.
- Safe synthetic seed data; clearly mark sample companies as demo if displayed.

## Acceptance

- Guests browse approved entries without login; rejected/draft entries absent.
- Search filters by name, role, location, specialization, verification status; products by type/grade/origin.
- Company profile shows standardized identity/about/catalog/media sections and contact CTA options without leaking gated destinations.
- Tests demonstrate pagination, filters, approval-state enforcement and mobile layout at key widths.
- No e-commerce UI or fake reviews/ratings.

## Dependencies

Phase 00. Account and real company onboarding come later; use fixture data now.

## Approved implementation milestones - 17 November 2026

- [x] 1. Schema, additive migrations, slug history, Prisma integration and database constraint tests. Preserve existing PostgreSQL data.
- [x] 2. Public company/product/taxonomy API, publication/demo safeguards, filtering, integration tests and generated contracts.
- [x] 3. Shared Tailwind components, navigation, functional homepage/directories and URL-driven filters.
- [x] 4. Supplier-scoped company/product profiles, categories/regions, media, contact disclosure and metadata.
- [x] 5. Automated frontend journeys, eight viewport widths, keyboard/font/accessibility checks, final builds and verification report.

Owner approved the plan with supplier-scoped product URLs and redirects, visible development demo labels, production demo exclusion, noindex development/staging, UUIDs, Assam/India-first extensible taxonomy and a discovery-only migration boundary. Do not implement Phase 2 features.

Implementation and local verification are complete; owner review of the concrete visual preview remains pending. See docs/15_PHASE_1_VERIFICATION.md for results and limits.
