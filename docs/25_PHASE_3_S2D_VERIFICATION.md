# Phase 3 S2d: business and tea specializations

Date: 25 November 2026. Status: local slice verified.

The Studio now has a private classification editor for business roles, tea types and processing methods. It uses the existing organization join tables, so the local schema and existing records require no migration. The NestJS `GET` and `PUT /v1/studio/organizations/:id/classifications` routes check membership, validate that every selected taxonomy term is active, and replace all three association sets in one transaction. Only DRAFT or REJECTED companies may change these selections. The noindex Next.js page uses public taxonomy for labels and the same-origin proxy for private reads and writes. The API remains usable independently by a future Flutter client.

OpenAPI and shared TypeScript contracts regenerated. Strict typecheck, lint, formatting, 40 unit tests, 45 isolated integration tests and production build passed. The integration suite covers inactive or unknown taxonomy rejection, private reads, authorized replacement and cross-tenant denial. A focused 18-test Chromium/iPhone WebKit run passed with the newest page at 320, 360, 375, 390, 430, 768, 1024 and 1440px, no horizontal overflow, and Outfit/DM Sans computed fonts. Earlier Studio slices and the marketplace passed a separate full 70-test browser regression run.

These fields remain private until a future submission and human publication approval. The owner resolved evidence and live-edit review policy on 26 November 2026; product/media quotas remain open in docs/11_DECISIONS.md.
