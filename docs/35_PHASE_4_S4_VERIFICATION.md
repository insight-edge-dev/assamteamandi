# Phase 4 S4 verification

28 November 2026. Media moderation is locally verified. Live provider acceptance remains open.

## Implemented workflow

- The admin Media reviews page reads the PostgreSQL queue, with 20 items per page and company, media type and status filters. Reviewers can compare current and proposed files, view metadata and history, and approve, request corrections or reject. Decisions require confirmation, and corrections and rejection require a reason.
- Manufacturer Studio shows the review status and reason for company logos, covers, gallery photos, product photos and PDF brochures. Owners can upload corrections and resubmit. For approved companies, individual media can be submitted directly. Requests to remove approved media also enter the queue.
- Pending uploads are private. Approved files remain live while a replacement or removal is reviewed. A successful replacement inherits the current file's gallery position and product primary setting. An approved removal of the primary product image selects an eligible successor. Replaced and removed assets are retained privately. Company and product publication eligibility are checked separately from media approval.

## API

| Method and path                                           | Purpose                                                                |
| --------------------------------------------------------- | ---------------------------------------------------------------------- |
| `GET /v1/admin/media-reviews`                             | Paginated queue with `page`, `search`, `category` and `status` filters |
| `GET /v1/admin/media-reviews/:id`                         | Status, file comparison metadata, submission version and history       |
| `GET /v1/admin/media-reviews/:id/content/:target`         | Protected `current` or `proposed` content                              |
| `POST /v1/admin/media-reviews/:id/decision`               | Confirmed, versioned decision                                          |
| `POST /v1/studio/organizations/:id/media/:assetId/submit` | Submit an approved business's private media draft                      |
| `DELETE /v1/studio/organizations/:id/media/:assetId`      | Dismiss an editable draft or request removal of approved media         |
| `GET /v1/media/:id`                                       | Deliver eligible approved media                                        |

## Security and provider boundaries

- The admin session and live `AdminAccess` grant protect the queue and content. Decisions recheck the grant, reject conflicts of interest, and use the submitted asset version in a serializable transaction. PostgreSQL records the reviewer, action, timestamps and reason. Studio operations are membership scoped, and demo companies are excluded from moderation.
- The preview validates the scoped storage key, authenticated delivery metadata, file size, MIME signature and SHA-256. The admin server streams the result with no-store headers. Cloudinary originals and derivatives use authenticated delivery, and provider URLs and storage identifiers stay server-side.
- PDF previews and approvals require an accepted malware scan after file validation. Unsafe structures and rejected scans fail closed, as do missing scanners and failed private retrieval. PDFs are served as attachments. Local public delivery also requires a persisted accepted approval for that asset and a matching stored digest.
- Cloudinary configuration is present locally. Live authenticated retrieval and anonymous-access denial were not exercised against the account. The local malware scanner path is unset. Scan acceptance, rejection and unavailability were exercised with controlled test fixtures. Staging and production brochure intake and public delivery remain disabled.

## Verification

- Passed 43 API unit tests and 60 PostgreSQL integration tests. The media workflow covered decisions and audit records, protected previews, pending-file privacy, old-file retention, replacement and removal, product publication gates, gallery order, primary image selection, unsafe PDFs, unavailable scanning, tenant isolation and competing decisions.
- Passed four targeted Chromium and WebKit checks using isolated UI fixtures for admin filtering, comparison and correction, and Studio status, rejection reasons and resubmission.
- Passed scoped ESLint and Prettier checks, Prisma validation, OpenAPI and TypeScript contract generation, API/admin/web typechecks, and API/admin/web production builds.

## Database preservation

The additive `202611280005_media_moderation` migration adds the review table and lifecycle states and updates the open-replacement index so that closed correction requests remain in history. It backfills review rows for existing pending uploads and removal requests.

Restored the 118,137-byte backup `tmp/phase4-s4-before-19ee7d6412f4.dump` and matched all 36 pre-migration table fingerprints, including the Prisma migration history. Its SHA-256 is `8dc38c470944a48c0f50272f3cb01f8c12366f1360c3a7274c0698394b0349c7`. The restored database produced both expected review actions from legacy fixtures. The project database is current at 11 migrations on port 5433. All 35 pre-existing data-table fingerprints match, with 8 demo companies and 24 teas preserved. The project database had no eligible legacy requests to backfill.

## Next task

Run S4 staging provider acceptance with one authorized test manufacturer and reviewer. Verify Cloudinary authenticated preview, anonymous original and transformation denial, and approved image delivery. Configure and verify the real malware scanner with accepted, rejected and unavailable outcomes before enabling brochure intake and public delivery in staging.
