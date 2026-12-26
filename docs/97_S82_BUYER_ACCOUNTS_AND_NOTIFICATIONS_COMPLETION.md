# 97. S82: Buyer accounts, account security and notifications (completion)

Date: 26 December 2026. Branch `s82/buyer-accounts-notifications`. Local commits only: nothing was pushed or deployed, DNS and the S79 presentation are untouched, and no live email or SMS was sent.

## 1. Summary

S82 is complete locally. This phase added:

- secure sign-in email change
- a minimal Admin review of account deletion requests, with no power to erase
- an account-security review, with one new defect found and fixed
- notification verification and groundwork for S83 decision emails
- the mobile overflow fix
- dependency advisory patches within their majors
- 25 real-browser account journeys on desktop Chromium and mobile WebKit

The S82 features built before the recovery audit are preserved and still pass their tests, as are the S81 fixes.

Not in S82, by the owner's roadmap (section 12): Studio team invitations and analytics (S83), Admin Users, Audit Logs and Settings (S84), and final deletion processing, which waits for the retention decisions R-1 to R-6.

## 2. Commits

| Commit      | What                                                                        |
| ----------- | --------------------------------------------------------------------------- |
| `9809e7c`   | Starting point (S82 partial: phone change form carry-over, test baseline)   |
| `eebad10`   | Recovery commit: development environment restored, `docs/96`                |
| `7470acc`   | Mobile overflow fix (docs/96 F-01) with regression test                     |
| `8de8d81`   | cross-spawn, mysql2 and terser advisories patched within their majors       |
| `3744830`   | Secure sign-in email change                                                 |
| `808d736`   | Minimal Admin review of account deletion requests                           |
| `512e008`   | Admin sessions end on password change; notification verification            |
| This commit | Acceptance journeys, Admin history dates, documentation, tracker, decisions |

## 3. Features

### 3.1 Preserved (built before the audit, re-verified)

- Account overview, profile name and professional profile.
- Password change. It re-confirms the current password, locks the credential row, and can sign out other sessions.
- Phone change: the old number stays until the new one's code is confirmed.
- Session list and revocation.
- Saved suppliers and teas, and contact activity.
- In-app notifications and preferences.
- Deletion requests.
- Manufacturer contact-channel switch off and on.
- S81 fixes A, B and D, and C in part.

### 3.2 Secure email-address change (new)

Better Auth's built-in `changeEmail` updates only `SelfHostedUser.email`. `MarketplaceAuth.principal()` refuses any account whose `AppUser.emailNormalized` disagrees with it, so the built-in change would lock the account. S82 uses its own transactional flow instead:

- **Request** (`POST /v1/me/security/email/request`):
  - signed in, password re-confirmed through the shared sign-in attempt budget, address validated and lowercased
  - at most 5 a day; route throttle 5 a minute
  - stores the SHA-256 of a 32-byte random token, a 30-minute expiry and the requesting session
  - a new request supersedes the pending one, and a partial unique index allows one pending request per account
  - the current address stays in use
  - notices go to the old address when the change is requested and when it completes
- **Anti-enumeration.** An address that already has an account gets the same response and an unconfirmable request, and no link is sent to it.
- **Confirm** (`POST /v1/auth/email-change/confirm-link`):
  - public but CSRF-checked; the token comes from the URL fragment and is posted only when Confirm is pressed
  - one transaction under the identity advisory lock shared with email confirmation and password reset, with row locks on the request, `AppUser` and `SelfHostedUser`
  - uniqueness is re-checked, and a unique-violation race leaves exactly one winner
  - both identity records move together; reset links sent to the old inbox are deleted
  - every other session ends, Admin sessions included; the requesting session stays
  - writes the security event and the in-app notice; the link is single-use
- **Cancellation.** A pending change is cancelled by a password change, a password reset (including recovery), a deletion request, or the owner (`POST /v1/me/security/email/cancel`).
- **Preserved by design.** The account id, ownership, admin grants, saved items and contact history are keyed by `AppUser.id`. Integration tests prove each is unchanged.
- **Web.** Security page card with pending state and cancel; `/account/change-email` confirmation page. Profile copy now points to Security.
- **Offline only.** The demo, acceptance and test harnesses capture change-email links and notices; nothing is sent live.

### 3.3 Minimal Admin deletion review (new)

- **API.** `GET /v1/admin/account-deletions` (open, rejected, cancelled), `GET …/:id` (impact inventory, blockers, allowed decisions, history), `POST …/:id/assign`, and `POST …/:id/decision` (approve, reject or cancel).
- **Statuses.** Deletion requested → Under review → Approved pending processing, Rejected, or Cancelled. Completed exists but nothing sets it. `processingAvailable` is always false until the retention policy is approved, so no response or screen can claim data was deleted.
- **Rules.**
  - every action needs a live grant, the current version, assignment to the acting reviewer, a reason and confirmation; nobody can review their own request
  - approval re-checks business memberships and admin access under lock, so no organization is orphaned and no audit actor is lost
  - approval keeps the account closed; rejection or cancellation reopens it
  - the account holder gets a fixed email notice and an in-app notice; the internal reason stays with Admin
  - history is append-only (`AccountDeletionReviewEvent`, foreign keys Restrict)
  - a request after rejection or cancellation reopens the same record, with its history kept
- **Impact inventory.** Each line is marked blocks, retain (business and audit records) or erase-later (personal data for final processing).
- **Admin UI.** "Account deletions" in Review queues: queue tabs, detail page, start or take over review, and decision forms. Admin Users, Audit Logs and Settings stay "Later" (S84).

### 3.4 Notifications (verified; S83 groundwork)

Verified by tests:

- recipient isolation
- unread counts
- read and read-all, also racing
- paging (20 per page, newest first, no overlap)
- dedupe per recipient, also under racing writes
- no notice after a rolled-back change
- internal links only
- bounded plain text
- optional categories off by default and security notices always on
- owner-only fan-out (suspended owners and buyers get nothing)

Each template now carries an email policy:

- `security-notice` (sent now, fixed text)
- `studio-decision` (the six business decision types; email wired in S83, live from S86)
- `in-app-only`

There is no promotional email infrastructure.

## 4. Account-security review

| Area                                                       | Result                                                                                                                                                                                                                                                                                                                                                                                              |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Registration pre-hijack / password activation (S81 A)      | Fixed in S82 before the audit; covered by integration and acceptance tests. New residual: an unverified registration squatting an address blocks an email change to that address. That is a denial of service, not a takeover; see section 11.                                                                                                                                                      |
| Recovery timing (S81 B)                                    | Fixed (detached email action); timing test passes.                                                                                                                                                                                                                                                                                                                                                  |
| SMTP readiness (S81 C)                                     | Partly fixed: `/v1/health/ready` reports coarse email readiness and startup does not fail on an SMTP outage. Kept as designed, so a mail outage does not crash-loop the API; live SMTP is verified in S86.                                                                                                                                                                                          |
| Concurrent contact selections (S81 D)                      | Fixed; tests pass.                                                                                                                                                                                                                                                                                                                                                                                  |
| Stale links                                                | UI ignores outcomes for superseded links; email-change links are single-use, expire and are superseded.                                                                                                                                                                                                                                                                                             |
| **Password change left Admin sessions alive (new, fixed)** | Reproduced by `account-security-review.integration-spec.ts`: the Admin session still answered 200 after the password change. `revokeOthers` skipped admin sessions even with "sign out every other browser and app" ticked. Admin sessions now always end on a password change; buyer sessions follow the choice. Log: `tmp/s82/security-review-before.log` (failing), `security-review-after.log`. |
| Phone-change races                                         | No defect. Verification locks the user and the destination quota row, consumes the code in the same transaction and re-checks uniqueness. Regression tests: two accounts racing for one number (one wins) and a concurrently replayed code (one success).                                                                                                                                           |
| Session revocation                                         | Scoped to the owner; other accounts' ids answer as missing. Password reset, email change and deletion end every session.                                                                                                                                                                                                                                                                            |
| Deletion authorization                                     | Buyer: password plus typed confirmation, blocked for owners and admins. Admin: live grant, assignment and version, and no self-review. Tested in API and browser.                                                                                                                                                                                                                                   |
| Carried to later phases                                    | Scanner readiness cache keyed on config (`private-evidence.store.ts`), empty PNG IDAT acceptance (`image-metadata.ts`), evidence download log lacking `evidence_id`, progressive JPEG test, and legacy linker HTTPS → S86/S87. Admin grant re-provision race → S84. Rate limiting is per instance (in-memory throttler) → S86 shared store.                                                         |

## 5. Mobile overflow fix (docs/96 F-01)

Signed-in account pages scrolled sideways on phones. The regression test (`apps/web/test/account-s82-layout.spec.ts`: 9 pages × 320/360/390/430/768/1440, long name, email and titles) failed 10 of 12 runs before the fix. Three causes, one at a time:

- the visually hidden unread label escaping the nav strip (fixed by making the strip `position: relative`)
- the nav grid item's automatic min-width (`min-width: 0`)
- long email text in cards (`overflow-wrap: anywhere`)

There is no global `overflow-x: hidden`. Screenshots: before `tmp/s82/screenshots/before/`, after `tmp/s82/screenshots/after/`.

## 6. Database

One additive migration, `202612260001_s82_email_change_deletion_review`:

- three enum additions per type
- `EmailChangeRequest` with a partial unique index on pending requests
- `AccountDeletionRequest.assignedAdminId` and `updatedAt`
- `AccountDeletionReviewEvent`
- a backfill of one REQUESTED history row per existing request

Nothing is dropped. Prisma's generated drops of the three unmodelled trigram indexes were removed by hand.

Procedure, run for the development database `assam_tea_mandi` and the demo database `assam_tea_mandi_s61b_27f126531e0e93ba`:

1. Recorded the counts.
2. Took timestamped `pg_dump` backups (`tmp/s82/db/*-20261226T144424.dump`).
3. Restored each into an isolated database; counts were identical.
4. Rehearsed the migration on the restored copies; only the migration count changed (23 → 24).
5. Applied the migration to both databases; counts, the identity fingerprint and taxonomy (Grade 4, Region 8) are unchanged.
6. Verified a fresh initialization (24/24 migrations) and that the schema diff shows only the pre-existing trigram drift.

The scratch and rehearsal databases are dropped. Port 5432 was never touched, and nothing was reset or regenerated.

## 7. Dependency audit

| Advisory                                                                               | Package     | Installed → fixed                  | Path                                                 | Reachability                                                                                   | Action                                                   |
| -------------------------------------------------------------------------------------- | ----------- | ---------------------------------- | ---------------------------------------------------- | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| GHSA-ghv9-86vm-4v8m (critical), GHSA-m6qr-m48x-3xhh (high), GHSA-w3gc-668g-rf8f (high) | cross-spawn | 7.0.6 → 7.1.2                      | ESLint; execa → @prisma/dev → prisma CLI; jest; glob | Dev/CI and the Prisma CLI; no runtime import (the API spawns ClamAV with `node:child_process`) | Override `>=7.0.0 <7.1.1` → 7.1.2                        |
| GHSA-f763-mv98-7rv9 (high)                                                             | mysql2      | 3.24.4 → 3.25.0                    | better-auth and prisma peers                         | Never used: the project is PostgreSQL only                                                     | Override `<3.24.7` → 3.25.0 (3.24.7 was never published) |
| GHSA-6jpm-p5cq-9q44 (moderate)                                                         | terser      | 5.51.2 → 5.51.3                    | Nest CLI webpack                                     | Build only                                                                                     | Override → 5.51.3                                        |
| GHSA-g3hv-75wg-m249, GHSA-c859-jr93-m5j4 (moderate)                                    | minimatch   | 9.0.9, 10.2.6 → ≥11.0.1 / ≥11.0.8  | eslint-config-next, jest                             | Dev only                                                                                       | Left: needs major upgrades                               |
| GHSA-3g3m-2fjr-6pw4, GHSA-qxr8-q827-836c (moderate)                                    | glob        | 10.5.0, 13.0.6 → ≥13.0.7 / ≥14.0.6 | @nestjs/cli, jest                                    | Dev only                                                                                       | Left: needs major upgrades                               |

The overrides were tested in an isolated worktree first: audit 0 high or critical, generate, validate, lint, typecheck, build, unit and integration all passed. The latest Prisma 7.x is 7.10.1, which is installed. Prisma 8 is a major upgrade and was not attempted; it needs owner approval. `pnpm audit` now reports 4 moderate, all dev-only.

## 8. Real-browser acceptance (25 journeys)

These run on the real stack: Next.js production builds, the NestJS API, a disposable PostgreSQL database, Better Auth, and offline email and SMS capture. There are no mocks. They run on desktop Chromium and iPhone 13 WebKit (`apps/web/acceptance/journey.spec.ts`, last test).

1. Register and verify email and phone.
2. Sign in.
3. Update the profile.
4. Change the password.
5. The old password fails.
6. Request a phone change.
7. The old phone stays active.
8. Complete the phone change.
9. Change the email: confirmed in another browser, the old address notified, replay refused.
10. Save a supplier.
11. Save a tea.
12. Saved items persist.
13. Remove saved items.
14. Contact a supplier.
15. Contact activity reflects it, without the destination.
16. Notifications are received.
17. Mark read and mark all read.
18. Preferences save and persist.
19. Revoke another session.
20. The revoked session loses access.
21. The manufacturer switches the channel off.
22. Buyers can't use it, in the UI or the API; it's switched back on afterwards.
23. Deletion request, with sign-out.
24. An authorized administrator reviews and rejects with a reason; the account reopens and nothing is erased.
25. Non-admins can't reach the review (redirect, failed Admin sign-in, relay 404).

Cross-account isolation is also checked: the owner's account can't list or mark the buyer's notice. Step 6 first meets the real 60-second SMS cooldown left by registration and checks the buyer is told to wait.

## 9. Test results

Final run, 26 December 2026, one suite at a time on this workstation (Node 24.11.0, PostgreSQL 17 on port 5433). Logs are in `tmp/s82/final-*.log`; failing runs are kept beside them.

| Check                                                 | Result                                                                                                                                                                   | Log                                                                                         |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| `pnpm format:check`                                   | Pass (first run failed on the doc 94 addendum's table alignment; fixed)                                                                                                  | `final-format-check.log`, `final-format-check-1-failed.log`                                 |
| `pnpm lint`                                           | Pass, 0 warnings                                                                                                                                                         | `final-lint.log`                                                                            |
| `pnpm contracts:check`                                | Pass, no drift                                                                                                                                                           | `final-contracts-check.log`                                                                 |
| `pnpm typecheck`                                      | Pass                                                                                                                                                                     | `final-typecheck.log`                                                                       |
| `pnpm db:validate`                                    | Pass                                                                                                                                                                     | `final-db-validate.log`                                                                     |
| Fresh migrations (disposable database, then dropped)  | 24/24 applied; `migrate status` up to date                                                                                                                               | `final-fresh-migrations.log`                                                                |
| `pnpm test:unit`                                      | 143/143 (14 suites)                                                                                                                                                      | `final-unit.log`                                                                            |
| `pnpm test:integration`                               | 157/157 (19 suites)                                                                                                                                                      | `final-integration.log`                                                                     |
| `pnpm build`                                          | Pass (API, web, Admin, contracts)                                                                                                                                        | `final-build.log`                                                                           |
| `pnpm --filter @assam/api test:web`                   | 148/148, then 17 passed and 3 skipped (the S81 skips)                                                                                                                    | `final-web.log`                                                                             |
| Admin Playwright                                      | 26 passed, 2 skipped                                                                                                                                                     | `final-admin.log`                                                                           |
| Acceptance (S81 journeys and the S82 account journey) | 8/8 on the last complete run: 4/4 desktop Chromium, 4/4 iPhone 13 WebKit. After the Admin date fix, the rerun passed 4/4 on Chromium; the owner stopped it before WebKit | `final-acceptance-4-passed-before-admin-date-fix.log`, `final-acceptance-5-interrupted.log` |

The acceptance suite needed four corrections to the new S82 test before it passed. None was a product defect, and every failing log is kept:

1. `acceptance-1-failed.log`: the phone change hit the real 60-second SMS cooldown left by registration. The test now checks that the buyer sees "Wait before requesting another phone code.", ages the quota in the disposable database and retries.
2. `final-acceptance-1-failed.log`: the S81 gate 3 test ends by suspending the shared synthetic tea. The S82 test now reinstates it before saving it.
3. `final-acceptance-2-failed.log`: a revoked browser opening `/account` sees the signed-out panel rather than a redirect. The test now checks that panel and that none of the buyer's data shows.
4. `final-acceptance-3-webkit-failed.log`: on WebKit the purpose was chosen before the professional-profile form remounted with the loaded account. The test now waits for the form to be ready.

A fifth full run (`final-acceptance-4-passed-before-admin-date-fix.log`) passed 8/8. After the Admin history date fix (section 14, display only), the apps were rebuilt and the Admin suite passed again (26 passed, 2 skipped). The acceptance rerun passed 4/4 on Chromium; the owner stopped it before the WebKit half to move to going live, so WebKit was not re-run on that final build.

## 10. Screenshots

- Before the mobile fix: `tmp/s82/screenshots/before/layout-*.png`.
- After, from the real-stack journeys: `tmp/s82/screenshots/after/real-*-{desktop,mobile}.png` (profile, security with pending email, change-email confirmation, saved suppliers and teas, activity, notifications, preferences, security, Admin deletion review).
- After, from the demo stack: `tmp/s82/screenshots/after/demo-*-{desktop,mobile}.png` (every account page and the Admin queue).

`tmp/` is git-ignored.

## 11. Known limitations

- An unverified registration holding an address blocks an email change to that address (the request is accepted but never confirmable). Releasing squatted unverified registrations is an S87 auth hygiene item.
- Email notices are best effort after commit; the in-app notice is the durable record.
- Rate limiting is per API instance (S86).
- Final deletion processing is not implemented, by design (R-1 to R-6).

## 12. Integration blockers (unchanged, not live-verified)

- Live SMTP delivery: configured in the owner's `.env`; no live send was authorised.
- SMS: JSK contract and DLT registration; hard-disabled in code.
- Private evidence storage (D-16).
- Cloudinary uploads from tests: never done; the local adapter is used.
- Hosting, scheduler and staging: S86.

## 13. Decisions

Recorded in `docs/11_DECISIONS.md` under "S82 decision record".

- **Approved:** the S78–S88 roadmap and the S82 scope.
- **Proposed, not applied:** D-11/D-12 (manufacturers manage their own rates; Admin moderation and takedown remain; default validity 7 days, configurable); D-15 options with a recommendation (draft in S85, specialist review before S88); D-16 (S3-compatible private storage in an India region, provider undecided; Cloudinary for public media); S83 and S84 scope.
- **Required:** retention decisions R-1 to R-6 before any deletion processing.

The roadmap references in docs 94, 95 and 96 carry superseded notes; the original text is preserved.

## 14. Code review

The official OpenAI Codex extension (`openai.chatgpt`) is installed in VS Code, but no Codex review was run. It is an interactive agent tied to the owner's account, and running it from this session would let it read the whole disk, including the live-credential `.env`, and send content to an external service.

**This is a self-review by Claude, not a Codex review.** It covered the email change, deletion review, session revocation and the web confirmation page. It found and fixed:

- a Prisma filter that could have matched every row when an identity had no linked account (caught before it ran)
- the Admin-session defect in section 4
- a blank confirmation page for a malformed link
- raw ISO timestamps in the Admin deletion review history, seen in the real-stack screenshots; now formatted like the other Admin histories (date, time, IST)

Recommendation: the owner runs Codex review on `s82/buyer-accounts-notifications` from the IDE before merging.

## 15. Recommended S83 scope

Manufacturer Studio completion:

- team invitations and organization roles
- manufacturer contact analytics (counts only, never buyer identities)
- full notification integration for Studio events
- Studio decision emails using the `studio-decision` policy (wired, live from S86)
- remaining Studio workflows

Prerequisites: D-11/D-12 confirmation before any rate-policy change.
