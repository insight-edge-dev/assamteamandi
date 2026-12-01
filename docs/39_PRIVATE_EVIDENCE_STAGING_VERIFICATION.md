# Private Evidence S2 staging verification

28 November 2026. The API supports opt-in staging evidence review. The checked-in configuration keeps it disabled. Live staging acceptance is pending.

## Scanner deployment readiness

Use the existing ClamScan executable on the staging API host and run the distribution-managed FreshClam service for automatic signature updates. On Debian or Ubuntu, this is the `clamav-freshclam` service. Enable it on the authorized host, verify that it is running and has successfully updated the official databases, and ensure the API service account can read the same signature directory. Keep updater write access separate from API read access. [FreshClam configuration](https://docs.clamav.net/manual/Usage/Configuration.html)

Set the following in the staging API's server-only environment after access is authorized.

| Setting                                                                | Staging value                                                                 |
| ---------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `DEPLOYMENT_ENV`                                                       | `staging`                                                                     |
| `PRIVATE_EVIDENCE_STAGING_ENABLED`                                     | `true` during authorized acceptance                                           |
| `PRIVATE_EVIDENCE_STORAGE_PROVIDER`                                    | `cloudinary`                                                                  |
| `PRIVATE_EVIDENCE_CLAMSCAN_PATH`                                       | Absolute path to the official executable, for example `/usr/bin/clamscan`     |
| `PRIVATE_EVIDENCE_CLAMAV_DATABASE_DIR`                                 | Absolute FreshClam database directory, for example `/var/lib/clamav`          |
| `PRIVATE_EVIDENCE_ENCRYPTION_KEY`                                      | A staging-only 32-byte key in canonical base64, distinct from the session key |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Server credentials for the staging Cloudinary environment                     |

Run `node --env-file=/path/to/staging.env --import tsx scripts/check-private-evidence-staging.ts` from `apps/api` with the staging API service account, using a checkout with the workspace tooling installed. The preflight runs a bounded scan with the configured signatures and authenticates with Cloudinary without uploading an asset. Readiness results are cached for 30 seconds in the API. Every document scan still enforces official signatures, a seven-day age limit, a 10 MiB input cap and a 10-second execution limit. Missing, stale or unreadable signatures and interrupted scans cannot produce an accepted result.

## Storage and authorization

Staging writes require an accepted scan and encrypt documents before upload. The existing Cloudinary adapter stores authenticated raw objects in a staging-specific namespace. The API uses a short-lived server-side download, then checks the tenant-bound key, ciphertext size, encryption tag and SHA-256. Admin evidence endpoints retain their session and current grant checks. Approval re-reads and rescans the submitted evidence. The previous checkpoint verified live anonymous original and derivative denial against its configured account. The staging account still requires verification. [Cloudinary provider checkpoint](38_PRIVATE_EVIDENCE_PROVIDER_VERIFICATION.md)

Production evidence access and approval remain closed. Existing local documents retain their original storage and encryption key. The checkpoint needs no schema change and performs no writes to the project database.

## Local verification

- FreshClam refreshed the isolated official ClamAV 1.4.7 image's database to daily version 28194. The existing scanner probe reported exit 0 for clean input, exit 1 for EICAR and exit 2 when the database was unavailable. The checkpoint volume was removed.
- The staging preflight returned a nonzero result with the opt-in disabled. Nine focused unit tests covered scanner verdict parsing, encrypted Cloudinary retrieval, tenant scope, a separate staging key and closure in production.
- Eight focused HTTP integration tests passed on a disposable PostgreSQL database. The exercised fixtures covered owner submission, authorized reviewers, evidence-backed approval, public publication and revocation behavior. They also covered denied anonymous downloads and approval failures for missing, unreadable, rejected or unscanned evidence. These local tests used isolated identities and controlled scanner outcomes.
- Scoped lint and formatting, API typecheck and API build passed.

## Acceptance blocker and next task

The workspace supplied no authorized staging API URL, staging environment file or approved staging identities. The inspected local configuration had no SMTP host, user, password or sender and no SMS provider or provider token. No real email, phone, administrator or staging publication flow was exercised.

Next, run the preflight on the authorized staging host with its dedicated Cloudinary credentials and encryption key. With working identity providers, sign in as an approved synthetic owner and a separate granted reviewer. Submit and approve the synthetic application, verify public publication and private evidence boundaries, then exercise unsafe and missing evidence, unauthorized download and applicable revocation. Keep the staging opt-in disabled outside the authorized run until those checks pass.
