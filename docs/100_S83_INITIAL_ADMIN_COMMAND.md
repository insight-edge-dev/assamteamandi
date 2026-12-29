# S83: one-time initial administrator command

Status: built and tested locally, 28 December 2026. Not deployed. Deployment needs owner approval.

## Why

Production has no SMS provider, so nobody can verify a phone, and Admin access requires a verified phone (B-19). This command creates the first administrator only. Registration, phone verification and Admin sign-in rules are unchanged, there is no new API route, and SMS for ordinary users stays pending.

## How the phone is verified

Method name in the audit record: `EMAIL_CODE_VOICE_READBACK`.

1. The candidate registers on the Marketplace and confirms the email link. They leave the phone step.
2. The operator runs `request`. An 8-digit code goes to that verified email address. The operator does not see it.
3. The operator calls the approved phone number. The person who answers reads the code out.
4. The operator runs `complete` with that code.

A match shows that one person holds both the mailbox and the phone. The call should come from someone other than the candidate. If the owner is alone, they must call from a different phone. The check relies on the operator really placing the call; the software cannot prove that.

## Limits

| Rule                        | How it is enforced                                                                                                                          |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Server operator only        | Operator ID, 32-byte key (environment and stdin) and a separate database URL, as for `admin:revoke`                                         |
| Approved person only        | `INITIAL_ADMIN_EMAIL` and `INITIAL_ADMIN_PHONE` in a root-only file must equal the typed values                                             |
| Once                        | A single-row table and a table lock. Refused after completion, and whenever any Admin grant exists, even a revoked one                      |
| Code                        | 10 minutes, 5 attempts, 5 requests in total, stored only as a keyed digest                                                                  |
| Audit                       | `InitialAdminGrant` keeps operator, database user, method, reason, target and time. `AdminAccess` keeps the grant. One JSON line is printed |
| Nothing sensitive in output | The code, key, email and phone are never printed                                                                                            |

The migration only adds a table, so the deployment kit classes it as additive.

## Running it

Create `/etc/atm/initial-admin.env` (root, 0600) with `ADMIN_GRANT_OPERATOR_ID`, `ADMIN_GRANT_OPERATOR_KEY` (`openssl rand -base64 32`), `ADMIN_GRANT_OPERATOR_DATABASE_URL`, `INITIAL_ADMIN_EMAIL` and `INITIAL_ADMIN_PHONE`. Then, as root:

```bash
initial_admin() { # request|complete, confirmation, email, phone, operator, reason
  systemd-run --uid=atm --gid=atm --wait --pipe --collect --quiet \
    -p EnvironmentFile=/etc/atm/api.env -p EnvironmentFile=/etc/atm/initial-admin.env \
    -p WorkingDirectory=/opt/atm/current/apps/api -E PATH=/opt/atm/runtime/node/bin:/usr/bin:/bin -- \
    /opt/atm/current/apps/api/node_modules/.bin/tsx scripts/initial-admin.ts "$1" --confirm="$2" --email="$3" --phone="$4" --operator="$5" --reason="$6"
}
key() { sed -n 's/^ADMIN_GRANT_OPERATOR_KEY=//p' /etc/atm/initial-admin.env; }

key | initial_admin request SEND_INITIAL_ADMIN_CODE "$EMAIL" "$PHONE" "$OPERATOR" "$REASON"
# call the number, then:
read -rsp 'Code: ' CODE; { key; echo "$CODE"; } | initial_admin complete GRANT_INITIAL_ADMIN "$EMAIL" "$PHONE" "$OPERATOR" "$REASON"
```

Delete `/etc/atm/initial-admin.env` afterwards.

If the wrong account was approved, withdraw it with `admin:revoke`. The command stays closed; a different first administrator then needs a reviewed database change.

## Tests

`apps/api/test/initial-admin.integration-spec.ts`: unverified email, failed delivery, wrong key, wrong operator, unapproved email or phone, malformed requests, expiry, five wrong attempts, the request limit, two simultaneous completions, Admin sign-in afterwards, permanent closure after use or revocation, no new route, and phone verification still closed without SMS.

SMTP delivery of the code has not been exercised against a live provider.
