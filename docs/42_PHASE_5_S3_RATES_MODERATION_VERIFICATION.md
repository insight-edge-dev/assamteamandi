# Phase 5 S3 wholesale rate moderation verification

28 November 2026. Administrator rate moderation and the owner correction workflow are implemented. Phase 5 remains open.

## Admin and Studio

- Admin **Rate Reviews** offers a paginated queue, filters by manufacturer, product and status, and shows the submitted terms beside the terms approved at submission. Reviewers can approve, request corrections or reject. The latter two decisions require a reason. History records the submission version, submitter, reviewer, decision, timestamps and reason.
- Decisions require the existing admin session and a current explicit `AdminAccess` grant. The transaction rechecks the grant and blocks a submitter or company member from deciding the rate. Version, status and base-rate checks make overlapping or stale decisions return a conflict.
- Studio shows pending, approved, changes requested, rejected, expired and archived states. Owners can see reviewer reasons, edit and resubmit changes, renew expired offers, discard private drafts and withdraw approved offers. The live offer keeps its existing terms and rate ID while a revision is pending or receives a negative decision.

## API and publication

| Endpoint                                                    | Purpose                                                  |
| ----------------------------------------------------------- | -------------------------------------------------------- |
| `GET /v1/admin/rate-reviews`                                | List and filter submissions, pending by default          |
| `GET /v1/admin/rate-reviews/:id`                            | Compare terms and read submission history                |
| `POST /v1/admin/rate-reviews/:id/decision`                  | Submit a confirmed decision for the specified version    |
| `POST /v1/studio/organizations/:id/rates/:rateId/unpublish` | Withdraw the approved offer and cancel any open revision |

The existing Studio update, submit and withdraw endpoints also manage revisions. Approval checks the inclusive India-local validity window, genuine supplier publication and linked product eligibility. It publishes the exact reviewed terms atomically. Prices retain four decimal places and MOQ retains three. A blank price remains **Request price**. Rate approval has no effect on business verification.

The existing `/rates` directory and protected enquiry use the resulting approved row. Expiry, supplier or product suspension, withdrawal and a superseded rate version block stale enquiries. An approved version stays visible during review while it remains eligible.

## Database

`202611280010_rate_moderation` adds the tenant-scoped `RateReview` table, version and open-review uniqueness, and decision-audit constraints. It adds no backfill. A pre-S3 pending submission has no review snapshot and must be withdrawn and resubmitted by its owner. The local database had zero rates.

The fresh backup restored all 41 original tables, including migration history, to an isolated database. The migration preserved all 40 pre-existing data-table fingerprints on both the rehearsal and the project database on port 5433. All 16 migrations are current. The 8 demo companies and 24 tea products remain intact. The local rates and review tables are empty.

Backup `tmp/phase5-s3-before-7a5269d72514.dump`, 145,082 bytes, SHA-256 `892bd26dda6e19fca170bc1ae4310e45884fe5fa62d73f28bc23ed8e604dcc2c`.

## Verification

- Fourteen focused PostgreSQL integration tests passed, including owner submission, independent approval, public discovery and protected contact resolution. They covered rejection, correction, version conflicts, concurrent decisions, revoked grants, expiry, suspension, demo exclusion and reviewer audit history.
- Four targeted browser checks passed across Chromium and WebKit. The Admin checks covered queue filters, pagination, exact term comparison, required reasons and reviewer history. The Studio checks covered reviewer feedback, editing and resubmission beside the currently approved terms. The browser checks used loopback API fixtures and exercised widths of 320, 360, 375, 390, 430 and 1440 pixels.
- Scoped lint and formatting, API/Admin/marketplace typechecks and builds, Prisma validation, and OpenAPI and TypeScript contract generation passed.

## Staging blockers and next task

Staging and production rate publication remain closed. Staging acceptance requires a verified synthetic manufacturer, a separate administrator with an explicit grant, a verified buyer, and working staging authentication. Exercise submission, approval, discovery and protected enquiry end to end before authorizing publication.

Next task is **Phase 5 S4 Knowledge Hub CMS**.
