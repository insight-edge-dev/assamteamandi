# Auth Live Delivery S2 — JSK request recovery from predictX

The predictX source establishes the request format used by both of its JSK integrations. Live SMS remains closed pending verified gateway response semantics and account-specific DLT mapping.

## Read-only reference

| predictX file                  | Evidence inspected                                                                                                                              |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `backend/routes/authRoutes.js` | Lines 23–29, 40–48, 71–86 and 138–152. OTP lifetime, phone normalization, gateway request and the calling route's success and failure handling. |
| `backend/routes/smsRoutes.js`  | Lines 19 and 48–73. Gateway endpoint, recipient formatting, message, request settings and returned response.                                    |
| `backend/server.js`            | Route registration references for both files.                                                                                                   |
| `appstatus.md`                 | JSK OTP reference at line 99. No matching sanitized gateway reply was found in the targeted documentation and fixture search.                   |

The inspection used selected source snippets and match-only searches. It excluded predictX environment files, logs and data. No credentials, real recipients or authentication implementation were transferred.

## Request contract recovered

- Both routes use HTTPS GET at `https://jskbulkmarketing.in/app/smsapi/index.php` with `key`, `campaign`, `routeid`, `type`, `contacts`, `senderid` and `msg`.
- Both send ten local digits in `contacts`. The auth route validates an Indian mobile first. Both use the literal `type=text`. The key, campaign and route come from `SMS_API_KEY`, `SMS_CAMPAIGN_ID` and `SMS_ROUTE_ID` in predictX, with `PACOIN` as the source's sender fallback. The Assam adapter requires the exact sender `PACOIN`. Registered campaign and route values were unavailable in the inspected source.
- Both construct the same ten-minute message. The exact source wording is reproduced below with the single OTP variable represented by `{#var#}`. Confirm its match against the DLT registry before using it live.

> Dear User, your OTP for Paco Innovations LLP login is {#var#}. OTP valid for 10 minutes. Please do not share it with anyone.

- Neither request includes DLT entity or template ID parameters. The source does not establish whether the gateway maps them from the campaign, sender, route or account, or whether the current account requires additional settings.

## Gateway response evidence

The auth route treats a resolved Axios request as success and discards the gateway body. When Axios throws, the route clears its pending OTP and returns a generic error. The SMS hook returns `String(data)` as its own `message_id` field without checking the gateway content. That field is an application response wrapper, so the source supplies no validated gateway acceptance indicator, rejection shape or handset delivery receipt. The owner reported historical success. It was not reproduced in this checkpoint.

## Assam Tea Mandi changes and checks

The JSK adapter now sends the local ten digits from a validated, allowlisted Indian E.164 number and requires exact `type=text`, `PACOIN` and the source-supported message. Approved-template configuration must match the recovered wording before substitution. Campaign and route remain explicit settings and DLT IDs remain required metadata. No unconfirmed parameters are sent.

The adapter still uses validated TLS, a five-second deadline, bounded response reads and one attempt per request. Unrecognized replies, HTTP failures and timeouts produce the same redacted error. The fixture-only acceptance predicate proves how a future confirmed parser will be used. It does not supply live semantics. The runtime contract remains unset.

- Four targeted JSK unit tests passed with mocked transport. They covered request and query encoding, local-digit formatting, byte-for-byte template matching, missing or invalid settings, unauthorized numbers, empty and unknown replies, HTTP failures and redirects, timeout and redaction, no retries, and closed staging and production runtime.
- Five focused PostgreSQL integration tests passed in a disposable database. They covered ten-minute OTP lifetime and expiry, resend and daily limits, attempt limits, same-user checks, replay denial, dual verification and protected contact continuation.
- Scoped formatting, lint and API typecheck passed. No project database changes or live SMS requests were needed.

## Readiness and next step

**First live SMS testing is not technically ready.** Obtain sanitized JSK gateway success and rejection responses with their HTTP status and content type, and confirm how to distinguish acceptance from handset delivery. Obtain the account's campaign and route values, DLT entity and template IDs, mapping instructions and registry-approved text. Use the provider's approved channels for configuration and keep secrets outside source and reports.

**Next task.** Add the strict acceptance parser against the verified JSK examples, confirm the DLT mapping and text, and then run a separately authorized staging first-send test with an approved recipient.
