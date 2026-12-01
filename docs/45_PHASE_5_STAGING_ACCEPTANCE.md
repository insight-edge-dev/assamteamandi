# Phase 5 Knowledge Hub staging acceptance

28 November 2026. **Verdict: blocked before live testing.** Phase 5 S1–S5 retain their local verification status. Staging and production acceptance remain pending.

## Staging prerequisites

The workspace uses development mode with loopback HTTP endpoints for the API, marketplace and Admin application and a loopback PostgreSQL connection. Docker Compose configures local PostgreSQL. The checked-in CI workflow runs verification against an isolated database. The workspace supplied no authorized staging deployment or staging-specific configuration.

| Requirement                  | Preflight result and unblock condition                                                                                                                                                                                                                                                                                                        |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| API, marketplace and Admin   | Supply the approved staging HTTPS hostnames, endpoint URLs and access path for all three applications. Confirm that they run with `DEPLOYMENT_ENV=staging`.                                                                                                                                                                                   |
| Separate staging PostgreSQL  | Identify the database attached to the staging API and confirm it is separate from local and production data, with the Phase 5 migrations applied.                                                                                                                                                                                             |
| Administrator authentication | Confirm working staging Better Auth sign-in through the existing Admin bridge. The inspected local configuration has no Admin bridge or session secrets and live delivery is disabled. The staging runtime needs its own bridge and session secrets and the SMTP and SMS delivery configuration required by the current authentication setup. |
| Editorial access             | Provide two distinct authorized staging identities with current explicit `AdminAccess` grants, one to edit and submit and one to review. Provide approved staging-only, human-reviewed content with sources.                                                                                                                                  |
| Approved media               | Identify the approved staging Cloudinary account or namespace and an eligible staging-only image with permission to use and withdraw it. Local Cloudinary variables are populated. The account, namespace and staging authorization remain unverified.                                                                                        |
| HTTPS, indexing and cache    | Confirm TLS, canonical marketplace origin, and the staging ingress and cache path. Identify the reverse proxy or CDN if one is in use so acceptance can exercise it directly.                                                                                                                                                                 |

## Results

| Check                       | Live staging result                                                                                                                                                                                                                                   |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Editorial publication       | Blocked before sign-in. Draft privacy, independent approval, directory search and filters, metadata and sitemap were untested on staging.                                                                                                             |
| Revision and archive        | Untested on staging. The sequence still needs to show that pending, corrected and rejected revisions preserve the approved body, that approval replaces it, and that archive removes the article from detail, results, related links and sitemap.     |
| Cover withdrawal            | Untested on staging. Cover delivery, withdrawal, storage identifier privacy and direct-media denial still need verification with approved staging media.                                                                                              |
| Cache, sitemap and indexing | Untested through staging ingress. Code inspection confirms fresh article reads, no-store public API and cover responses, a dynamic sitemap and staging noindex rules. Deployed headers, CDN revalidation and archive removal still need verification. |

## Verification evidence

- This checkpoint inspected configuration and the publication and cache paths. It ran no live requests or editorial transactions.
- Prior S5 local verification passed nine PostgreSQL integration tests and two Chromium and iPhone WebKit checks. These used isolated fixtures. [S5 verification report](44_PHASE_5_S5_PUBLIC_KNOWLEDGE_VERIFICATION.md)
- Prior S4 local verification passed six focused PostgreSQL integration tests and two Admin browser checks. [S4 verification report](43_PHASE_5_S4_KNOWLEDGE_CMS_VERIFICATION.md)

## Next checkpoint and Phase 6 starting task

Resume Phase 5 acceptance when the approved staging endpoints, isolated database, editor, reviewer, media and content are available. Run the full publication-to-archive workflow and record the responses through staging ingress.

After Phase 5 staging acceptance, start Phase 6 by establishing the staging launch QA baseline. Run and document the critical acceptance matrix for sign-in, protected supplier contact and moderation on real mobile devices, then record defects and release blockers in the tracker. [Phase 6 plan](../plans/06_LAUNCH.md)
