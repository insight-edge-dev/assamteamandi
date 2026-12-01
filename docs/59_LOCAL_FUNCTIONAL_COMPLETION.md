# Local functional completion

29 November 2026. The owner postponed VPS hosting, public staging, DNS changes and production deployment. This checkpoint used synthetic identities and disposable PostgreSQL on port 5433. The results below cover local application behavior.

## Journey verdicts

| Area                     | Verdict | Evidence                                                                                                                                                                                                                                                                                                                                      |
| ------------------------ | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| BUYER_JOURNEY            | PASS    | Chromium and mobile WebKit exercised the homepage, supplier and tea discovery, filters, public profiles and selected-supplier flows. API tests covered account settings, required contact purpose, protected enquiry and destination resolution, and expiry or revocation. The expired-selection sign-in regression was reproduced and fixed. |
| MANUFACTURER_JOURNEY     | PASS    | API tests exercised onboarding, owner-only drafts, company and contact revisions, product creation and review, private media, brochures, private evidence, and rate submissions. Browser fixtures exercised uploads, review feedback and resubmission.                                                                                        |
| ADMIN_JOURNEY            | PASS    | The API exercised Better Auth with explicit synthetic grants, review decisions, private evidence, CMS publication, suspension, reactivation and audited grant revocation. The Admin browser tests exercised the server bridge, dashboard, moderation and denial. Reviewer histories and the operator grant procedure provide audit evidence.  |
| PUBLICATION_AND_SECURITY | PASS    | Tests exercised approved-version publication, private evidence access, scanner denial, withdrawal and suspension, demo exclusion, verified contact and independently gated rates and brochures. Wholesale listings use direct enquiries. Knowledge archive and cover withdrawal were exercised with local fixtures.                           |
| AUTHENTICATION_LOCAL     | PASS    | NestJS used real Better Auth and disposable PostgreSQL with injected delivery. Tests covered registration, verification, account linking, isolated sessions, logout, recovery, OTP limits and replay denial. Browser checks covered email fragment handling and account/contact interactions.                                                 |

## Fixes implemented

- Sign-in used to retain the session's pending contact ID when the atomic bind updated no row. A buyer could then land on an expired selection after authenticating. The API now clears that pending ID after a failed bind. The regression covers successful sign-in after expiry, a 410 response on the expired selection, and correct continuation for an eligible selection. The browser proof and server-side contact checks remain in use.
- Studio's **Withdraw approved rate** action called the existing NestJS withdrawal endpoint, which the Next.js relay omitted from its allowlist. The relay now accepts the exact POST path with its normal origin and CSRF checks. NestJS continues to enforce verified ownership and public withdrawal rules, including cancellation of open revisions and invalidation of stale enquiries.
- The root marketplace browser runner now executes real API and fixture-owned upstream specs sequentially so both can use the local port, and retains separate reports. Updated the private-evidence fixture to answer the verification status request and select the submission notice precisely. The demo contact test now selects a demo supplier that has a tea rather than depending on the order of shared fixtures.
- Extended the Better Auth API test to verify display-name updates, required sourcing purpose with optional fields omitted, and persistence across authenticated requests.

## Test results

| Check                          | Passed                                                                                                                                                                                                                                                        |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Focused PostgreSQL integration | 89 distinct tests across 10 suites. The final run of the four affected suites passed 56 cases with a 15-second default timeout after an onboarding case hit the default five-second limit during parallel checks. Six other suites passed in the initial run. |
| Offline safety                 | 22 tests across authentication security, delivery, evidence scanning and public policy.                                                                                                                                                                       |
| Targeted browsers              | 36 marketplace and 14 Admin cases across Chromium and iPhone-profile WebKit. The final withdrawal regression was checked in both browsers.                                                                                                                    |
| Static and build checks        | Scoped ESLint and Prettier, strict TypeScript for API, marketplace and Admin, and production-mode builds of all three workspaces.                                                                                                                             |

## Verification boundaries

- Browser discovery and the same-origin relay exercised the isolated API. Account, Studio and Admin browser tests used synthetic fixtures where required. Better Auth, grant checks, moderation and publication rules also ran through the actual NestJS application and PostgreSQL in the API suites. Cloudinary, malware scanning, email and SMS used test doubles where the flows required them.
- PostgreSQL on port 5433 retained 8 demo companies, 24 demo teas and 19 applied migrations in the project database. Tests created and removed disposable databases. The schema required no changes. A read-only project query confirmed the counts. All four consumed diagnostic reservation files retained their original timestamps and zero-byte lengths.

## Remaining local work

The targeted journeys exposed no further reproducible P0/P1 workflow defect after the fixes above. Admin review history and the audited operator command are available. The consolidated Audit Logs, Users and Settings navigation entries are deferred. Browser coverage still composes real API checks and separate fixtures for most authenticated interactions.

**Next local implementation task.** Add one cross-application browser journey against real NestJS, Better Auth and disposable PostgreSQL using injected email/SMS and private-storage/scanner fixtures. Start with buyer registration and contact, an owner submitting an application, and a separately granted administrator approving it. Assert that approval changes public visibility and that the unverified and revoked actors remain denied. Keep the test provider hooks confined to the disposable runner.

## External deployment blockers

- Resend diagnostic transport and inbox delivery were confirmed previously. Better Auth verification and recovery through the real provider still need an authorized acceptance window.
- JSK diagnostic Test #2 previously reached the handset. The gateway acceptance/rejection contract and the approved account-specific DLT mapping still need provider evidence. Live SMS registration stays disabled pending evidence and end-to-end acceptance.
- Staging requires an authorized host, HTTPS origins, an isolated database, approved storage and scanner operation, and separate authorized test identities. Trusted ingress, private evidence, rates, brochures and editorial lifecycle still require live acceptance. Marketplace provider cutover and Supabase retirement remain conditional on the complete acceptance workflow.
