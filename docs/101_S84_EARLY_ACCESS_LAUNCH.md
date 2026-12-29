# S84: early-access public launch, stage 1

29 December 2026. Branch `s84/early-access`, from `4808512`. Stage 1 was local work only; the deployment is recorded at the end.

## Recommendation

Open the site for **browsing only** first. Registration stays closed, so no new personal data is collected while phone confirmation, evidence storage and the legal text are unfinished. The Admin gate stays on and the public API host stays on its pre-launch list.

## What changed

- **Registration switch.** `REGISTRATION_MODE=open|closed`. Production treats unset as closed. The API refuses new accounts with `REGISTRATION_CLOSED`; existing accounts still sign in. An outage is reported separately from "not open yet".
- **Edge limits** (`deploy/production/nginx`). Requests are counted by kind, so background work cannot use up what a page needs. Clients are counted per IPv4 address or IPv6 /64.

| Budget per client network                            | Before                      | Now                      |
| ---------------------------------------------------- | --------------------------- | ------------------------ |
| Pages, forms, account calls                          | One budget for all of these | 40/s, burst 200          |
| Link prefetch (a refused one is invisible)           | same budget                 | 40/s, burst 200          |
| Ready-made pictures, kept by the browser for one day | same budget                 | 150/s, burst 400         |
| Resized pictures                                     | same budget                 | 40/s, burst 300          |
| Simultaneous connections                             | 64                          | 128 (total for ATM: 200) |

- **API limits.** The public budget becomes 1,500 a minute per route and network. Sign-in accepts 120 requests a minute per network, but still only **20 failed** ones. The account lock (10 failures in 15 minutes) is unchanged. New: at most 5 recovery or confirmation emails per address in 15 minutes, with the same answer either way.
- **Supplier contact panel** (B-17) now reads through the internal relay, so visitors no longer share one budget.
- **Messages** on the homepage, directory, catalogue, registration, account, Studio and contact panel say what is open and give no dates.
- **Privacy, Terms and Support** drafts. They answer 404 in production, and their footer links are hidden, until every business fact is filled in and `legalApprovedOn` is set in `apps/web/src/lib/business-details.ts`.

## Test results

Load test: `deploy/production/tests/load/run.sh`, the real Nginx 1.24 with a stub site behind it. Everyone arrives within 4 seconds and opens 3 pages. It measures the edge limits, not how fast the application or the shared server is.

| Visitors behind one address | Requests people notice, refused | Prefetches refused (invisible) |
| --------------------------- | ------------------------------- | ------------------------------ |
| 25, before                  | 656 of 1,425 (46%)              | 993 of 1,050                   |
| 25, now                     | 0 of 1,100                      | 246 of 1,050                   |
| 50, now                     | 0 of 2,200                      | 1,293 of 2,100                 |

- **Flood:** 100 connections from one address sent about 104,000 requests in 12 seconds; 99.4% were refused. Ten visitors on another address had none refused. A forged prefetch header gave the same result.
- **Sign-in:** 40 good sign-ins from one address passed; the 21st wrong one was stopped, on web and app sign-in together.

| Check                                                     | Result                                                                                                                                                                                                                                                                               |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| API unit tests                                            | 152 passed                                                                                                                                                                                                                                                                           |
| Integration: shared address and `auth.integration`        | 52 passed                                                                                                                                                                                                                                                                            |
| Integration: all auth, account and admin sign-in suites   | 82 of 83; the failure was a wrong expectation in the new test, since fixed and passing                                                                                                                                                                                               |
| Deployment kit tests                                      | 25 passed, 1 skipped (POSIX only)                                                                                                                                                                                                                                                    |
| Nginx parse, neighbour impact and gate probes             | Passed                                                                                                                                                                                                                                                                               |
| Admin browser suite, Chromium                             | 13 passed, 1 skipped                                                                                                                                                                                                                                                                 |
| Marketplace browser suites                                | All affected suites pass. The first run had 20 failures: one real defect (an outage was shown as "not open yet"), fixed, and outdated assertions, updated. The final rerun of those, the new `early-access.spec.ts` and the guest Studio pages passed 28 of 28 (Chromium and WebKit) |
| 16 pages at 320, 375, 430 and 1366 px and emulated iPhone | 80 of 80 load, no sideways scroll                                                                                                                                                                                                                                                    |
| Legal routes in production mode                           | 404, no footer links                                                                                                                                                                                                                                                                 |

Not done: physical phones, real carrier networks, the full integration and acceptance suites, load on the real server.

## Before opening

**Owner:** operator name; postal address; monitored support email; privacy contact; governing law and courts; server country; approval of the legal text after a lawyer's review; acceptance of the shared-server risk (B-13); written launch approval (B-14).

**Accepted or deferred for browse-only:** SMS (B-1 to B-3), Cloudinary (B-5: `check.mjs --stage=launch` stays blocked, so deploy with `--stage=infrastructure` as an explicit exception), evidence storage (B-6), real suppliers (B-7), CI (B-12), off-site backups (B-16: needed before registration opens), physical iPhone check (B-11: owner, before the gate opens).

**Registration may open only after** SMS works, legal text is live, off-site backups exist and deletion requests have an owner.

## Rollout, each step with its own approval

1. **Push** `s84/early-access`, with the owner's facts filled in and `legalApprovedOn` set. The server fetches releases from the repository.
2. **Check** the nightly backup and run `status.sh`. Save `/etc/atm/api.env` and `/etc/nginx/atm`, and the neighbour snapshot.
3. **Configure** `/etc/atm/api.env`: `PUBLIC_RATE_LIMIT=1500`, `REGISTRATION_MODE=closed`.
4. **Deploy** with `deploy.sh <sha> --stage=infrastructure`, first dry, then `--apply`. It takes its own backup. There is no new migration. Only the ATM services restart.
5. **Edge limits:** `nginx-site.sh web live --apply --reload`, then the same script for `admin`. It tests the configuration and neighbour impact first, and restores itself on failure.
6. **Test behind the gate:** pages, legal routes, closed registration, sign-in, Admin; the owner on two phones over mobile data.
7. **Open:** in `/etc/nginx/atm/private`, make `web-access.conf` and `robots.conf` comments, then `nginx-site.sh web live --apply --reload`. Leave `admin-access.conf` and `api-access.conf` as they are.
8. **Watch** for an hour: 429 and 5xx counts, memory, load, neighbour probes.

**Back out:** restore the two private files and reload to close the site again; `rollback.sh` returns to `4808512`.

## Deployment, 29 December 2026

- `46bf831` deployed at 08:04 UTC with `PUBLIC_RATE_LIMIT=1500` and `REGISTRATION_MODE=closed`. The backup taken before it was restored and verified (64 tables, 25 migrations). No migration ran.
- **The edge limits did not take effect.** Nginx refused the reload at 08:11 UTC because three zones kept their names but changed their keys, and went on with the previous configuration. `nginx -t` cannot detect this, and `systemctl reload` still reports success. The previous ATM files were put back within minutes, without a reload, so later reloads by other sites and Certbot are not blocked.
- **Fix:** the changed zones have new names (`atm_api_net`, `atm_web_page`, `atm_conn_net`). `nginx-site.sh` now waits for new worker processes and restores the previous files when Nginx refuses. `tests/nginx-reload.test.sh` rehearses the reload from the production files to the new ones and back; it fails on `46bf831` and passes on the fix. Applying it needs the owner's approval for another reload.
- Behind the gate: 13 of 13 pages on desktop, 320 px, emulated Android and emulated iPhone, no 429 or 5xx, `REGISTRATION_CLOSED` from the live endpoint, legal drafts 404, both gates on. 79 of 79 neighbour checks identical.
