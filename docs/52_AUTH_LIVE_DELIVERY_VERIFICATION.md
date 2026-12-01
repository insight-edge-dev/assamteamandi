# Auth Live Delivery S1 — Resend SMTP and JSK OTP

The provider adapters are locally verified with isolated fixtures. Live Better Auth delivery remains closed in every environment pending the JSK account contract. The marketplace provider switch remains reversible.

## Resend SMTP

The existing Better Auth email callbacks use the Resend SMTP adapter for registration verification, verification resend and recovery. It requires implicit TLS on port 465 with certificate verification and SMTP username `resend`. It uses the existing `AUTH_SMTP_*` configuration, bounded connection and socket timeouts, and one attempt per invocation. The adapter checks that SMTP accepted the requested recipient and returns sanitized failure messages. SMTP acceptance is a submission result. [Resend SMTP documentation](https://resend.com/docs/send-with-smtp)

The sender must match the configured domain, which the operator must verify in Resend before acceptance. Staging recipient allowlists restrict outbound delivery to authorized testers. Email links use the configured HTTPS marketplace origin with a token fragment and ignore upstream callback URLs. No SMTP credentials, verification tokens or original transport errors are logged. [Resend domain verification](https://resend.com/docs/dashboard/domains/introduction)

## JSK Bulk Marketing

- Owner-confirmed settings are sender ID `PACOIN`, DLT brand **Paco Innovations LLP**, and approved DLT status. The exact approved template, entity ID and template ID are still required. The existing Better Auth phone challenge now expires in ten minutes. Resend cooldown, account and destination quotas, failed-send invalidation, attempt limits and one-time redemption still apply.
- The server-only adapter prepares one HTTPS GET to the supplied endpoint with the seven supplied parameter names. It uses validated TLS, a five-second deadline, a bounded response and no automatic retries. It only replaces the single authorized OTP placeholder in the approved template. Logs and public errors exclude provider URLs, numbers, OTPs and provider bodies.
- Live SMS still requires a verified response parser and recipient formatter. Obtain the account-specific successful submission response and error examples, content type, expected response fields or codes, registered campaign, route and type, entity/template mapping requirements, recipient number format and the distinction between acceptance and actual delivery receipts. DLT IDs are validated as account metadata and will only be transmitted if JSK confirms the relevant request contract. The public materials describe OTP and delivery reporting but do not specify these endpoint details. [JSK Bulk Marketing SMS services](https://jskbulkmarketing.com/bulk-sms.html)

## Required staging configuration

- Approved HTTPS marketplace, API and Admin origins with trusted ingress and a separate staging PostgreSQL database. Provide the existing Better Auth, session and separate admin secrets through the API service's secret store.
- Resend API key with sending access, the verified domain and sender address, and the explicitly authorized email recipient list.
- JSK account key and confirmed campaign, route, type, DLT entity ID, DLT template ID and exact approved text with its single OTP marker. Provide the explicitly authorized Indian E.164 mobile recipient list and sanitized examples of success and failure responses. Keep complete outbound URLs out of infrastructure and APM logs.
- `SELF_HOSTED_LIVE_DELIVERY` stays unset. The application also requires a reviewed JSK contract in code, so environment settings alone cannot activate sending in this checkpoint. Once approved, live acceptance is staging-only. Production sending stays closed.

## First authorized live acceptance

1. Confirm the verified Resend sender, JSK mapping and response contract, and exact recipients through the owner-approved secret and evidence channels. Land the reviewed JSK formatter and parser and exercise real response fixtures before enabling staging.
2. Send one registration verification message, verify the resend path, and complete password recovery. Verify that the links lead to the authorized staging origin, recovery is single-use and prior sessions are revoked.
3. Request one SMS OTP for the authorized tester. Confirm the gateway acceptance and receipt on the handset separately, including sender, exact approved text and ten-minute validity. Exercise the existing cooldown, replay denial and a provider failure under controlled conditions.
4. Continue an exact saved supplier contact selection after authentication, verify the buyer purpose gate and check that Admin access requires an explicit grant and denies a revoked grant. Disable the opt-in and restore the prior marketplace runtime after the acceptance window if acceptance fails.

## Local verification

- Six provider unit tests and 12 PostgreSQL integration tests passed. The provider tests used mocked SMTP and JSK transport results. The integration tests exercised Better Auth registration, resend and password recovery through the Resend adapter with a mocked SMTP transport, OTP lifetime and abuse limits, account linking, buyer contact continuation, ownership, and administrator session and grant isolation.
- Scoped lint, formatting and API typecheck passed. API, Admin and marketplace builds passed. No schema migration or project-data writes were required. A read-only check on port 5433 confirmed 19 current migrations, 8 demo companies and 24 demo teas.
- No provider submission or live email/SMS receipt was tested. Supabase remains available for the current marketplace runtime.

**Next task — Auth Live Delivery S2.** Obtain the account-specific JSK contract and exact approved DLT template, wire the confirmed formatter and response parser, and run the authorized first-send staging checklist with Resend and JSK.
