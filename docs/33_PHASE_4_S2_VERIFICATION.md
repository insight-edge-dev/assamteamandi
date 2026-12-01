# Phase 4 S2 manufacturer application review

**28 November 2026 · Initial reviews implemented · Live evidence acceptance pending**

## Workflow

- The admin applications queue reads PostgreSQL, defaults to pending submissions, and supports status and company or city filters with pagination. It shows company, submission date, category, location, owner reference and evidence status. Demo companies are excluded from the genuine submission queue and are ineligible for decisions.
- Reviewer detail uses a versioned initial submission with the submitted company profile and classifications, contact-channel metadata, linked evidence metadata and submission history. The existing Better Auth admin session, bridge and explicit active grant protect the queue, detail, decisions and private downloads. A member cannot decide their own company's application.
- The decision transaction validates the version and open state, rereads the active grant, and records the reviewer, time, decision, reason and evidence IDs where applicable. Stale and concurrent decisions return a conflict. Correction and rejection require a reason. Corrections reopen the existing editable draft, and a resubmission creates a new version while retaining the earlier decision and evidence references.
- Studio shows pending review, changes requested, rejection and approval on its existing profile and evidence screens. Approval publishes the submitted company profile and classifications. Evidence stays private, contacts stay inactive, and publication leaves verification, product and media moderation states untouched.

## Admin API

All paths begin with `/v1/admin/applications`.

| Method and suffix               | Purpose                                                                       |
| ------------------------------- | ----------------------------------------------------------------------------- |
| `GET /`                         | List submitted versions, with status, search and paging.                      |
| `GET /:id`                      | Read an initial submission and its review history.                            |
| `GET /:id/evidence/:evidenceId` | Download a linked private document through the admin app after safety checks. |
| `POST /:id/decision`            | Approve publication, request corrections or reject the supplied version.      |

## Evidence and provider boundaries

- Approval requires both linked evidence kinds to have accepted scan records, successful private retrieval with authenticated encryption and SHA-256 checks, a fresh safe scan of the bytes, and explicit reviewer confirmation of those document IDs. Pending, rejected, missing, unreadable or unscannable evidence blocks approval. Protected downloads are attachments with no-store, and the API omits storage keys, checksums and contact destinations from review responses.
- The optional `PRIVATE_EVIDENCE_CLAMSCAN_PATH` configures local ClamScan using official signatures. No live scanner was configured in this run. Integration tests used controlled scan verdicts and the existing encrypted local store. Staging and production private evidence retrieval and approval require the authorized private storage and scanner integration. Existing Better Auth live delivery and admin provisioning requirements still apply. [ClamAV scanning documentation](https://docs.clamav.net/manual/Usage/Scanning.html)

## Database preservation

- Added initial-review metadata to the existing revision model. The additive migration also creates snapshots for genuine legacy in-review applications with owners, using their latest pre-submission evidence and the organization update time as the legacy submission timestamp.
- Verified the migration and a synthetic legacy submission in a restored disposable database before applying it to local PostgreSQL on port 5433. The backup `tmp/phase4-s2-before-172b42b3ae5d.dump` is 116,075 bytes with SHA-256 `b1e990766831e1cfc18f1eb1a36b2edc61a162eac4c1787d7c3c3b3d8f26e45e`. All 36 pre-migration table fingerprints matched on restore. After applying the ninth migration, all 35 existing data-table fingerprints matched on the original columns. The project database retained 8 demo companies and 24 tea products and had no legacy pending applications to backfill.

## Verification

- Passed 59 PostgreSQL integration tests. The review case covers scoped queue access, conflict of interest, demo exclusion, protected evidence, incomplete scan and reviewer gates, correction and rejection reasons, history, concurrent decisions, Studio status and publication.
- Passed four targeted browser checks across Chromium and WebKit. The browser checks used isolated UI fixtures for the admin queue and correction action and the owner's resubmission state.
- Passed scoped ESLint and Prettier checks, API/admin/web typechecks and production builds, OpenAPI and TypeScript contract generation, and Prisma migration status on port 5433.

## Next task

Configure and verify authorized private evidence storage, malware scanning and retention in staging with one real reviewer and an approved test application. Then validate secure retrieval, denial for unsafe evidence, and the full submission-to-publication flow on the combined staging stack. Approved-company revision, contact and media decisions remain separate slices.
