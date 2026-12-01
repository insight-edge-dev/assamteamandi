# Prelaunch Safety S4 — Staging Wholesale Rate Release

Locally verified using isolated PostgreSQL fixtures. Live staging acceptance remains pending.

## Configuration and rollback

- Set `DEPLOYMENT_ENV=staging` and `STAGING_WHOLESALE_RATES=enabled` in the NestJS service environment for an authorized acceptance window. The opt-in is case-sensitive. An unset, blank or unrecognized value leaves staging closed. Production stays closed even with the same opt-in. Local development and isolated test behavior are preserved.
- Remove the opt-in and restart the API to roll back without a rebuild. Stop or drain the old enabled API process before returning traffic to the replacement. Repeat this process when reopening. Use one API process for the staging acceptance window. The release cutoff is process-local, so independently started workers can require an enquiry to be selected again.
- Every newly opened API process starts a fresh staging enquiry window. An intent issued before the cutoff cannot be read, claimed or resolved through the reopened release. Buyers select the rate again to receive a fresh intent. Ordinary company and product enquiries retain their existing lifetime. The rollback preserves approval and audit history.

## Public and protected routes

`GET /v1/rates` returns an empty collection when closed. `GET /v1/rates/:id` returns `404`. Web and mobile rate-backed intent creation, lookup, claim where applicable, and resolution use the same NestJS release and eligibility policy. Owned, otherwise usable intents receive the existing generic unavailable response when the gate or rate checks fail. No release settings are included in the response, and request headers, cookies and query parameters cannot activate the gate.

The same policy continues to require an approved current rate from a genuine published supplier and an eligible published product when linked. India-local expiry, withdrawal, suspension and the approved-version timestamp are still enforced. Buyer verification, professional purpose and approved contact channel checks remain in place. Decimal price and MOQ fields retain their precision, and a missing quote retains the existing **Request price** presentation. Rate and contact endpoints use `Cache-Control: no-store` for their responses.

## Local verification

- All 16 tests in the focused PostgreSQL rates suite passed. They covered default and invalid configuration, explicit staging eligibility, production denial, direct list and detail, pending and rejected rates, decimal and blank price behavior, India-local expiry, suspended manufacturers, unpublished products, stale versions and withdrawal. They also covered web-session claim and web and mobile resolution across disable and reopen, alongside a working ordinary product enquiry. Tests exercised the NestJS endpoints with isolated fixtures. The web fixture used its signed local session with both cookie names to test the gate in-process. HTTPS cookies and rollout remain staging acceptance checks.
- Scoped lint, formatting, API typecheck, API and marketplace builds, and OpenAPI and TypeScript contract generation passed. Regenerated contract files matched byte-for-byte.
- No schema or project-data writes were needed. A read-only check on port 5433 confirmed 19 current migrations, 8 demo companies and their 24 tea products. All test records were isolated in a disposable database.

## Staging acceptance and next task

Staging acceptance requires an authorized HTTPS marketplace/API/Admin setup with trusted ingress, a separate staging database, working staging email and SMS verification, a synthetic verified manufacturer and buyer, and an independent reviewer with an explicit grant. Exercise approval through enquiry and rollback through the actual ingress, including direct detail requests, saved enquiries and proxy cache behavior.

**Next task — Prelaunch Safety S5.** Prepare a fail-closed staging-only brochure release control tied to approved media and current scan eligibility. Verify delivery and withdrawal locally before authorized staging acceptance.
