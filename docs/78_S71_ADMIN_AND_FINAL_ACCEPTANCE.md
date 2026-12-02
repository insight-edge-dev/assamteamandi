# S71 Admin completion and final local acceptance

2 December 2026. Branch `s70/baseline`. Local and disposable environments only: no deployment, VPS, DNS, provider calls, live SMS or email, Cloudinary calls, schema changes or database resets. This is **local UI/UX completion**, not production readiness; staging, live-provider acceptance and VPS deployment remain separate later milestones.

## 1. Admin route inventory

| Route                                                 | Purpose                                                 | Status                                                                                                |
| ----------------------------------------------------- | ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `/login`, `/unauthorized`                             | Admin sign-in and denial                                | COMPLETE (S70 shell)                                                                                  |
| `/dashboard`                                          | Pending counts by queue, priority-ordered               | COMPLETE                                                                                              |
| `/applications`, `/applications/[id]`                 | First publication review                                | COMPLETE                                                                                              |
| `/changes/revisions`, `/changes/contacts` and details | Approved-profile revisions and masked contact proposals | COMPLETE                                                                                              |
| `/product-reviews` and detail                         | Tea listing, revision and archive review                | COMPLETE (S71)                                                                                        |
| `/media-reviews` and detail                           | Logo, image and brochure review                         | COMPLETE (S71); the image-preview fallback is verified by code and build, not yet by an image fixture |
| `/rate-reviews` and detail                            | Wholesale rate review                                   | COMPLETE (S71)                                                                                        |
| `/verifications` and detail                           | Business verification and revocation                    | COMPLETE (S71)                                                                                        |
| `/knowledge`, `/knowledge/[id]`, `/knowledge/new`     | Editorial list, article workspace and new article       | COMPLETE (S71)                                                                                        |
| `/knowledge/taxonomy`                                 | Categories and tags                                     | PARTIAL: restyled controls, original structure                                                        |
| `/companies`                                          | Manufacturer list                                       | COMPLETE                                                                                              |
| `/companies/[id]`                                     | Suspend and reactivate                                  | PARTIAL: original layout, which already has a confirmation checkbox and reason                        |
| Private evidence and media content routes             | Authenticated downloads and previews                    | Unchanged by design                                                                                   |
| Users, Audit logs, Settings                           | Not implemented in the backend                          | UNSUPPORTED; shown disabled as "Later"                                                                |

## 2. Redesigned in S71

- **Shared review system:**
  - Detail pages use the same record header (back link, identity, status chip, summary facts) and grouped panels.
  - A field-by-field **current versus proposed** comparison marks changed values (highlighted proposal, struck-through current) and mutes unchanged ones; it stacks on phones.
  - A separate **Decision** panel has distinct approve, secondary and destructive buttons, followed by a status history.
- **Destructive decisions confirm in a modal dialog.** This covers Reject on every review, Revoke verification and Archive article.
  - The native `<dialog>` keeps the page behind inert, starts focus on Cancel, closes on Escape and returns focus to the button that opened it.
  - Approve and request-corrections still submit directly.
  - The server-side confirmation checkbox, decision values and approval rules are unchanged.
- **Product review:** tea name, supplier, type, grade, origin, processing and every specification compared; product media with review state; history.
- **Media review:** company and product association, media type and request (publish or remove) as facts.
  - Files appear side by side through the authenticated Admin proxy. Images use a protected preview that switches to "Preview unavailable" when the file cannot be retrieved and checked; nothing falls back to a public URL.
  - Brochures are never previewed inline.
- **Rate review:**
  - Tea or product, grade, SKU, price or **Request price**, minimum quantity with unit, validity and conditions are compared with tabular numerals.
  - Decimal strings are shown exactly as stored, for example `125.0010`, and "tonne" or "tonnes" follows the quantity.
  - Expiry and approval rules are unchanged.
- **Business verification:** publication approval and business verification appear as two separate facts, with a short explainer that revocation does not unpublish. Also shown: expiry, the submitting owner (Admin only), authorized evidence downloads with scan state, and revocation details in the history.
- **Knowledge Hub:**
  - The list matches the other queues (search, category and status filters, table or cards, retained-published-version note, updated date).
  - Article pages are an editorial workspace: summary facts (category, published version, last reviewed, updated), a private preview, the editor, and a side column with Submit, Editorial decision, Archive and history.
  - CMS versioning and independent approval are unchanged.
- **Polish:**
  - Fact grids no longer show a grey block when the last row is incomplete.
  - History timestamps read `YYYY-MM-DD HH:MM UTC`.
  - The Knowledge back link matches the others.

## 3. Real interactions verified

- **Admin fixture specs** (synthetic upstream; nothing touches a real database):
  - Filter and page through queues.
  - Compare product versions (`Pouch` → `Carton`).
  - Check rate precision (`125.0010`, `Request price`, `20.445 kg`).
  - Request corrections with and without a reason. The server error is shown, then the decision is confirmed and appears in the history.
  - Approve and then revoke verification through the dialog.
  - Reject a contact proposal through the dialog after first cancelling it with Escape.
  - Create, preview, submit and correct a Knowledge Hub article.
  - Each spec also checks for no horizontal overflow at 320, 360, 375, 390, 430 and 1440 px.
- **Demo, read-only:** the keyboard pass (section 5) opened and cancelled a real Reject dialog on the pending training application, and the application stayed pending.
- **Access** (`tmp/s71/roles-output.txt`):
  - Marketplace plus all five local roles pass in Chromium and WebKit.
  - Another owner’s Studio business is denied ("This business is unavailable"; API 404).
  - Anonymous Admin visits redirect to login on all 10 routes; the admin reaches all 10; `approved-owner`, `pending-owner` and `unverified-buyer` are rejected.

## 4. Responsive QA

`node tmp/s70/workspace-matrix.cjs` (results in `tmp/s71/responsive-matrix.json`):

- **Coverage:** 368 page checks at 320, 360, 375, 390, 430, 768, 1024 and 1440 px, in Chromium and iPhone-profile WebKit. That is 80 public Marketplace checks, 128 signed-in Studio checks and 160 signed-in Admin checks (dashboard, every queue, Knowledge Hub and an application detail).
- **Result:** 0 horizontal overflow, 0 broken images, 0 pages without exactly one h1, and 0 visible controls under 44 px.
- **Fixture details:** populated product, media, rate, verification and Knowledge detail pages are not in the demo data. They are covered by the Admin fixture specs’ overflow checks at six widths in both engines, and by the screenshots in `tmp/s71/fixtures/`.
- **Dialog:** sized `min(28rem, 100vw − 2rem)`; it was captured at iPhone width (`decision-dialog-webkit.png`).

## 5. Keyboard QA

`node tmp/s71/keyboard-pass.cjs` drives a real browser with key events only: Tab, Shift+Tab, Enter, Space and Escape. Nothing is confirmed or saved. Results are in `tmp/s71/keyboard/keyboard-pass.json`. **23 of 23 checks pass:**

- **Admin sign-in:** done by keyboard. The first Tab on the dashboard reaches "Skip to content"; the next 10 stops follow the sidebar in order, each with a visible focus ring; Shift+Tab moves backwards.
- **Application review:**
  - A queue row opens with Enter, and Tab reaches **Reject application**. Enter opens the dialog with focus on **Cancel**.
  - Tab and Shift+Tab never reach page content behind the modal; in Chromium, focus cycles between the dialog's buttons and the browser's own UI, which is native modal behaviour.
  - Escape closes the dialog, focus returns to **Reject application**, and the application stays pending.
- **Reduced motion:** the dialog has no animation.
- **Mobile WebKit:** Enter opens and closes the **Sections** menu.
- **Studio:**
  - **Add business** opens the form with focus on the first field. Shift+Tab reaches the close button, and closing returns focus to **Add business**.
  - In Contact methods, Enter on **Add Email** opens the private form with focus inside it, and **Cancel** closes it without saving.

The Admin suite also asserts the Escape and focus-return behaviour on a contact proposal (`admin-smoke.spec.ts`).

## 6. Screen reader

**Not performed.** NVDA and JAWS are not installed on this machine. Windows Narrator is present, but no audited session with spoken output was possible here. Accessible names, roles, dialog labelling and `aria-live` regions were checked through Playwright role queries and the keyboard pass only. That is not a screen-reader test, and none is claimed.

## 7. Regression

| Check                                                                                                                                   | Result                   |
| --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| TypeScript, ESLint and Prettier (Admin source and tests)                                                                                | Pass                     |
| Admin production build; web build from S70 (no web source changed in S71)                                                               | Pass                     |
| `pnpm exec playwright test` in `apps/admin` (7 specs, Chromium and iPhone WebKit)                                                       | 14/14 on the final build |
| `PLAYWRIGHT_UPSTREAM=api pnpm exec playwright test` in `apps/web` (accounts, auth, Marketplace, Studio media, review and change review) | 86/86                    |
| `PLAYWRIGHT_UPSTREAM=fixture pnpm exec playwright test` in `apps/web`                                                                   | 14 passed, 2 skipped     |
| `pnpm --filter @assam/api test:acceptance` (S60 cross-application plus Gate 3 contact; disposable database, cleanup verified)           | 4/4                      |
| Five-role login, cross-tenant denial and Admin authorization scripts                                                                    | Pass (section 3)         |
| Responsive matrix (368 checks) and keyboard pass (23 checks)                                                                            | Pass (sections 4 and 5)  |

**Fixture skips:** the two skipped tests are the trusted-ingress relay test, which runs only with an explicitly configured loopback relay fixture. It skips by design, as in earlier sessions.

**Test changes this sprint (none weakened):**

- The contact-reject and verification-revoke tests now confirm in the dialog. admin-smoke also asserts that Escape closes it and focus returns to the opener.
- Specs that probe the mobile Sections menu now wait for the dashboard heading first. That removes a race where the probe could run before the dashboard rendered.
- Fixture specs save screenshots.

**Data invariants** (read-only queries at the end of the sprint):

| Database                                       | Demo companies | Teas | Wholesale rates | Admin grants |
| ---------------------------------------------- | -------------: | ---: | --------------: | -----------: |
| `assam_tea_mandi` (main)                       |              8 |   24 |               0 |            0 |
| `assam_tea_mandi_s61b_29ee0b7e1d7d6dbf` (demo) |              8 |   24 |               0 |            1 |

There are still 19 migration directories and 4 consumed diagnostic reservations. The five demo accounts and the training-company states are unchanged: Hillpath is still pending, and the keyboard pass cancelled its dialog.

## 8. Performance

Signed-in Admin on the local production build (`node tmp/s71/admin-perf.cjs`, Chromium; KB transferred, ms). These are measurements; no Lighthouse scores are claimed.

| Page                 | View    |  JS | CSS | Total | DOM | LCP |   CLS |
| -------------------- | ------- | --: | --: | ----: | --: | --: | ----: |
| Dashboard            | desktop | 149 |  11 |   358 | 311 | 704 | 0.001 |
| Applications queue   | desktop | 150 |  11 |   355 | 283 | 192 |     0 |
| Application review   | desktop | 154 |  11 |   361 | 343 | 340 |     0 |
| Product review queue | desktop | 153 |  11 |   360 | 264 | 612 |     0 |
| Knowledge Hub        | desktop | 154 |  11 |   364 | 272 | 572 |     0 |
| Dashboard            | mobile  | 149 |  11 |   356 | 310 | 488 |     0 |
| Application review   | mobile  | 148 |  11 |   342 | 336 | 180 |     0 |

**Notes:**

- The decision dialog and protected preview add about 4 KB of JavaScript to review pages.
- The dashboard’s largest paint is its server-rendered workload counts.
- Marketplace and Studio figures from S70 (`tmp/s70/final/perf.txt`) still apply, because no web code changed in S71.

## 9. Screenshots

| Group                                                                                                                                                                                    | Path                |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| Admin with live demo data (desktop and mobile): dashboard, every queue, the application detail, company detail, Knowledge Hub (empty)                                                    | `tmp/s71/admin/`    |
| Populated synthetic fixtures (Chromium desktop and iPhone WebKit): product queue and detail, media detail, rate detail, verification detail, Knowledge list and article, decision dialog | `tmp/s71/fixtures/` |
| Keyboard pass: the dialog opened by keyboard, and the mobile Sections menu                                                                                                               | `tmp/s71/keyboard/` |
| Cross-application: Marketplace home and menu, buyer sign-in, buyer account, supplier profile                                                                                             | `tmp/s71/cross/`    |
| Studio and Marketplace from S70                                                                                                                                                          | `tmp/s70/final/`    |

## 10. Remaining defects and limitations

- `/companies/[id]` and `/knowledge/taxonomy` keep their earlier structure (PARTIAL).
- The media image-preview fallback has no image fixture yet. The current media fixture is a brochure.
- No real screen-reader pass (section 6).
- Admin has no recent-activity feed because no endpoint provides one.
- Full-page screenshots taken after scrolling can show sticky headers mid-page, and modal backdrops cover only the viewport; both are capture artefacts.
- **Environment note:** Docker Desktop had stopped during the session. It was restarted, and the project PostgreSQL container came back on 5433; port 5432 was not touched.

## 11. Codex

Codex was not called. On 2 December 2026 the previously reported quota reset (3 December, 22:28 IST) had not yet arrived, so no availability call was made. No review, image or code in this sprint came from Codex.

## 12. Commits

`bb09135` (Admin redesign, dialog and tests), and the documentation commit that adds this report. Nothing was pushed.

## 13. Owner review URLs (local)

Admin http://localhost:3101/login · Marketplace http://127.0.0.1:3100 · Studio http://127.0.0.1:3100/studio · Buyer account http://127.0.0.1:3100/account
