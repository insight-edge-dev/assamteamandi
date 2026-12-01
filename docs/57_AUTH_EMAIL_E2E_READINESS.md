# Auth Live Delivery S5 — Better Auth email acceptance

The owner confirmed that Resend Test #2 returned `SMTP_ACCEPTED` with status 250 and arrived in the authorized inbox. Both Resend and both JSK diagnostic reservations are consumed. The first Resend timeout remains historical evidence. No new message was sent in S5.

## Journey reviewed

The Next.js marketplace relays registration, login, resend, verification and recovery to NestJS through its account bridge. The API validates origin and CSRF on state-changing routes. Resend extracts Better Auth tokens only from the configured API origin and expected path, then puts the token in a fragment on the configured `WEB_BASE_URL`. The verification and reset forms send the token in a CSRF-protected POST body.

Better Auth persists email verification on the original identity. Confirming email creates no session. The subsequent password login creates a revocable session and directs the buyer to phone verification. Email verification tokens expire after 15 minutes. Replaying a valid token once the address is verified is idempotent and issues no session. Password recovery uses a separate single-use token and revokes prior sessions on reset. NestJS keeps its existing route throttles, and email-only staging sends are detached from the public response so SMTP failures and latency do not reveal account existence through the response.

The new staging-only marketplace mode requires exactly one address in `AUTH_LIVE_EMAIL_RECIPIENTS`. It ignores registration, resend and recovery requests for other addresses with the generic public response and denies their login. It advertises phone verification as unavailable, provides no SMS adapter and rejects phone request and confirmation. The verified-phone gate still protects supplier contact and Studio. The Admin delivery factory does not use this mode, and a full-delivery opt-in combined with email-only mode fails closed.

## Local verification

- Seven focused mocked provider unit tests passed, including staging-only activation, the single-recipient guard, provider failure isolation, production closure and refusal to activate Admin or SMS.
- Five isolated PostgreSQL integration tests passed. They covered registration and verification persistence, invalid and expired links, generic resend and recovery responses for unknown accounts, resend throttling, single-use password reset, session revocation and denial of protected contact and Studio before phone verification.
- Two targeted browser tests passed in Chromium and iPhone WebKit using mocked API responses. They verified that the existing marketplace forms read fragments and POST tokens without putting them in request URLs. Scoped lint, formatting and API and web typechecks passed.
- All four diagnostic reservation files were unchanged. No project database migration or demo-data changes were made. This verifies the application locally. The provider diagnostic and application staging acceptance are separate results.

## Authorized staging procedure

1. Provision an access-restricted HTTPS staging marketplace and API with trusted ingress, a separate PostgreSQL database, correct `API_BASE_URL` and `WEB_BASE_URL`, staging-only Better Auth/session secrets and the configured Resend sender. Use a fresh owner-controlled test account. Keep production on its current provider.
2. Obtain explicit permission for one registration-verification email to the exact named recipient. Set only that address in `AUTH_LIVE_EMAIL_RECIPIENTS`. On the isolated marketplace API set `DEPLOYMENT_ENV=staging`, `MARKETPLACE_AUTH_PROVIDER=better-auth`, and `SELF_HOSTED_STAGING_EMAIL_ONLY=enabled`. Leave `SELF_HOSTED_LIVE_DELIVERY` unset. Keep ingress and endpoint throttles enabled. Enable this opt-in only in the acceptance window.
3. Register the authorized account once on the isolated marketplace. Verify the message arrived, follow its link on the staging origin and confirm that the original `SelfHostedUser` is email-verified, has no verified phone, and receives no session from the callback. Sign in once to confirm the phone step and the protected access gates. Do not request an additional email unless separately authorized.
4. For password recovery, separately authorize one recovery email to the same address. Establish a staging session, request recovery once, reset through the link, confirm old sessions are revoked and check that the reset token cannot be redeemed again. Turn off the acceptance mode after the test.

## JSK boundary

An owner-confirmed handset receipt verifies one SMS transport attempt. The HTTP 200 response remains `UNKNOWN`. Obtain sanitized acceptance and rejection examples and written confirmation of provider-managed DLT for the staging account, campaign, route, sender and exact registered template before enabling normal JSK delivery. The normal adapter still requires a reviewed response contract. No DLT ID or success code was inferred.
