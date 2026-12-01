# Phase 4 S3 approved-company and contact review

**28 November 2026 · Local review workflow · Live acceptance pending**

## Implemented workflow

- Admin has separate pending profile revision and contact proposal queues. Profile detail compares the submitted snapshot with the live company fields and classifications and shows prior submissions. Contact detail shows masked hints and the server's same-or-different comparison. The original and proposed destinations remain server-side.
- A current explicit admin grant, decision confirmation and submitted version are required. Company members cannot review changes for their own company. Transactions preserve the old public values until approval and reject stale or concurrent decisions. Reviewer, timestamp, reason and reviewed evidence references are retained where applicable.
- Profile approval promotes the submitted fields and classifications without changing verification, contact, product or media states. Contact approval validates the destination and company eligibility, re-encrypts only the approved replacement into its live channel and invalidates previously issued contact intents for the changed destination. Rejection and correction leave the active destination intact.
- Studio shows pending, correction, rejection and approval states. Owners save corrections into a new candidate before submitting again. Submitted decisions and reasons remain in the reviewer history.

## Admin API

All paths start at `/v1/admin/changes`.

| Method and suffix                         | Purpose                                                                     |
| ----------------------------------------- | --------------------------------------------------------------------------- |
| `GET /:kind`                              | Page through pending `revisions` or `contacts`.                             |
| `GET /:kind/:id`                          | Compare values and read submission and decision history.                    |
| `GET /revisions/:id/evidence/:evidenceId` | Download linked evidence through the authorized, no-store attachment route. |
| `POST /:kind/:id/decision`                | Apply a confirmed versioned approval, correction request or rejection.      |

## Security and provider boundaries

- Revision approval requires the exact two submitted, reviewer-confirmed evidence documents and fresh safe retrieval and scanning. Contact approval rechecks the accepted evidence from the latest reviewed approved profile, destination safety and the active owner's authority. Missing evidence, scanner or private storage blocks approval.
- The browser receives masked phone and WhatsApp endings or a generic email or HTTPS website hint. Website validation applies the existing URL policy without connecting to the destination. Local approval exercised the encrypted evidence store with controlled scan verdicts. Live private evidence storage, malware scanning and retention still require staging acceptance. Existing Better Auth, SMTP/SMS and Cloudinary acceptance requirements remain open.

## Verification

- Passed 43 API unit tests and 59 PostgreSQL integration tests. The extended review case covered authorized approval, refusal without an admin session, correction history, contact rejection, existing public value retention, evidence gating, stale and concurrent decisions, reviewer records, manufacturer status and protected resolution with a fresh intent after replacement.
- Passed four targeted Chromium and WebKit checks using isolated UI fixtures for the admin comparison and decision screens and the Studio contact status. Scoped ESLint, Prettier, API/admin/web typechecks and production builds, and OpenAPI and TypeScript contract generation passed.

## Database preservation

- The additive migration `202611280004_contact_proposal_reviewer` adds a nullable reviewer reference to existing contact proposals. The reviewed schema was applied in isolation before the project database on port 5433. Port 5432 was untouched.
- Restored the 117,435-byte backup `tmp/phase4-s3-before-aba800ed05e3.dump` and matched all 36 pre-migration table fingerprints. Its SHA-256 is `64ef06f6b99e69bbb3f05ecf718744a4858aa81c86c92b8b1347a0e32180b878`. After the tenth migration, all 35 existing data tables matched on original columns. Eight demo companies and 24 tea products remain.

## Next feature

Implement a separate approved-company media moderation slice. Before live acceptance of profile or contact approval, verify private evidence retrieval, scanning and an authorized reviewer end to end in staging.
