# S74 final visual acceptance

3 December 2026. Branch `s74/full-platform-ui-ux`. This report covers local UI/UX acceptance only. It is **not** a production launch readiness assessment. For what changed and why, see `docs/81_S74_FULL_PLATFORM_UI_UX_ROLLOUT.md`.

## 1. Route inventory

**Status key:**

- **COMPLETE:** on the premium system and checked at desktop and phone widths.
- **PARTIAL:** works and is on-brand, but was not recomposed in S73/S74.
- **BLOCKED:** cannot be judged with truthful local data.
- **UNSUPPORTED:** not a product route.

### Marketplace (`apps/web`)

| Route                                         | Status      | Notes                                                                                          |
| --------------------------------------------- | ----------- | ---------------------------------------------------------------------------------------------- |
| `/`                                           | COMPLETE    | S73 editorial homepage.                                                                        |
| `/companies`                                  | COMPLETE    | S74 editorial band. The empty-results state is also captured (`directory-empty`).              |
| `/companies/[companySlug]`                    | COMPLETE    | S73 supplier profile.                                                                          |
| `/teas`                                       | COMPLETE    | S74 editorial band. Card title styling fixed.                                                  |
| `/companies/[companySlug]/teas/[productSlug]` | COMPLETE    | S74: alt-text fix, de-duplicated specifications, "More from {supplier}".                       |
| `/categories/[slug]`                          | PARTIAL     | Existing photo header with real counts. Kept after review.                                     |
| `/regions/[slug]`                             | PARTIAL     | Existing photo header with real counts. Kept after review.                                     |
| `/rates`                                      | COMPLETE    | S74 editorial band and an empty state (the demo has 0 rates).                                  |
| `/rates/[id]`                                 | BLOCKED     | The demo has 0 approved rates. No rate is fabricated.                                          |
| `/learn`                                      | COMPLETE    | S74 editorial band. The filter form is hidden when nothing is published.                       |
| `/learn/[slug]`                               | BLOCKED     | The demo has 0 published articles. No article is fabricated.                                   |
| 404                                           | COMPLETE    | Branded not-found page.                                                                        |
| `/login`, `/register`, `/account/recovery`    | COMPLETE    | S65 split layout with licensed photography. Kept after review.                                 |
| `/account/reset-password`                     | PARTIAL     | Loads (HTTP 200). Needs a reset token, so it was not part of the visual sweep.                 |
| `/contact/continue/[intentId]`                | PARTIAL     | Needs a live contact intent. Covered functionally by the API-mode tests, not the visual sweep. |
| `/preview/[concept]`                          | UNSUPPORTED | Internal design-concept route, not product navigation.                                         |

### Buyer account

| Route                                           | Status   | Notes                                  |
| ----------------------------------------------- | -------- | -------------------------------------- |
| `/account`                                      | COMPLETE | S65 account design. Kept after review. |
| `/account/professional-profile`                 | COMPLETE |                                        |
| `/account/verify-email`                         | COMPLETE |                                        |
| `/account/verify-phone`                         | COMPLETE |                                        |
| `/studio` onboarding (buyer without a business) | COMPLETE |                                        |

### Manufacturer Studio

All Studio routes use the S74 plain titles.

| Route                             | Status   | Notes                      |
| --------------------------------- | -------- | -------------------------- |
| `/studio` (business list)         | COMPLETE |                            |
| `/studio/[id]/overview`           | COMPLETE | S73 company-led overview.  |
| `/studio/[id]` (business profile) | COMPLETE |                            |
| `/studio/[id]/specializations`    | COMPLETE |                            |
| `/studio/[id]/contacts`           | COMPLETE |                            |
| `/studio/[id]/revision`           | COMPLETE | S74 "Currently live" rail. |
| `/studio/[id]/teas`               | COMPLETE | S73 workbench and editor.  |
| `/studio/[id]/media`              | COMPLETE |                            |
| `/studio/[id]/rates`              | COMPLETE |                            |
| `/studio/[id]/evidence`           | COMPLETE | S74 three numbered steps.  |

### Admin (`apps/admin`)

| Route                                       | Status   | Notes                                           |
| ------------------------------------------- | -------- | ----------------------------------------------- |
| `/dashboard`                                | COMPLETE | S73 workload band.                              |
| `/applications`                             | COMPLETE |                                                 |
| `/applications/[id]`                        | COMPLETE | S74 case layout.                                |
| `/changes/[kind]/...` (profile and contact) | COMPLETE | S74 case layout.                                |
| `/product-reviews/...`                      | COMPLETE | S73 case layout.                                |
| `/media-reviews/...`                        | COMPLETE | S74 case layout.                                |
| `/rate-reviews/...`                         | COMPLETE | S74 case layout.                                |
| `/verifications/...`                        | COMPLETE | S74 case layout.                                |
| `/companies`, `/companies/[id]`             | COMPLETE | S74. Was PARTIAL in S71.                        |
| `/knowledge`, `/knowledge/new`              | COMPLETE |                                                 |
| `/knowledge` taxonomy                       | COMPLETE | S74. Was PARTIAL in S71.                        |
| `/login`, `/unauthorized`                   | PARTIAL  | Existing S70 design. Not part of the S74 sweep. |

**Totals for product routes:**

- The sweep captured 43 views per viewport, including the 404 page, the empty directory and the PARTIAL category and region landings.
- PARTIAL: 6 rows above, all working and on-brand.
- BLOCKED: 2, because truthful demo data does not exist.
- UNSUPPORTED: 1.

## 2. Screenshot index

The sweep harness is `tmp/s74/sweep.cjs` (desktop 1440 px, mobile 390 px, full page). Results are in `tmp/s74/visual-acceptance/sweep-{desktop,mobile}-{marketplace,buyer,studio,admin}.json`.

| Folder                                     | Captures                       |
| ------------------------------------------ | ------------------------------ |
| `tmp/s74/visual-acceptance/marketplace/`   | 14 routes × desktop and mobile |
| `tmp/s74/visual-acceptance/buyer-account/` | 5 × 2                          |
| `tmp/s74/visual-acceptance/studio/`        | 10 × 2                         |
| `tmp/s74/visual-acceptance/admin/`         | 14 × 2                         |

Files are named `<route>-desktop.png` and `<route>-mobile.png`.

**Supporting captures:**

- `tmp/s73/visual-review/before/` and `after/`: S73 reference screens, including populated states that use labelled synthetic test fixtures.
- `tmp/s73/work/frames/`: viewport frames used to review phone compositions (for example `teas-390-*.png`).

**Sweep result:** 86 captures, with 0 horizontal overflow, 0 pages missing a single `h1` and 0 broken images.

## 3. Tests

All runs were against the S74 code (commits `e18f2db` and `e08663b`).

| Suite                                           | Result                                                                                                                                                                                                                                                                           |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Web, API-mode (Chromium and iPhone WebKit)      | Pass. The first full run had 4 failures in `accounts.spec.ts`, all asserting the old Studio slogan headings. The assertions were updated to the new titles with exact matching, not weakened, and `accounts.spec.ts` then passed 48/48. Every other spec passed in the full run. |
| Web, fixture upstream                           | 16 passed, 2 skipped (the trusted-ingress cases, skipped by design)                                                                                                                                                                                                              |
| Admin Playwright                                | 16/16                                                                                                                                                                                                                                                                            |
| S60 acceptance and Gate 3 (disposable database) | 4/4. Disposable-database cleanup verified.                                                                                                                                                                                                                                       |
| Prettier and ESLint                             | Clean, apart from one warning in `navigation.tsx` that predates S74                                                                                                                                                                                                              |
| Production builds (web and Admin)               | Pass                                                                                                                                                                                                                                                                             |

No test was deleted, skipped or loosened to make the UI pass.

## 4. Accessibility

**Checked in S74:**

- Each swept page has exactly one `h1`.
- Breadcrumbs use `nav aria-label="Breadcrumb"`.
- The editorial bands keep a real `h1`, with `aria-labelledby` on the results section.
- The tea artwork alt text is fixed.
- Admin forms keep their labels, the required reason and the confirmation checkbox.
- Destructive Admin actions still use the native confirmation dialog, which handles Escape and returns focus.

**Carried forward from S71:**

- The 23-step keyboard pass.
- The 8-width target-size matrix, with 0 small targets.

These were not repeated route by route in S74. The S74 changes are layout and composition; they changed no interactive control.

**Not done:** no real screen-reader pass. NVDA and JAWS are not installed on this machine.

## 5. Performance

Measured on local production builds through the demo stack. Each figure is a single run, not a Lighthouse score; Lighthouse was not run. Output files: `tmp/s74/perf-marketplace.txt` and `tmp/s74/perf-admin.txt`.

### Marketplace

| Route            | Desktop LCP (ms) | Mobile LCP (ms) | Worst CLS | Mobile transfer (KB) |
| ---------------- | ---------------- | --------------- | --------- | -------------------- |
| `/`              | 544              | 700             | 0.023     | 1259                 |
| `/companies`     | 624              | 624             | 0         | 793                  |
| Supplier profile | 336              | 200             | 0.001     | 567                  |
| `/teas`          | 548              | 676             | 0         | 934                  |
| Tea detail       | 532              | 392             | 0.002     | 561                  |
| `/rates`         | 676              | 544             | 0.019     | 579                  |
| `/studio`        | 132              | 148             | 0         | 419                  |

- **Interaction (Pixel 7 emulation, 4× CPU throttle):**
  - The directory filter took 4073 ms from click to settled (S73: 3514 ms).
  - The `/teas` load took 917 ms (S73: 1173 ms).
- **Directory filter:** the S74 band adds a decorative background image to the directory. Its route LCP is unchanged at 624 ms. The filter difference comes from a single throttled run and is not proven to be a regression. It is listed in section 7.

### Admin

| Route                | Desktop LCP (ms) | Mobile LCP (ms) | CLS     |
| -------------------- | ---------------- | --------------- | ------- |
| `/dashboard`         | 832              | 76              | ≤ 0.009 |
| `/applications`      | 304              | 176             | 0       |
| `/applications/[id]` | 204              | 176             | ≤ 0.003 |
| `/product-reviews`   | 552              | 512             | 0       |
| `/knowledge`         | 612              | 396             | 0       |

## 6. Bugs fixed in S74

1. **Tea artwork alt text:** the regex `/s+/g` removed every letter "s". It is now `/\s+/g`.
2. **Catalog card titles:** unstyled on `/teas`, because they render as `h2` and the rule matched only `h3`.
3. **Tea specifications:** repeated the key facts.
4. **CSS class collision:** `.related` in `detail.module.css` is now `.relatedTeas`.
5. **Knowledge Hub:** showed a dead filter form when no article was published.
6. **Studio business list:** the subheading duplicated the H1.
7. **Studio evidence page:** cut off by an outer card and a `max-width`.
8. **Admin manufacturer detail and taxonomy:** were PARTIAL; both are recomposed.

## 7. Open limitations

- **Codex executed no tasks.** The ChatGPT account rejected every model tried. All S74 work was done by Claude. A Codex review of this branch is still outstanding (see doc 81, section 1).
- **Design skills:** several requested skills are not installed and were not used. See doc 81, section 1.
- **BLOCKED:** `/rates/[id]` and `/learn/[slug]` have no truthful demo data to judge.
- **PARTIAL:**
  - category and region landings;
  - reset password;
  - contact continuation;
  - Admin login and unauthorized pages.
- **Not repeated or not done in S74:**
  - no screen-reader pass;
  - Lighthouse not run;
  - the keyboard and target-size matrices were not re-run route by route.
- **Directory filter interaction:** 4.1 s under heavy throttling. This should be profiled before launch.
- **Visual direction:** owner review of the S73/S74 previews is still required before it is called approved (AGENTS.md).

## 8. Commits

All are local on `s74/full-platform-ui-ux`. Nothing has been pushed.

| Commit        | Contents                                                             |
| ------------- | -------------------------------------------------------------------- |
| `e18f2db`     | Marketplace editorial bands and the Studio workspace rollout         |
| `e08663b`     | Admin case layout on every review detail; manufacturers and taxonomy |
| (this commit) | Docs 81 and 82, and the phase tracker                                |

## 9. Readiness

- **UI/UX, locally:** every supported product route is either on the premium system or deliberately kept after review. The exceptions are two BLOCKED detail routes that need real published content.
- **Launch:** the platform is **not** launch-ready. These items remain outside S74 scope:
  - live email and SMS provider acceptance;
  - Cloudinary and scanner provider acceptance;
  - staging deployment;
  - a screen-reader pass;
  - owner visual approval.
