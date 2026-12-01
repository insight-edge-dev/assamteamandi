# Prelaunch Safety S5 — Staging Brochure Release

The NestJS brochure release control is locally verified. Authorized staging acceptance is pending.

## Configuration and rollback

- Set `DEPLOYMENT_ENV=staging` and `STAGING_BROCHURES=enabled` in the API service environment for the approved acceptance window. The opt-in is exact and case-sensitive. Staging defaults to closed and production stays closed. Existing development and isolated test behavior is supported.
- Set the staging Cloudinary cloud name, API key and secret using a staging-scoped account. Set absolute `PRIVATE_EVIDENCE_CLAMSCAN_PATH` and `PRIVATE_EVIDENCE_CLAMAV_DATABASE_DIR` paths readable by the API service account. Use the official ClamAV engine and FreshClam updates. Brochure scanning uses the same executable, official definitions, seven-day freshness limit and ten-second scan timeout as private evidence. A non-clean verdict or scanner error stops the operation.
- To roll back, remove the opt-in and restart the API service without a rebuild. Stop or drain old enabled processes before returning traffic. Listing and direct download close as soon as the new configuration serves traffic. Reopening only exposes brochures that still pass all eligibility checks. Existing approvals, pending submissions and decision history are retained.

## Intake, review and delivery

- Intake uses the existing PDF signature, static-content and 10 MiB checks. In staging it scans the exact bytes before authenticated Cloudinary upload. The private key binds the organization, asset ID and SHA-256 of the scanned file. Earlier local files and assets without a matching staging key require a fresh staging upload.
- The existing independent media review workflow requires a current explicit AdminAccess grant, version match and published company. Preview and approval verify the tenant-scoped key, content size, MIME type and exact digest after retrieval, then rescan the bytes. Approval records the accepted scan with the existing reviewer and decision audit. Pending and rejected replacements leave the previous approved brochure live. An approved replacement or removal retires its predecessor.
- Public company discovery and the existing `GET /v1/media/:id` route require an approved public brochure and a recorded accepted publish review. A staged download rechecks storage integrity, scans the current bytes and rechecks publication and eligibility before sending them. It returns a sandboxed attachment with `Cache-Control: private, no-store`. No provider URL, signature or storage identifier is returned to the client.
- Cloudinary download authorization expires after 60 seconds and is used by the API server. Disabling release, suspending a company or withdrawing a brochure blocks new application downloads. Copies already downloaded by a user remain in their possession. Verify reverse-proxy cache behavior and anonymous Cloudinary original and derivative denial with the staging account.

## Local checks

- Ten integration tests passed across the isolated PostgreSQL Admin and company lifecycle suites. Brochure coverage included denied default, malformed and production settings, PDF validation, EICAR-containing fixture rejection, unavailable scans, missing staging intake proof, independent approval, tenant isolation, exact public bytes, provider denial, corruption, suspension, replacement, withdrawal and reopening. The suite controlled the provider and scanner responses at their boundaries.
- Eleven focused Cloudinary and scanner unit tests passed, including authenticated raw download, provider HTTP 401 and missing or invalid scanner execution. The separate offline official ClamAV 1.4.7 probe used bundled definitions and returned exit 0 for clean input, exit 1 for standalone EICAR and exit 2 for an unavailable signature database. It did not exercise a live FreshClam deployment.
- Scoped ESLint, Prettier, API typecheck, API/Admin/marketplace builds and contract generation passed. Both contract artifacts matched their previous bytes.
- No Prisma migration or project database write was needed. Local port 5433 remains current with 19 migrations, 8 demo companies and 24 demo tea products. All test writes were isolated.

## Remaining staging blockers

Staging acceptance requires authorized HTTPS ingress, a separate PostgreSQL database, staging-scoped Cloudinary access, official ClamAV with a working FreshClam updater, and separate verified synthetic supplier and reviewer accounts. Recheck anonymous provider access, scanner freshness, rollback and cache headers through the staging ingress before authorizing brochure release.

**Next task — Better Auth live delivery integration.** Integrate authorized SMTP and the purchased SMS/DLT provider, then verify real delivery and failure handling through the approved staging authentication flow.
