# Phase 3 S2a: private profile editing

Date: 25 November 2026. Status: local slice verified.

Authorized members of a private organization draft can edit its names, city, description and capabilities through `PATCH /v1/studio/organizations/:id`. Writes recheck membership and require DRAFT or REJECTED status. A rejected draft returns to DRAFT after editing; in-review and approved records are locked. The separate noindex Studio page uses the same-origin proxy; the API remains independent for future Flutter clients.

Verification: OpenAPI and shared TypeScript contracts regenerated; 45 isolated integration tests passed across four suites; strict typecheck, lint, formatting and production builds passed; targeted Chromium and iPhone WebKit guest privacy checks passed. The integration suite covers foreign-account 404, invalid input 422, successful save and review-state 409. No database migration was needed for this slice. The existing demo data was not changed.

Remaining: an authenticated browser editor test requires a configured live provider or a dedicated safe local auth harness. Product, media and contact management, submission, human approval and owner acceptance remain. Live email/phone verification remains an external launch gate.
