# Auth Live Delivery S4 — Resend staging readiness

**Updated in S5.** The owner confirmed that Test #2 returned `SMTP_ACCEPTED` with status 250 and that the diagnostic arrived in the authorized inbox. Both email reservations are consumed. Test #1's timeout remains historical evidence. This verifies Resend outbound transport for the diagnostic. Better Auth's live registration has yet to be exercised. See [the Better Auth email acceptance report](57_AUTH_EMAIL_E2E_READINESS.md).

The root environment passed local SMTP validation for `smtp.resend.com:465` with implicit TLS and sender `no-reply@mail.assamteamandi.com`. The owner confirmed the sending domain and DNS records are verified. [Resend SMTP requirements](https://resend.com/docs/send-with-smtp)

| Check                               | Status  |
| ----------------------------------- | ------- |
| Resend selected by the SMTP adapter | PASS    |
| `AUTH_SMTP_HOST`                    | PASS    |
| `AUTH_SMTP_PORT`                    | PASS    |
| `AUTH_SMTP_TLS`                     | PASS    |
| `AUTH_SMTP_USER`                    | PASS    |
| `AUTH_SMTP_PASSWORD`                | PASS    |
| `AUTH_SMTP_FROM`                    | PASS    |
| `AUTH_SMTP_VERIFIED_DOMAIN`         | PASS    |
| `AUTH_EMAIL_DIAGNOSTIC_RECIPIENT`   | MISSING |
| `AUTH_LIVE_EMAIL_RECIPIENTS`        | MISSING |

These are the initial preflight results. The password check establishes presence and excludes known placeholders. The NestJS API and diagnostic read the repository-root `.env` through their package commands. That preflight made no provider requests or database changes. The owner later ran the authorized diagnostic and consumed its reservation.

## Better Auth email checks

- Five focused mocked SMTP and diagnostic tests passed. They covered TLS, canonical links, approved recipient handling, placeholder rejection, no network during preflight, single submission across concurrent invocations, no retry after an ambiguous failure, and sanitized outcomes.
- Two focused Better Auth integration tests passed in disposable PostgreSQL. They covered registration delivery, verification resend, expired-token rejection, persisted verification, idempotent verification replay without a session, resend suppression after verification, and single-use password recovery with session revocation.
- Verification and recovery links use fragments on the configured marketplace origin. NestJS throttles the email resend and recovery routes. The SMTP adapter makes one send attempt per request, and separate resend requests can generate another email for an unverified account. Recovery tokens are consumed on reset. Replaying a valid verification JWT after verification returns idempotent success without issuing a session.

## First diagnostic procedure (authorization consumed)

The owner must explicitly authorize one email to a named recipient. Set that exact address as the single value of `AUTH_EMAIL_DIAGNOSTIC_RECIPIENT` in the ignored root `.env`. From the repository root, run:

```powershell
pnpm --filter @assam/api auth:email-diagnostic --check
```

After preflight reports `READY` and the owner has authorized the send, run once:

```powershell
pnpm --filter @assam/api auth:email-diagnostic --authorized-once
```

The command takes no recipient argument. It atomically reserves the attempt before SMTP activity, sends a token-free diagnostic and logs only a classified outcome and numeric status when available. Treat SMTP acceptance as submission evidence and confirm inbox receipt separately. Preserve the reservation after an attempt, including an ambiguous timeout.

## S4A timeout investigation

**Root cause — suspected setup or SMTP latency.** The owner reported `SMTP_TIMEOUT`, `attempted=true`, `smtpStatus=null` and `inboxDelivery=UNCONFIRMED`. The initial diagnostic collapsed all `ETIMEDOUT` errors into the same outcome and saved no stage. The failure cannot be assigned retrospectively to TCP, TLS, greeting, authentication or message transfer. The owner's tests established working IPv4 TCP and certificate-verified TLS on port 465. The initial IPv6 connection attempts failed. The standalone TLS test stopped before SMTP greeting, authentication and submission.

The affected path is `runEmailDiagnostic` → `createResendSmtpTransport` → Nodemailer `sendMail`. The Better Auth email adapter uses the same transport. Installed Nodemailer 10.6.1 resolves A and AAAA records in parallel for supported families and uses the system lookup as a fallback when DNS returns no addresses. It caches DNS results. With both families available, it starts with IPv6 and enables Node's automatic address-family selection so IPv4 can follow. A failed IPv6 path can consume part of the budget, but an absence of IPv4 fallback is unsupported by the installed code.

| Timer                      | Previous | Updated |
| -------------------------- | -------- | ------- |
| DNS                        | 2 s      | 4 s     |
| Shared connection deadline | 2.5 s    | 10 s    |
| SMTP greeting              | 2.5 s    | 5 s     |
| Socket inactivity          | 4 s      | 10 s    |

The connection deadline covers DNS, TCP, implicit TLS and the greeting. The greeting gets the smaller of its own limit and the time left in that shared budget. The update keeps both address families available and explicitly sets the Resend hostname for SNI and certificate verification. SMTP host, port and credentials were preserved.

The existing diagnostic now reports allowlisted stage codes for DNS, connect, greeting, TLS upgrade, socket inactivity and authentication when Nodemailer provides the corresponding error metadata. The implicit TLS handshake shares the connect phase, and socket inactivity can occur during several SMTP commands. Unrecognized stage values are omitted from classification. Provider messages and sensitive values stay private. There is still one send attempt per reservation.

Twelve focused mocked Resend tests passed, along with scoped lint, formatting and API typecheck. They covered TLS and timeout options, timeout stage classification, authentication and SMTP rejection, redaction and no retry. The first zero-byte reservation remained unchanged. This checkpoint ran no live test, so the timeout fix is verified only offline and SMTP authentication remains unverified. A second diagnostic is justified to verify the revised transport and capture any classified error, provided the owner separately authorizes one recipient and one send under a new reservation.

## S4B — Separate Test #2

The read-only Test #2 preflight is **BLOCKED**. All SMTP fields and the configured `AUTH_EMAIL_DIAGNOSTIC_RECIPIENT` passed local validation. `AUTH_EMAIL_DIAGNOSTIC_TEST_2_APPROVED_RECIPIENT` is missing. The first reservation remains consumed and the second reservation is unused. SMTP authentication and inbox delivery still require a live check.

Once the owner explicitly approves one email to the exact recipient configured in the ignored root `.env`, run this from the repository root in PowerShell. Enter that approved address at the prompt.

```powershell
$env:AUTH_EMAIL_DIAGNOSTIC_TEST_2_APPROVED_RECIPIENT = Read-Host 'Enter the owner-approved recipient for Resend Test #2'
pnpm --filter @assam/api auth:email-diagnostic --test-2 --check
```

If preflight reports `READY` and the send is authorized, run once in the same shell:

```powershell
pnpm --filter @assam/api auth:email-diagnostic --test-2 --authorized-once
Remove-Item Env:AUTH_EMAIL_DIAGNOSTIC_TEST_2_APPROVED_RECIPIENT
```

Test #2 loads the recipient and SMTP key directly from the root `.env` and requires the approval address to match. There is no recipient argument. It atomically reserves `tmp/resend-second-email.attempt` before its single send, including when the result is ambiguous. It uses the existing Resend transport with the S4A deadlines and verified implicit TLS. It sends a token-free message and reports classified connection, TLS, authentication, SMTP rejection, timeout, acceptance or unknown outcomes. Raw provider details and credentials are excluded. Confirm inbox receipt separately from SMTP acceptance.

Seventeen focused mocked Resend tests passed, including the approval match, independent reservation, concurrent one-send limit and sanitized error classification. Scoped lint, formatting and API typecheck passed. No live email or SMS was sent.

## Staging acceptance

Use the [S5 email-only acceptance procedure](57_AUTH_EMAIL_E2E_READINESS.md) for separately authorized registration and recovery checks. Full Better Auth staging acceptance still requires the reviewed JSK response contract and approved DLT mapping. Production authentication delivery remains disabled.
