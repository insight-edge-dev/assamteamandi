# S65 Gate 3: buyer account, authentication and protected supplier contact

1 December 2026. Gate 3 brings sign-in, registration, verification, recovery, the buyer dashboard and protected supplier contact onto the approved Gate 1.1 design system. None of these is redesigned. The following carry over unchanged:

- Bricolage Grotesque and Instrument Sans.
- Forest green with controlled gold, on white and cool-neutral surfaces.
- Phosphor icons and the official logos.
- The licensed pluckers photograph.
- The header, footer and the compact Gate 1.1 dashboard composition.

**Out of scope:** Better Auth, verification gates, Admin grants, ownership checks, publication approval, providers, the Prisma schema and migrations were not changed. Gates 4–6 have not started.

## 1. Completed authentication routes

| Route                               | States now designed and wired to the real API                                                                                                                                                                                                                                                                          |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/login`                            | Default; signing in (spinner); wrong email or password ("Email or password not recognised", with a reset link and no hint about which field); too many attempts; services unavailable; a one-time success notice after email confirmation or a password reset; redirect to email verification when it is still pending |
| `/register`                         | Four-step indicator (Your details, Email, Phone, Purpose); browser-validated fields with an invalid style shown after interaction; creating account; errors; link to sign in                                                                                                                                           |
| `/account/verify-email`             | "Check your inbox" waiting state; link ready to confirm; refused or expired link (with a request-a-new-link action); resend with a 60-second countdown. Code mode is kept for non-link configurations                                                                                                                  |
| `/account/verify-phone`             | Phone, then "Request phone code", then the code. One-time code field (`one-time-code`, numeric keypad). Countdown; invalid or expired code; unavailable SMS; signed-out prompt with the form hidden                                                                                                                    |
| `/account/recovery`                 | Neutral confirmation: "If an account matches…". The same response whether or not the account exists, as the existing policy requires. Repeat-request countdown                                                                                                                                                         |
| `/account/reset-password`           | Waiting for the email link; choose a new password; refused or expired link (the form is withdrawn and a new link is offered); on success, sign-in shows "Password updated"                                                                                                                                             |
| `/account/professional-profile`     | Purpose, plus optional company and city; signed-out prompt; returns to the saved contact selection                                                                                                                                                                                                                     |
| Session expiry and protected routes | `/account` shows "Your session has ended" or "Sign in to view your account" with Sign in and Create account. Pages that need an account show a sign-in alert instead of a usable form                                                                                                                                  |
| Sign-out                            | Unchanged API call; returns to `/login`. The revoked session is rejected (S60)                                                                                                                                                                                                                                         |

Success notices are passed through `sessionStorage` only after an API call succeeds and are read once, so a crafted URL cannot show a fake success. Nothing is written to `localStorage`.

## 2. Buyer dashboard status

The Gate 1.1 composition is kept: a readiness band, account details, the professional profile, and sourcing shortcuts. Gate 3 adds:

- **Header status badge:** "Ready for supplier contact" or "Account setup in progress", derived from the API's `nextStep`.
- **Signed-out and session-ended states:** these replace the earlier bare error line.
- **Name editing:** Save stays disabled until the name changes. An "Unsaved change. Undo" line appears, and errors are shown next to the form. When there is no account record yet, the first save creates it.
- **Professional profile editing:**
  - Focus moves into the form when it opens and back to Edit when it closes.
  - Cancelling with edits first warns, then offers **Discard changes**.
  - Leaving the page with unsaved edits triggers the browser's leave warning.
  - A save failure keeps the edits and shows the error in place.
- **Accurate readiness:** the three steps (email, phone, professional purpose) are exactly what the API requires before contact. Company and city are labelled optional, and the copy says they do not grant business verification.

## 3. Contact workflow and eligibility states

| #   | State                                     | What the person sees                                                                                                                                                                                      | Verified by                                                |
| --- | ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| 1   | Guest                                     | Channel buttons with "You will sign in first". The continuation page shows a four-item checklist, all "not yet", plus Sign in / Create account                                                            | Gate 3 acceptance (both engines)                           |
| 2   | Email unverified                          | Continuation: "Complete account setup", leading to email verification                                                                                                                                     | Same code path as 3 (not separately browser-tested)        |
| 3   | Phone unverified                          | Continuation: checklist shows email done, phone not; "Complete account setup" leads to verify-phone                                                                                                       | S60 journey (both engines)                                 |
| 4   | Verified, no professional purpose         | "Complete account setup" leads to the purpose form, then back to the same selection. The API refuses resolve with `PROFESSIONAL_PROFILE_REQUIRED`                                                         | S60 journey                                                |
| 5   | Eligible buyer                            | "Your account is ready", then the "Ready to contact" checklist, then **Confirm Phone contact**, then the "Open Phone" link. No `tel:` link or destination is in the HTML before confirmation              | Gate 3 acceptance                                          |
| 6   | Fictional demo supplier                   | **Contact unavailable** with a Demo listing badge and "This is a fictional demo company. It cannot be contacted." No buttons. On phones the header shortcut is a plain "Demo listing" note, not an action | Local demo screenshots; marketplace spec                   |
| 7   | Withdrawn tea or supplier after selection | "This supplier is not available for contact"                                                                                                                                                              | Gate 3 acceptance (product suspended in the disposable DB) |
| 8   | Expired selection                         | "This selection has expired", with no sign-in or confirm action                                                                                                                                           | Gate 3 acceptance (expiry moved into the past)             |
| 9   | No approved contact destination           | "No contact options yet" and "This supplier has no approved contact options available."                                                                                                                   | S60 journey                                                |
| 10  | API failure                               | Panel: "Contact options unavailable". Continuation: "Contact is temporarily unavailable" (offline alert)                                                                                                  | Accounts spec (unavailable API); code review               |

Gate 2's misleading "Contact supplier" shortcut on demo pages is gone. Real suppliers get a neutral "Contact options" shortcut to the panel. Public rates already exclude demo suppliers on the server.

## 4. Verified buyer results

**Local demo `buyer`:** email and phone are confirmed but no professional purpose has been saved, so the dashboard truthfully shows 2 of 3 steps and "Account setup in progress". It was not changed. The profile editor was opened, captured and cancelled.

**Disposable S60 buyer** (isolated acceptance; the remaining items in this section):

- Contact-ready, signs in after a password reset.
- Edits name, company and city, which the API confirms.
- Confirms protected phone contact; exactly one CTA event is recorded (S60 assertion).

## 5. Unverified buyer results

The local demo `unverified-buyer` signs in and lands on verify-phone (step 3 of 4). The dashboard shows "Account setup in progress", 1 of 3 steps, and "Confirmation required" for the phone. This account has no account record yet. Saving the name creates it, a case Gate 3 fixed (the Save button had been disabled until the name changed).

## 6. Password recovery results

All of these ran in the disposable database, against the real Better Auth endpoints and the offline Resend renderer:

- The recovery request returns the neutral message.
- A reset link whose verification row was set to expire is refused ("This link is invalid or has expired"), and the form is withdrawn.
- A fresh link sets a new password, and sign-in shows "Password updated".
- The old password is refused; the new one signs in.

No live email was sent, and the reusable demo identities were not used.

## 7. Security regression findings

- **No regressions found.** The S60 cross-application journey passed in Chromium and iPhone WebKit:
  - buyer verification;
  - owner application with private evidence;
  - independent reviewer approval;
  - product review;
  - CSRF and foreign-origin rejection;
  - purpose gate;
  - one CTA event;
  - revoked session rejected.
- **Unchanged:** Better Auth configuration, guards, CSRF, throttling, ownership, publication and destination policy.
- **Destination privacy:** destinations reach the client only from `/contact/intents/:id/resolve` after claim and confirmation. The Gate 3 test asserts that neither a `tel:` link nor the destination number is in the page before confirmation.
- **Five local roles and Admin coverage:** passed against the restarted demo (`tmp/s61b/manual-access.cjs` in both engines; `tmp/s61b/admin-coverage.cjs`). Buyer and owner sessions are rejected by Admin, and Studio and Admin sign-in still work.
- **Final runs:**
  - Web specs: 80/80 (`accounts.spec.ts`, `auth-s2.spec.ts`, `marketplace.spec.ts`, api mode, both engines).
  - S60 plus Gate 3 acceptance: 4/4 on the final build.
  - One earlier acceptance run hit an `ECONNRESET` on a request after sign-out while the full web suite ran in parallel on this machine. The standalone rerun passed.
- **Data invariants:** 8 demo manufacturers plus the training company, 24 teas, 19 migrations and 4 reservations are unchanged.
- **Test-only change:** the Gate 3 acceptance test moves expiry times in the disposable database only (`selfHostedVerification`, `selfHostedSession`, `contactIntent`) and suspends one synthetic product. The runner verified the database cleanup.

## 8. Mobile and responsive QA

- **Matrix** (`tmp/s68/qa-matrix.cjs`): 11 account, auth and contact surfaces × 8 widths (320–1440) × Chromium and iPhone WebKit, for 176 checks.
  - No horizontal overflow; no clipped forms; one h1 using Bricolage per page; every visible input labelled; no broken images; no page errors.
  - Alert action links were raised to 44px after the first run; that was its only finding. The final run is clean: 176/176, no targets under 44px.
  - Only the read-only `/auth/status` and `/auth/context` calls were stubbed (with the real local values), to stay within the shared 20-per-minute authentication limit.
- **Phones:** one-column forms with 48px inputs, correct input types (`email`, `tel`, numeric `one-time-code`), `username` / `current-password` / `new-password` autocomplete, and no autocapitalisation on email.

## 9. Accessibility QA

- **Errors and status:**
  - Errors use `role="alert"` and receive focus; asserted in the Gate 3 acceptance test and the accounts spec.
  - Status messages use `role="status"`.
- **Labels and hints:** every field has a visible label; hints are linked with `aria-describedby`.
- **Password visibility:** a real button with `aria-pressed` and `aria-controls`.
- **Step indicator:** an ordered list with `aria-current="step"` and hidden "(complete)" text.
- **Checklists:** hidden "done" or "not yet" text on each item.
- **Focus:** visible, with a 3px outline on fields.
- **Motion:** the spinner slows under reduced motion; there is no other motion.
- **Keyboard** (`tmp/s68/keyboard.cjs`): 343 tab stops over 7 surfaces at 390 and 1440 px in both engines. Every stop is visible with a focus indicator.
- **Impeccable detector:** clean on all 10 changed UI files. A side-stripe on invalid inputs was replaced with a full border and tint.
- **Not done:** screen-reader QA with real assistive technology (see section 12).

## 10. Design components implemented

- **`components/ds/form.tsx` and `form.module.css`:** `Field`, `TextInput`, `PasswordField` (visibility toggle), `CodeField` (single one-time-code input), `Alert` (error, warning, offline, info, success) and `Spinner`.
- **`components/account-shell.tsx` and `ds/auth.module.css`:** the shared auth layout.
  - Desktop: form card plus one licensed photograph with privacy points.
  - Phones: the form alone, with a short privacy note.
  - Four-step setup indicator.
- **`components/contact-options.tsx` and `ds/contact.module.css`:** the contact panel (open, none, error and demo states) and `ContactJump`, the mobile shortcut.
- **`components/contact-actions.tsx`:** channel buttons with icons, a readiness hint, the continuation selection summary, the eligibility checklist and the confirmed result.
- **`components/account-forms.tsx`:** rebuilt on these components. Every API call and redirect is unchanged; the `'account'` mode was retired because the dashboard replaced it.
- **`components/ds/account-dashboard.tsx` and `account.module.css`:** the additions described in section 2.

## 11. Screenshot paths

**Local demo** (`tmp/s68/screens/`, desktop Chromium 1440 and iPhone WebKit 390):

- `login`, `register`, `register-invalid`, `verify-email`, `verify-phone` (unverified buyer)
- `recovery`, `reset-password-pending`, `account-signed-out`
- `dashboard-verified` (demo buyer, purpose pending), `dashboard-unverified`
- `profile-edit`, `profile-discard-warning`
- `demo-supplier-unavailable`, `demo-tea-unavailable`, `demo-tea-unavailable-signed-in`

**Isolated acceptance** (`tmp/s68/acceptance/`):

- `login-invalid`, `recovery-sent`, `reset-expired`, `reset-form`, `login-password-updated`
- `dashboard-verified` (contact-ready), `profile-edit`
- `contact-panel-guest`, `contact-continue-guest`, `contact-expired`
- `contact-panel-ready`, `contact-continue-ready`, `contact-resolved`, `contact-withdrawn`
- `session-ended`

Every name exists as `-desktop.png` and `-mobile.png`.

## 12. Remaining limitations

- **No real contact-ready supplier in the local demo:** the 8 demo suppliers are refused by design, and the training company has no approved channels. The eligible journey is therefore shown from the isolated acceptance run.
- **Email-unverified continuation:** not separately browser-tested against the live API. It uses the same branch as the phone-unverified case, which S60 covers.
- **API failure:** the continuation's offline alert was verified by code path, and the panel's error state through the unavailable-service spec. A real network failure was not injected.
- **Assistive technology:** screen-reader QA with real assistive technology has not been done.
- **Gate 2 follow-ups, still open and unaffected by Gate 3:**
  - tea-card values wrapping awkwardly (long origins);
  - the tall mobile rate filter when no rates exist;
  - repetitive placeholder editorial cards;
  - real published-rate and article acceptance.
- **Unchanged pages:** Studio pages still use the earlier styling (Gate 4), and so do Admin pages (Gate 5).

## 13. Current demo URLs

- Marketplace: http://127.0.0.1:3100
- Buyer account: http://127.0.0.1:3100/account
- Manufacturer Studio: http://127.0.0.1:3100/studio
- Admin: http://localhost:3101/login
- API: http://127.0.0.1:4100

Credentials stay in `tmp/local-ui-demo/credentials.json`, which is Git-ignored. The five accounts were not recreated and their passwords were not changed.

## 14. Gate 4 readiness

Gate 3 is complete and verified locally. Gate 4 (Manufacturer Studio) can start once the owner approves it. It was not started.
