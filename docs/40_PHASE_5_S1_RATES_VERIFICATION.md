# Phase 5 S1 wholesale rates verification

28 November 2026. Manufacturer wholesale rate management is implemented in Studio. Phase 5 remains open.

## Implemented

- An eligible owner can create and edit a private rate draft, link an optional product from their own company, submit it, withdraw it to draft, or archive an editable draft. Studio displays status, terms, the validity window and last-confirmed timestamp. Blank prices display **Request price**.
- Price is fixed to INR per kilogram and uses PostgreSQL decimal precision of four fractional digits. MOQ is positive and uses three fractional digits, with kilograms or tonnes as explicit units. The API uses decimal strings for reads and writes. Grade, supplier SKU and plain-text notes are optional.
- The India calendar controls expiry. The end date is inclusive. Expired drafts stay editable, and expired submissions are ineligible for later publication. Submission records the owner's last confirmation and moves the rate into review.

## API

All endpoints require a verified account and current owner membership for the specified non-demo organization.

| Method and path                                            | Purpose                                        |
| ---------------------------------------------------------- | ---------------------------------------------- |
| `GET /v1/studio/organizations/:id/rates`                   | Read private rates, expiry and allowed actions |
| `POST /v1/studio/organizations/:id/rates`                  | Create a private draft                         |
| `PATCH /v1/studio/organizations/:id/rates/:rateId`         | Replace the editable draft's terms             |
| `POST /v1/studio/organizations/:id/rates/:rateId/submit`   | Submit an eligible draft for review            |
| `POST /v1/studio/organizations/:id/rates/:rateId/withdraw` | Return a pending submission to draft           |
| `DELETE /v1/studio/organizations/:id/rates/:rateId`        | Archive a draft                                |

The API and composite product foreign key enforce same-company associations. Submission also requires the company and any linked product to be published. No public endpoint exposes rate data, and authenticated Studio has no approval action.

## Verification and migration

- Passed six focused NestJS HTTP tests on isolated PostgreSQL. They covered create and edit, decimal accuracy, omitted and blank price, explicit zero price, invalid currency and MOQ, malformed dates, expiry, ownership, submission eligibility, withdrawal, archive and public visibility restrictions.
- Passed two targeted Studio browser checks in Chromium and iPhone WebKit through the real Next.js account proxy with an isolated upstream fixture. They exercised validation feedback, blank and decimal prices, saving, editing, submission, withdrawal and archive. Both checked 320, 360, 375, 390, 430 and 1440 pixel widths.
- Passed scoped ESLint and Prettier, API and marketplace typechecks and builds, and Prisma validation. Generated the OpenAPI and TypeScript contracts.
- The additive `202611280008_wholesale_rates` migration creates the rate table, enums, indexes and integrity constraints. It includes no backfill.

The 137,382-byte backup `tmp/phase5-s1-before-252184081505.dump` restored with all 40 original table fingerprints matching, including migration history. Its SHA-256 is `18dcfa9d80f84e06b07d55538c3230782c6127dea41804bf289deb15605915e7`. After successful rehearsal, the migration was applied only to the project database on PostgreSQL port 5433. All 14 migrations are current. All 39 pre-existing data-table fingerprints match, with 8 demo companies and 24 tea products preserved. The new rates table is empty.

## Next slice

Implement S2 public rate discovery, with current approved-rate filtering and the supplier-contact entry point scoped for a future rate reference. Keep real public publication gated until S3 supplies independent administrator moderation.
