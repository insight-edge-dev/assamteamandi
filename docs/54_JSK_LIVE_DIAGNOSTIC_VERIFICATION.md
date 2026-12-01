# Auth Live Delivery S3 — One-shot JSK diagnostic

**Test #2 confirmed handset delivery.** The owner used the corrected JSK configuration and confirmed that one diagnostic OTP arrived on the authorized handset ending in `5371`. This verifies the transport and routing for that submission. Gateway response semantics and DLT mapping or compliance remain unverified. Both diagnostic reservations are consumed.

## Diagnostic controls

- `pnpm --filter @assam/api auth:jsk-diagnostic --check` validates configuration and checks the one-shot reservation. It sends nothing and creates no reservation. To use provider-managed DLT from PowerShell, first set `$env:JSK_DIAGNOSTIC_DLT_MODE = 'provider-managed'` in the same shell. Use that setting for both preflight and the separately invoked diagnostic.
- Explicit provider-managed mode waives the two DLT ID fields for this command only. The endpoint, key, campaign, route, sender, message type and exact approved template are still required. The request carries the same seven documented parameters. Better Auth runtime validation still requires both DLT IDs. The mode records an operator choice and provides no evidence of DLT compliance.
- `pnpm --filter @assam/api auth:jsk-diagnostic --authorized-once` requires the complete configured JSK contract settings. The command fixes the target to the one owner-authorized handset. It accepts no recipient argument, generates a six-digit code in memory, and uses the existing JSK query builder and exact DLT template.
- The command reserves the single attempt atomically in the ignored `tmp/jsk-live-diagnostic-s3.attempt` file before network I/O. Concurrent or later invocations in this workspace are denied, even after a timeout or a response of uncertain outcome. Keep that reservation once consumed.
- The existing HTTPS transport verifies certificates, uses a five-second deadline, reads at most 4 KiB of the response, and follows no redirects or retries. The diagnostic reports HTTP status, allowlisted content type and body shape when available. The raw body, full request URL, credentials, recipient and OTP are excluded. A complete HTTP response alone leaves gateway acceptance `UNKNOWN`.
- The diagnostic has no database or account operations. Production authentication SMS remains disabled, and the diagnostic does not enable Better Auth staging delivery.
- Test #2 used the same controls with a separate atomic reservation. The original Test #1 reservation remained consumed.

## Local verification

Ten focused diagnostic and JSK tests passed using mocked HTTPS and synthetic responses. Checks covered diagnostic-only DLT validation, runtime denial without both IDs, query encoding, the fixed recipient, exact template rendering, concurrent one-shot reservation, TLS and deadline options, redirects, oversized and unknown responses, redaction, and timeout without retry. Scoped formatting, lint and API typecheck passed.

After Test #2, eleven focused mocked JSK and diagnostic tests and five disposable PostgreSQL integration tests passed. They covered unknown HTTP 200 handling, ten-minute expiry, resend cooldown, daily quotas, attempt limits, same-user binding, replay prevention and protected contact continuation. A targeted rerun with added assertions confirmed that successful phone verification persists the number and verification timestamp on both the Better Auth and linked application user records. Scoped lint and formatting passed.

## Test #2 evidence

| Field                             | Result                                                        |
| --------------------------------- | ------------------------------------------------------------- |
| Submission timestamp              | `2026-11-29T15:07:38.465Z` (20:37:38 IST on 29 November 2026) |
| HTTP status and content type      | HTTP 200, `text/html`                                         |
| Sanitized body summary            | `UNRECOGNIZED_TEXT`                                           |
| Gateway acceptance classification | UNKNOWN                                                       |
| Handset delivery                  | Confirmed by the owner for the authorized handset             |
| Reservations                      | Both original reservation files remain present and consumed   |

## Test #1 evidence

| Field                        | Result                                                                                          |
| ---------------------------- | ----------------------------------------------------------------------------------------------- |
| Request executed             | Yes, reported by the owner                                                                      |
| Request completion           | Completed                                                                                       |
| Reservation timestamp        | 29 November 2026 at 20:24:40 IST (14:54:40 UTC). The reservation is created before network I/O. |
| HTTP status and content type | HTTP 200, `text/html`                                                                           |
| Sanitized body summary       | `UNRECOGNIZED_TEXT`                                                                             |
| Gateway acceptance           | UNKNOWN                                                                                         |
| Handset delivery             | Owner reports SMS not received                                                                  |
| One-shot reservation         | Consumed. The original zero-byte marker remains present.                                        |

## Offline request comparison

- The current configured endpoint matches the adapter's fixed HTTPS JSK host and `/app/smsapi/index.php` path and both predictX references. The adapter builds a GET request with `key`, `campaign`, `routeid`, `type`, `contacts`, `senderid`, and `msg`. The configured values match campaign `11488`, route `3`, type `text`, and sender `PACOIN`. The fixed authorized destination ending in `5371` is serialized as ten local digits.
- A mocked request-builder invocation used the current workspace settings with a synthetic destination. It confirmed the exact query field set, ten-digit formatting, and round-trip URL encoding. `URLSearchParams` encodes spaces as `+` and escapes reserved characters within values. The installed predictX Axios serializer also uses `+` for spaces. The endpoint shape and decoded request match the recovered format. The inspection did not validate the credential with JSK or establish the provider's live configuration.
- The configured OTP template matches both predictX source templates byte-for-byte after normalizing the single OTP placeholder. The comparison found no differences in wording, punctuation or whitespace. The mock verified substitution in that slot only. Registry matching and provider-side DLT mapping still require confirmation.

## Response and retention

`text/html` is the media type sent in the response header. The diagnostic independently classifies the decoded body. `UNRECOGNIZED_TEXT` means it was nonempty after trimming, its first non-whitespace character was something other than `<`, and JSON parsing failed. That category can include a plain-text status, a delimiter-based reply, or another undocumented format. HTTP 200 establishes that the HTTP request completed. Gateway acceptance, rejection and queueing are still unknown.

The HTTPS adapter held the bounded responses in memory. The diagnostic emitted only classification, status, allowlisted media type, timestamp and completion flag. It has no raw-response persistence. Both reservations are empty lock files, so the bodies cannot be reconstructed from those files or the summaries. The repository has no verified JSK acceptance or rejection fixture.

Keep the bounded, allowlisted metadata approach for future work. A byte count or documented response shape can be reported safely if needed. A parser should emit only fixed classifications from verified provider examples and keep unknown formats unknown. Raw response bodies, arbitrary provider identifiers, full URLs, recipients and OTPs can disclose sensitive data and should stay out of diagnostic logs. No parser or transport changes were needed for this investigation.

## Test #1 investigation

The local comparison found no template or request-construction mismatch. The first unresolved point is whether JSK accepted the submission. An account or API-access denial, insufficient credits, or an inactive or mismatched campaign, route, sender or DLT mapping could prevent acceptance. If JSK recorded acceptance, its delivery report can distinguish a queued, rejected, expired or otherwise undelivered message. The retained evidence cannot rank those provider-side causes further.

Search the JSK dashboard's SMS or API send history around the reservation time using the authorized handset privately. Capture any provider reference, submission status and timestamp, delivery report and reason, and the balance or credit ledger around the attempt. Check whether campaign `11488` and route `3` were active for API OTP traffic and mapped to sender `PACOIN` and the registered DLT template. Exact dashboard labels and availability may depend on the account. JSK publicly describes delivery reporting. [JSK SMS services](https://jskbulkmarketing.com/bulk-sms.html)

If history contains no matching row or lacks a reason, ask JSK support to trace the existing attempt using its timestamp, campaign, route and sender. Request the gateway's submission result, any carrier receipt and sanitized acceptance and rejection examples. Share only a redacted provider reference or status in the repository. Keep both one-shot reservations consumed while JSK investigates. [JSK support contact](https://jskbulkmarketing.com/contact-us.html)

## Better Auth staging readiness

The current runtime requires a reviewed JSK submission contract, both configured DLT IDs and a ready Resend adapter. The JSK contract is unset. An unrecognized provider response remains a failure at the adapter boundary, and the phone service invalidates the corresponding challenge on delivery failure. HTTP 200 and a matching content type do not establish gateway acceptance. The mocked regression now covers the observed status and media type with synthetic unrecognized text. There was no verified reply body on which to base a parser change.

Provider-managed mapping can be supported in a later staging-only runtime slice if JSK confirms the approved mapping for the specific account, campaign, route, sender and exact registered template. Add a distinct explicit runtime mode tied to that reviewed configuration, with the existing DLT-ID mode kept as the default. Keep the reviewed response contract and the staging-only release guard mandatory in either mode. The diagnostic-only flag grants no runtime permission. No DLT IDs or request parameters need to be invented.

### Remaining staging checklist

1. Obtain JSK's confirmation of the account-specific DLT mapping and sanitized acceptance and rejection examples. Implement and test strict response handling offline. Unknown replies must continue to fail closed.
2. Configure and verify Resend SMTP with its verified sender domain, scoped credentials and approved test recipients. The local workspace has no Resend SMTP settings. Resend remains the major outstanding email dependency. JSK contract and mapping evidence remain independent blockers to live OTP registration.
3. Use an authorized HTTPS staging deployment with trusted ingress, a separate PostgreSQL database, scoped secrets and approved test identities. Keep the marketplace provider switch reversible and production delivery disabled.
4. After separate staging authorization, verify registration email and resend, login, SMS phone verification and persisted account linkage, password recovery and session revocation, protected contact continuation and Admin session isolation. Confirm provider submission and handset delivery separately.

**Safest next implementation slice.** Validate the JSK mapping evidence and add the staging-only runtime mode and strict parser together, with mocked transport tests. Prepare Resend verification in parallel. This checkpoint leaves live Better Auth delivery disabled and made no gateway requests.
