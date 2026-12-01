# Phase 5 S2 wholesale rate discovery verification

28 November 2026. The public rate directory and protected supplier enquiry are implemented. Phase 5 remains open.

## Discovery

- Marketplace routes `/rates` and `/rates/[id]` show supplier-declared rates, supplier and product details, region and origin, MOQ, validity, confirmation date and protected contact options.
- `GET /v1/rates` lists eligible rates with pagination. It searches supplier, product, tea type, grade and SKU. Filters cover type, grade, supplier region, product origin, supplier and price availability. Sorting supports last confirmation, expiry or exact price, with rate ID as the final tie-breaker. Request-price entries sort after priced entries in price order.
- `GET /v1/rates/:id` uses the same visibility policy and returns 404 for private or unavailable IDs. Responses use the existing INR/kg and MOQ decimal strings. The directory displays **Request price** for null prices.
- The eligibility policy requires an approved rate, current India-local dates, a published non-demo company and a published product when linked. The start and end dates are inclusive. Directory and detail responses are uncached.

## Protected enquiries

The existing browser and mobile contact-intent endpoints accept an optional rate reference. The API derives its linked product, checks the supplier and channel, and stores the rate ID and its version timestamp. Existing authentication restores the browser's selection after sign-in. Contact resolution retains account verification and professional-purpose gates. It checks the exact rate version and current eligibility again before returning the approved contact destination. Ordinary company and product intents continue to use the same endpoints.

## Data and release boundary

Migration `202611280009_rate_contact_intent` adds two nullable columns, an organization-scoped reference and a version consistency constraint. The fresh backup restored all 41 tables, including migration history, to an isolated database. Rehearsal and application on local PostgreSQL port 5433 both preserved all 40 existing data-table fingerprints, comparing the original columns of `ContactIntent`. The project database reports 15 current migrations, 8 demo companies, 24 tea products, zero contact intents and zero rates. The backup is `tmp/phase5-s2-before-b7a577976b94.dump` (143,863 bytes, SHA-256 `acdad54a92224d56b9cd1d4b557ac3103108b2cd2ebb2bd1bf8681a6306c0d44`).

Rate reads and rate-backed enquiry are disabled in staging and production pending S3. Approved examples exist only in isolated test fixtures.

## Tests passed

- Nine focused PostgreSQL integration tests covered publication eligibility, decimal precision, the India-midnight expiry boundary, directory queries, exact contact continuation and access checks. Rate version changes, expiry and withdrawal blocked resolution.
- Two targeted browser checks passed in Chromium and WebKit with synthetic API fixtures. They covered the directory, request-price display, filters, pagination and enquiry continuation after sign-in. Responsive checks covered 320, 360, 375, 390, 430 and 1440px.
- Scoped lint and formatting, API and web typechecks, OpenAPI and TypeScript contract generation, Prisma validation, and API and web builds passed.

## Next slice

Implement Phase 5 S3 independent administrator rate moderation and its audit history. Validate review-to-publication end to end before enabling staging or production discovery.
