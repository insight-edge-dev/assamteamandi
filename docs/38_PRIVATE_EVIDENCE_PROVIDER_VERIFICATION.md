# Private evidence provider checkpoint

28 November 2026. Live Cloudinary and local scanner checks were run with synthetic inputs. Combined staging acceptance remains open.

## Cloudinary

The server loaded all three Cloudinary variables from the ignored root environment and authenticated successfully. The live probe used only fresh `provider-checkpoint-<uuid>` namespaces. The provider confirmed the expected public ID, asset ID, resource type and authenticated delivery type. A synthetic PDF and PNG both came back byte-for-byte. The separate 60-second authenticated API download also returned the original PDF.

| Probe                                                                     | Result                                                  |
| ------------------------------------------------------------------------- | ------------------------------------------------------- |
| Original and versioned original without signature                         | 401 for both fixtures                                   |
| Originals through alternate public and private delivery routes            | 404                                                     |
| Unsigned transformation                                                   | 401                                                     |
| Pre-generated image derivative, signed / unsigned / public delivery route | 200 / 401 / 404                                         |
| Cleanup                                                                   | All checkpoint uploads were removed by their exact keys |

Cloudinary's authenticated delivery protects originals and derivatives. The application uses authenticated raw storage with encryption performed before upload. It verifies the organization-bound key, ciphertext length, AES-GCM tag and file digest after retrieval. Signed download URLs stay on the API server. Existing local evidence is still read from its original storage. [Cloudinary media access documentation](https://cloudinary.com/documentation/control_access_to_media)

## Scanner and approval safeguards

- FreshClam updated the isolated Docker volume to official daily database 28194. ClamAV 1.4.7 then returned exit 0 for a clean input, exit 1 for the standard EICAR test pattern, and exit 2 when the signature database was deliberately unavailable. The tests used the API scan arguments and disposable containers with networking disabled. EICAR was passed in memory.
- ClamScan uses official signatures, a seven-day maximum database age aligned with the engine's warning threshold, bounded file size and execution time, and checks for encrypted or over-limit content. An unavailable or incomplete scan produces `PENDING`. Unsafe intake is rejected before storage. Optional Cloudinary writes require an accepted scan. Reviews re-read and rescan the exact evidence before approval. [ClamScan options](https://github.com/Cisco-Talos/clamav/blob/main/docs/man/clamscan.1.in) · [ClamAV database-age check](https://github.com/Cisco-Talos/clamav/blob/main/libclamav/cvd.c)
- The focused PostgreSQL tests exercised reviewer-only downloads, missing and unreadable evidence, pending scans, rejected uploads and verification decisions. Existing publication, revision, contact, product and media review tests in the same isolated suite passed. The evidence endpoints do not publish original files. The checkpoint required no migration or changes to project records.
- Passed 7 focused unit tests, 8 isolated PostgreSQL integration tests, scoped lint and formatting, and API and marketplace typechecks and production builds. The repeatable probes are `apps/api/scripts/verify-private-cloudinary.ts` and `apps/api/scripts/verify-private-evidence-scanner.ts`.

## Staging and next task

The Windows API environment still needs `PRIVATE_EVIDENCE_CLAMSCAN_PATH` set to an approved real executable beside refreshed definitions. The example configuration keeps local encrypted storage as the default and exposes `PRIVATE_EVIDENCE_STORAGE_PROVIDER=cloudinary` as a local opt-in. Staging and production evidence storage and evidence-backed approval remain fail-closed.

Next, make the approved scanner and regular FreshClam updates available to the staging API. Verify a staging-scoped Cloudinary configuration and encryption key, then authorize a staging-only configuration change. Run one synthetic owner submission and separate reviewer approval through the actual staging API, followed by rejected, unscanned and unavailable-file checks. Keep production gated until that test passes.
