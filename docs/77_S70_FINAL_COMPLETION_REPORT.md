# S70 final completion report

2 December 2026. Branch `s70/baseline`. Local development only: no deployment, VPS, DNS, provider calls, live SMS or email, schema changes or main-database writes.

## 1. Implemented

### Manufacturer Studio

| Area                 | What changed                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Status            |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| Your businesses (A1) | Returning manufacturers see one card per owned business. Each card shows: the uploaded logo or an honest initials fallback marked "No logo uploaded yet"; city, region and role; business types from the classification API; and **separate** publication and business-verification badges. It also shows tea and live-contact counts, a next step derived from real API data, **Manage business**, and **View public profile** when approved. **Add business** is secondary, and the create form stays hidden until requested. First-time manufacturers get a three-step onboarding explanation and a **Create business** action. The form groups Business identity and Location, validates inline (`aria-invalid`, per-field messages, focus on the first error) and shows a created state. Nothing is created automatically; ownership still comes from the explicit POST. | COMPLETE          |
| Tea editor (A2)      | Section links with completion ticks, contextual help per section, and Required tags (`aria-hidden`, so accessible names are unchanged). A persistent saved/unsaved indicator, a **private card preview** built only from local inputs (an existing product photo uses the owner-only media route), and a sticky **Save tea draft** bar on phones. Save, submit, review locks and API calls are unchanged.                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | COMPLETE          |
| Contact methods (A3) | Verified, not rebuilt. The open/close workflow was exercised and saved destinations stay hidden (harness check `destinationsHidden: true`). Saved, pending and rejected states remain covered by the API-mode specs and S60.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | VERIFIED          |
| Wholesale rates (A3) | Verified with a new fixture-only spec covering five synthetic rates. Fixed observed defects: neutral status chips (now toned by status), "2 tonne" (now "2 tonnes"), and desktop quantity fields sitting below the price field.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | VERIFIED, 3 FIXES |

### Admin

| Area               | What changed                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Status                                                               |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Review queues (B1) | One shared system for applications, profile and contact changes, products, media, rates, verifications and manufacturers. It has: a header with the live total; a labelled GET filter bar that keeps **Apply filters** (or **Search**) and a Clear link; and a semantic table that becomes cards below 56 rem. Status chips use readable labels. Dates come from the API, or "Not recorded" when absent. Empty states and a page-of-total pager complete it. Only existing filters and pagination are exposed.    | COMPLETE                                                             |
| Review detail (B2) | Application and change reviews have a record header (back link, identity, status chip, summary facts) and grouped panels for profile, channels and evidence. A separate **Decision** panel has distinct approve, secondary and destructive actions, followed by a status timeline of history. The before/after comparison is retained. Enum values are shown as labels. Decision fields, values and approval conditions are unchanged. Product, media, rate and verification details keep their previous layouts. | COMPLETE for applications and changes; PARTIAL for the other details |
| Dashboard (B3)     | Queues with pending items are listed first by review priority (applications, verification, changes, teas, media, rates, articles), with a one-line reason. Clear queues collapse into compact links, and queues that could not be counted are listed separately. No invented metrics, charts or activity.                                                                                                                                                                                                         | COMPLETE                                                             |

### Marketplace

| Area           | What changed                                                                                                                                                                                                         | Status   |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| Directory (C1) | Each row adds the supplier excerpt (two lines), uses filled chips for tea types and outlined chips for processing, and shows "No teas yet" instead of "0 teas". Filters, sorting and the table/card layout are kept. | COMPLETE |
| Profile (C2)   | Fact strips use two columns on phones (previously four stacked rows). Demo disclosures, non-contactable state and media honesty are unchanged.                                                                       | COMPLETE |
| Homepage (C3)  | Reviewed at desktop and mobile. The only change: a category tile with no listings says "No listings yet" instead of "0 teas". No sections were added.                                                                | REVIEWED |

## 2. Remaining limitations

- Product, media, rate and verification **detail** pages in Admin keep their earlier layouts; only their queues were redesigned.
- The Knowledge Hub Admin list was not redesigned.
- Admin has no recent-activity feed because no endpoint provides one.
- Demo rates and articles stay fixture-only by design. The populated rate view is evidenced by the fixture spec, not the demo.
- Mobile WebKit draws native grey select controls in Admin filters.
- Screen-reader QA with real assistive technology has not been done.
- Full-page screenshots taken after scrolling can show the sticky header mid-page; this is a capture artefact, not a layout defect.

## 3. Screenshots

All are in `tmp/s70/final/` (local, not committed).

| Group            | Files                                                                                                                                                                                                                                                                                                                          |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Studio           | `studio/businesses-empty-*`, `businesses-returning-*`, `businesses-returning-add-*`, `business-create-*`, `business-create-errors-*`, `tea-editor-*`, `tea-preview-desktop`, `tea-editor-sticky-mobile`, `contacts-*`, `contacts-open-*`, `rates-empty-*`, `rates-populated-{chromium,iphone-webkit}`, `media-*`, `overview-*` |
| Admin            | `admin/dashboard-*`, `applications-*`, `applications-approved-*`, `application-detail-*`, `changes-*` (empty queue), `companies-*`, `company-detail-*`, and the product, media, rate, verification and knowledge queues                                                                                                        |
| Marketplace      | `marketplace/home-*`, `companies-*`, `profile-*`, `teas-*`, `tea-detail-*`                                                                                                                                                                                                                                                     |
| Before           | `before/approved-businesses-*`, `before/admin/*`, `before/marketplace/*`                                                                                                                                                                                                                                                       |
| Admin comparison | `tmp/s70/acceptance/admin-revision-comparison-{chromium,webkit}.png` (Admin fixture)                                                                                                                                                                                                                                           |

## 4. Tests

| Command                                                                                                                                                | Result           |
| ------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------- |
| `pnpm exec tsc --noEmit`, `eslint`, `prettier --check` (web and admin)                                                                                 | Pass             |
| `pnpm --filter @assam/web build`, `pnpm build` in `apps/admin`                                                                                         | Pass             |
| `PLAYWRIGHT_UPSTREAM=api pnpm exec playwright test` (accounts, auth-s2, marketplace, Studio media, review and change review; rerun on the final build) | 86/86            |
| `PLAYWRIGHT_UPSTREAM=fixture pnpm exec playwright test` (7 fixture specs)                                                                              | 12/12            |
| New `test/studio-rates-visual.spec.ts` (fixture)                                                                                                       | 2/2              |
| `pnpm --filter @assam/api test:acceptance` (S60 plus Gate 3, disposable DB)                                                                            | 4/4              |
| `pnpm exec playwright test` in `apps/admin`                                                                                                            | 14/14            |
| Responsive matrix (368 checks), role isolation, Admin authorization                                                                                    | Pass (section 5) |

**Test changes:**

- S60 now clicks **Create business** before filling the form.
- The guest Studio test now asserts that no create controls exist for guests; it previously asserted a disabled button.
- No assertion was weakened or removed.

## 5. Responsive and access checks

**Width matrix** (`node tmp/s70/workspace-matrix.cjs`; results in `tmp/s70/final/responsive-matrix.json`):

- **Coverage:** 368 page checks at 320, 360, 375, 390, 430, 768, 1024 and 1440 px, in Chromium and iPhone-profile WebKit.
- **Pages:** guest Marketplace (home, directory, profile, catalog, tea detail); signed-in Studio (business list, overview, profile, teas, media, rates, evidence, contacts); signed-in Admin (dashboard, all queues, Knowledge Hub, an application detail).
- **Result:** 0 horizontal overflow, 0 broken images, 0 pages without exactly one h1, and 0 visible controls under 44 px.

**Access checks:**

| Script                        | Result                                                                                                      |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `tmp/s61b/manual-access.cjs`  | Marketplace plus all five local roles pass in both engines                                                  |
| `tmp/s61b/cross-tenant.cjs`   | Another owner’s business is denied ("This business is unavailable"; API 404)                                |
| `tmp/s61b/admin-coverage.cjs` | All 9 Admin areas load for the admin; `approved-owner`, `pending-owner` and `unverified-buyer` are rejected |

**Interaction:**

- The contact card opened and closed, and no saved destination text appeared.
- The tea editor preview updated from local input.
- The business form focused the first invalid field.
- The rate editor Tab order moves from **Minimum quantity** to **Unit**, and the two fields share a baseline.

Manual keyboard-only and screen-reader passes were not done.

## 6. Performance

Measured with `node tmp/s70/perf.cjs` against the local production build (Chromium; resource-timing transfer sizes in KB; times in ms). These are measurements, not Lighthouse scores; Lighthouse is not installed.

| Page                  | View    |  JS | Images | Total | Images (lazy) | DOM | LCP |   CLS |
| --------------------- | ------- | --: | -----: | ----: | ------------- | --: | --: | ----: |
| Home                  | desktop | 152 |   1472 |  1906 | 24 (22)       | 527 | 724 |     0 |
| Home                  | mobile  | 152 |   1334 |  1751 | 24 (22)       | 526 | 652 |     0 |
| Directory             | desktop | 150 |    442 |   890 | 10 (9)        | 510 | 468 |     0 |
| Directory             | mobile  | 150 |    118 |   544 | 10 (9)        | 510 | 688 |     0 |
| Supplier profile      | desktop | 168 |    463 |   889 | 9 (8)         | 338 | 260 | 0.001 |
| Tea catalog (24 teas) | desktop | 150 |    560 |  1024 | 42 (41)       | 784 | 628 |     0 |
| Tea catalog (24 teas) | mobile  | 150 |    236 |   666 | 42 (41)       | 784 | 556 |     0 |
| Tea detail            | mobile  | 168 |    118 |   528 | 5 (4)         | 289 | 384 |     0 |
| Rates                 | desktop | 150 |    436 |   833 | 2 (1)         | 199 | 540 | 0.057 |
| Studio entry          | mobile  | 207 |      0 |   419 | 3 (0)         | 127 | 112 |     0 |

**Observations:**

- CLS stays at or below 0.057; the session 2 fix holds.
- Home is the heaviest page because of its licensed photography (about 1.3–1.5 MB). Nearly all images below the fold are lazy.
- Under 4× CPU throttling on a Pixel 7 profile:
  - a directory filter click took **4.9 s** to settle, because it is a full server-rendered navigation;
  - `/teas` took **2.9 s** to load.
- Client-side filtering or streaming would be the next optimisation; it was not attempted in this sprint.
- The 24-tea catalog renders 784 DOM nodes with no measured shift.

## 7. Database safety

- No migration was added or run.
- Demo pages were captured read-only. The business-form validation screenshot submits an empty form, which is blocked client-side, so no record is created.
- The tea editor screenshot types into the form without saving.
- The rate fixture serves synthetic data from an in-test HTTP server and writes nothing.
- S60 used its disposable database, and cleanup was verified.
- Port 5432 and the diagnostic reservations were not touched.

**Verified at the end of the sprint:**

| Database                                       | Demo companies | Teas | Wholesale rates |
| ---------------------------------------------- | -------------: | ---: | --------------: |
| `assam_tea_mandi` (main)                       |              8 |   24 |               0 |
| `assam_tea_mandi_s61b_29ee0b7e1d7d6dbf` (demo) |              8 |   24 |               0 |

There are still 19 migration directories and 4 `tmp/*.attempt` diagnostic reservations.

## 8. Codex

Codex was not called. The reported quota resets on 3 December 2026 at 22:28 IST, and no image-generation tool was available. All implementation, screenshots and review in this sprint were done by Claude. The queued Codex tasks from doc 75 still apply.

## 9. Checkpoint commits

`c7c42c5`, `974e166` (session 4), `128e122` (A1), `f96b887` (A2), `b3bd85a` (B), `d2d0bf4` (C + A3), and the documentation commit that adds this report. Nothing was pushed.

## 10. Local URLs

Marketplace http://127.0.0.1:3100 · Studio http://127.0.0.1:3100/studio · Admin http://localhost:3101/login · API http://127.0.0.1:4100
