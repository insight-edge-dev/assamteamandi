# Phase 4 S5 verification

28 November 2026. Tea product listing moderation is locally verified. Phase 4 remains open.

## Product workflow

- Studio members can create private drafts, revise approved listings, submit corrections and request that approved listings be archived. The catalog displays submission state and reviewer reasons. A never-published draft can still be archived by Studio directly.
- The administrator queue lists 20 records per page and filters by company, title and review status. Details compare listing title, description, tea type, grade, origin, processing method and specifications. Attached media shows its asset state and latest media decision. Review history records each submitted version, reviewer, timestamp, outcome and reason.
- Studio can edit the existing public specification fields: Format, Packaging, Availability, Leaf style and Storage. The admin comparison shows the stored specifications.

## API

| Method and path                                                | Purpose                                                                      |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `GET /v1/studio/organizations/:id/products`                    | Read the private catalog, draft revisions and current review status          |
| `POST /v1/studio/organizations/:id/products`                   | Create a private draft                                                       |
| `PATCH /v1/studio/organizations/:id/products/:productId`       | Edit a private draft or save a private revision                              |
| `POST /v1/studio/organizations/:id/products/:productId/submit` | Submit a draft or revision for review                                        |
| `DELETE /v1/studio/organizations/:id/products/:productId`      | Archive an unpublished draft or submit an approved listing's archive request |
| `GET /v1/admin/product-reviews`                                | Review queue with `page`, `company`, `product` and `status` filters          |
| `GET /v1/admin/product-reviews/:id`                            | Compare submitted snapshots, media status and review history                 |
| `POST /v1/admin/product-reviews/:id/decision`                  | Record a confirmed decision against the submitted version                    |

## Publication and authorization

- A genuine, currently published company is required to submit and approve listings. Studio enforces verified membership and tenant scope. The administrator session and current explicit database grant are checked, and reviewers cannot act on their own company's requests. Corrections and rejection require a reason.
- New listings remain private until approval. Pending revisions and archive requests preserve the live record. The approval transaction checks the version, baseline product state and active taxonomy before publishing the submitted snapshot. One open request per product and serializable decisions prevent duplicate or stale approvals.
- Each review retains its snapshots and decision. Approval preserves the existing product ID and slug. An approved archive removes the listing and its product media from public discovery while retaining their records. Media still requires its own approval, and contact resolution still applies its existing gates. Product approval grants no business verification badge.

## Verification

- Passed 62 PostgreSQL integration tests using a disposable database. The product case exercised the real Studio cookie and CSRF flow, queue authorization, grant revocation, company eligibility, cross-company denial, initial publication, correction, rejection, concurrent decisions, media sequencing, archive and audit history.
- Passed 43 API unit tests, Prisma schema validation, and OpenAPI and TypeScript contract generation.
- Passed four focused Chromium and WebKit checks with isolated browser fixtures. Admin coverage included filters, pagination links, listing comparison, media status and corrections. Studio coverage included editing specifications, resubmission and live listing status. Both screens were checked at 320, 360, 375, 390, 430 and 1440 pixels.
- Passed scoped ESLint and Prettier, typechecks and production builds for the API, admin and marketplace.

## Database preservation

Migration `202611280006_product_moderation` adds a review table, action enum, indexes and constraints. It introduces no backfill and existing products keep their current publication state.

The 122,141-byte backup `tmp/phase4-s5-before-29a2dbe62a77.dump` restored with all 37 table fingerprints matching, including migration history. SHA-256 is `416e7afe1029dab98698ae571b2e85dfdc8516593fd88b781b07d2bbdd31c398`. After rehearsal in the restored database, the migration was applied on local PostgreSQL port 5433. Prisma reports all 12 migrations current. All 36 existing data-table fingerprints matched after migration, including the 8 demo companies and 24 tea products.

## Remaining limits and next task

Run a staging acceptance scenario with an approved test supplier and a separate administrator. Submit a listing and photo, publish the listing, approve the photo separately, then review a revision and an archive request against the public listing. Live Cloudinary delivery and production brochure-scanner acceptance remain part of the S4 provider checkpoint.
