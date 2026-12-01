# Assam Tea Mandi - Repository Instructions

This repository builds Assam Tea Mandi, a mobile-first B2B tea-industry discovery and direct-contact platform.

## Product invariants

- Guests browse approved companies, tea catalogs, educational articles and public wholesale rate listings without registration.
- Direct contact is login-gated. Quick signup requires name, email and phone; before first contact, purpose is required, while company and city are optional. Restore the exact selected company/product/channel after authentication.
- Company profiles use one standardized template. No page builder, custom HTML or theme editor.
- Businesses can manage company information, tea catalog, media, brochures, certifications and direct CTA settings. Public profiles require admin approval. Approval and business verification are separate states.
- No cart, checkout, platform orders, payments, shipping, fulfillment or platform-managed negotiation. A listed price is informational and leads to direct supplier contact only.
- Wholesale rate entries may include grade, SKU, INR/kg quote, minimum quantity, validity and updated-at date. Price is optional; expired quotes must not appear as current.
- The Knowledge Hub includes original, source-checked tea education, guides and editorial articles. Never copy the reference competitor's text or claim unsupported statistics.
- Keep personal contacts and verification documents private. Never send registered users' phone/email to manufacturers merely because a CTA was clicked. CTA analytics mean clicks, not messages or sales.
- The backend must be reusable by a future Flutter app through versioned, documented APIs.

## Engineering expectations

- Use a pnpm TypeScript monorepo: apps/web (Next.js), apps/api (NestJS), packages/contracts, packages/config. PostgreSQL is the primary database; object storage for media.
- Keep domain rules in API services, not only UI routes. Enforce authorization and tenant isolation server-side.
- Define OpenAPI contracts, DTO validation, structured errors, migrations, and automated tests. Never log credentials, OTPs, private evidence, or contact destination secrets.
- Mobile-first: validate 320, 360, 375, 390, and 430px widths plus desktop; keyboard navigation, accessible labels, loading/empty/error states, image optimization.
- Use progressive milestones, keep changes focused, run relevant lint/typecheck/tests, report what passed and what is still unverified.
- Do not invent production credentials or invoke paid cloud services, deploy publicly, add billing, or change the product boundary without approval.
- Do not silently resolve important choices listed as Open in docs/11_DECISIONS.md. Note a recommended default and ask when the choice blocks implementation.

## Context routing

- Product requirements: docs/01_PRD.md
- Roles and user flows: docs/02_ROLES_AND_FLOWS.md
- Screens and navigation: docs/03_SCREENS_AND_UX.md
- Service architecture: docs/04_ARCHITECTURE.md
- Database design: docs/05_DATA_MODEL.md
- API contracts: docs/06_API_CONTRACT.md
- Rate board and Knowledge Hub: docs/07_RATES_AND_CONTENT.md
- Security and moderation: docs/08_TRUST_AND_SAFETY.md
- Tests: docs/09_ACCEPTANCE_CRITERIA.md
- Deployment: docs/10_OPERATIONS.md
- Decisions and scope: docs/11_DECISIONS.md
- Needed assets and vendor choices: docs/12_ASSETS_AND_DEPENDENCIES.md
- Approved brand and visual requirements: docs/13_BRAND_DESIGN.md and references/Brand_Direction_Modern_Tea_Market.png
- Build order: plans/00_FOUNDATION.md through plans/06_LAUNCH.md

Read the relevant context for the task, not every file on every edit. For long cross-domain phases, work from the matching plan and keep it updated.

## Starting point

The Phase 0 workspace is being established under plans/00_FOUNDATION.md. Check plans/PHASE_TRACKER.md and the phase verification report for actual completion and unresolved checks. Do not start Phase 1 without owner approval.

## Approved visual direction

Preserve Forest #183F35, Leaf #77A17A, Paper #F6F7F0, Sage #E1EBDD, Clay #C17B48 and Honey #F0BD62. Use Outfit for headings/identity and DM Sans for body/UI. Read the brand guide and inspect the reference before visual work. Keep layouts specific to tea-industry workflows; avoid generic SaaS templates, fake claims, repetitive rounded cards and decorative motion. Owner review of a concrete preview is required before calling the visual direction approved.
