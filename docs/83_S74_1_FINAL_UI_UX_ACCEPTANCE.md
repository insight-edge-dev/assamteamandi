# S74.1 final UI/UX acceptance

3 December 2026. Branch `s74/full-platform-ui-ux`, continuing from `584b822` (S74).

Scope:

- local UI/UX completion and verification;
- no deployment, push, DNS, provider calls or schema changes;
- no changes to demo data or identities.

This report does **not** declare the visual direction owner-approved. The owner approval pack is in section 11.

## 1. Supported-route completion matrix

Status key:

- **COMPLETE:** on the final design system and checked at desktop, phone and the 8-width matrix.
- **COMPLETE (fixture):** same, checked with labelled synthetic records, because truthful demo data does not exist.
- **UNSUPPORTED:** not a product route.

### Marketplace (editorial)

| Route                                          | Status             | Notes                                                                                         |
| ---------------------------------------------- | ------------------ | --------------------------------------------------------------------------------------------- |
| `/`                                            | COMPLETE           | S73                                                                                           |
| `/companies`                                   | COMPLETE           | S74 band; empty-results state captured                                                        |
| `/companies/[slug]`                            | COMPLETE           | S73                                                                                           |
| `/teas`                                        | COMPLETE           | S74 band                                                                                      |
| Tea detail                                     | COMPLETE           | S74                                                                                           |
| `/categories/[slug]`                           | COMPLETE           | **S74.1**: editorial band, counts ledger, sibling types                                       |
| `/regions/[slug]`                              | COMPLETE           | **S74.1**: editorial band, counts ledger, sibling regions                                     |
| `/rates`                                       | COMPLETE           | S74; populated and empty states captured with fixtures                                        |
| `/rates/[id]`                                  | COMPLETE (fixture) | **S74.1**: populated, error and not-current states                                            |
| `/learn`                                       | COMPLETE           | S74; populated and empty states captured with fixtures                                        |
| `/learn/[slug]`                                | COMPLETE (fixture) | **S74.1**: article facts rail; restricted article returns a 404 with Knowledge Hub navigation |
| `/login`, `/register`                          | COMPLETE           | S65 split layout                                                                              |
| `/account/recovery`, `/account/reset-password` | COMPLETE           | **S74.1**: recovery-specific side panel and phone note                                        |
| `/contact/continue/[intentId]`                 | COMPLETE (fixture) | Populated "ready to contact" state captured; the unavailable state was captured live          |
| 404                                            | COMPLETE           |                                                                                               |
| `/preview/[concept]`                           | UNSUPPORTED        | Internal concept route                                                                        |

### Buyer account

| Route                           | Status   |
| ------------------------------- | -------- |
| `/account`                      | COMPLETE |
| `/account/professional-profile` | COMPLETE |
| `/account/verify-email`         | COMPLETE |
| `/account/verify-phone`         | COMPLETE |
| `/studio` onboarding            | COMPLETE |

### Manufacturer Studio (operational)

| Route                     | Status   | Notes                                                 |
| ------------------------- | -------- | ----------------------------------------------------- |
| Business list             | COMPLETE |                                                       |
| Overview                  | COMPLETE | **S74.1**: empty areas collapse to one line on phones |
| Business profile          | COMPLETE |                                                       |
| Specializations           | COMPLETE |                                                       |
| Contacts                  | COMPLETE |                                                       |
| Profile changes           | COMPLETE |                                                       |
| Tea catalog and editor    | COMPLETE |                                                       |
| Media                     | COMPLETE |                                                       |
| Rates                     | COMPLETE |                                                       |
| Evidence and verification | COMPLETE |                                                       |

### Admin (enterprise)

| Route                                | Status   | Notes                              |
| ------------------------------------ | -------- | ---------------------------------- |
| `/login`                             | COMPLETE | **S74.1**: shared operations frame |
| `/unauthorized`                      | COMPLETE | **S74.1**: shared operations frame |
| Dashboard                            | COMPLETE |                                    |
| Applications and detail              | COMPLETE |                                    |
| Profile and contact changes          | COMPLETE |                                    |
| Product, media and rate reviews      | COMPLETE |                                    |
| Verifications                        | COMPLETE |                                    |
| Manufacturers and detail             | COMPLETE |                                    |
| Knowledge Hub, new article, taxonomy | COMPLETE |                                    |

Nothing remains PARTIAL or BLOCKED. The two S74 BLOCKED routes depended only on data, not on implementation, and now render correctly with synthetic records.

## 2. Remaining-route changes

**Tea-type and region landings** (`components/discovery-landing.tsx` and `.module.css`):

- **Before:** the boxed banner made region pages very long on phones, because the river schematic filled a full screen.
- **Now:** they use the shared full-bleed `EditorialBand`:
  - kicker "Tea type" or "Region";
  - a licensed photograph used as texture;
  - a ledger of real counts, linking to the filtered directory and catalog;
  - a horizontally scrolling row of sibling types or regions, with `aria-current` on the current one.
- The breadcrumb for regions now goes to Companies (the old Regions crumb pointed at `/regions/assam`).
- The teas grid caps at 4 columns, so 8 teas fill two rows instead of leaving an orphan card.

**Recovery and reset password** (`account-shell.tsx`):

- `AccountShell` takes a `panel` prop. Recovery pages explain recovery: the same response whether or not the account exists, use the emailed link, and the profile is unchanged.
- Before this, they showed the contact-rules panel, which was off-topic. The phone note follows the same panel.
- The reset intro no longer repeats the link instruction that the form already gives.

**Contact continuation:** reviewed with a synthetic populated fixture.

- It already showed the selection summary, eligibility checklist, privacy statement and explicit Confirm WhatsApp step.
- No WhatsApp link exists before confirmation (asserted).
- No change was needed.

**Admin login and unauthorized** (new `components/auth-frame.tsx`):

- Both screens share one split frame.
- **Left panel:** the operations console and a ruled list of the four review duties (publication, verification, catalog, Knowledge Hub). It replaces the "A careful eye on every listing." slogan and makes no volume or speed claims.
- **Unauthorized** is no longer bare text. It explains that a marketplace account does not grant Admin access, says what to do, and offers sign-in and marketplace actions.
- **Phones:** grid rows are `auto 1fr`, so the brand bar no longer takes half the screen.
- Test-asserted strings are unchanged.

**Rate detail:**

- The supplier line no longer reads "Dibrugarh, Dibrugarh" when the city and region share a name.
- A rate that is not current gets its own 404: "This rate isn't current", with View current rates.

**Article detail:**

- A sticky "About this article" rail shows category, published date, last reviewed date and sources cited.
- Related articles move into the rail. This fills the empty right ~45% of the desktop page with useful information.
- Unpublished or archived articles get a Knowledge Hub-specific 404.

## 3. Screenshot evidence

All screenshots are under `tmp/s74-1/final-screenshots/`.

| Folder           | Contents                                                                                                                                                                         |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `marketplace/`   | 17 routes × desktop and mobile, including category-green, region-dibrugarh and reset-password                                                                                    |
| `buyer-account/` | 5 × 2                                                                                                                                                                            |
| `studio/`        | 10 × 2                                                                                                                                                                           |
| `admin/`         | 16 × 2, including admin-login and unauthorized                                                                                                                                   |
| `fixture/`       | synthetic states × desktop and mobile: rate-detail, rate-error, article-detail, article-restricted, contact-continue, rates-populated, rates-empty, learn-populated, learn-empty |
| `approval-pack/` | the 12-image owner pack (section 11)                                                                                                                                             |

Sweep result: 48 routes × 2 viewports, with 0 overflow, 0 pages missing a single `h1` and 0 broken images (`sweep-desktop.json`, `sweep-mobile.json`).

Keyboard evidence is in `tmp/s74-1/keyboard/`.

The synthetic fixtures come from `apps/web/test/s741-visual.spec.ts`. Every record is named "Synthetic…" or "fixture" and is served from an isolated upstream on the test port. No database is touched.

## 4. Visual-quality review and fixes

I reviewed rendered screenshots, not just test results, for all four areas.

| Area                    | Observation                                                                                    | Action                                                                                                                                      |
| ----------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Region landing, phone   | The river schematic filled a whole screen before any content                                   | Replaced by the band, ledger and sibling row                                                                                                |
| Region band, phone      | The lede was clipped ("from As…"), because the sibling row widened the grid track              | `grid-template-columns: minmax(0, 1fr)` in `EditorialBand`                                                                                  |
| Region kicker           | "Assam district" was wrong for the "Assam" and "India" regions                                 | Changed to "Region"                                                                                                                         |
| Category teas           | 6 teas in a 5-column grid left an orphan                                                       | 8 teas, maximum 4 columns                                                                                                                   |
| Rate detail             | Duplicate city and region                                                                      | De-duplicated                                                                                                                               |
| Article detail, desktop | ~45% of the width empty                                                                        | Facts rail                                                                                                                                  |
| Restricted article      | Generic "listing" 404 linking to companies and teas                                            | Article-specific 404                                                                                                                        |
| Recovery pages          | Side panel about supplier contact                                                              | Recovery panel                                                                                                                              |
| Admin login, phone      | Brand bar took half the viewport                                                               | Row sizing fixed                                                                                                                            |
| Admin unauthorized      | Bare text, no brand                                                                            | Shared frame                                                                                                                                |
| Studio overview, phone  | 4 areas × 4 zero counts (16 zeros)                                                             | Empty areas collapse to "None yet"; the page is about 11% shorter (3534 px vs 3956 px at 390 px)                                            |
| Approval pack           | The phone tea-editor capture is an element screenshot, so sticky bars appear stamped mid-image | Capture artifact, not an app defect. The pack uses the phone Studio overview instead. The sticky save bar is verified by the keyboard pass. |

**Reviewed and kept:**

- the Admin review case on phones (comparison, then facts, then the decision; long but in review order);
- the Studio evidence steps;
- the catalog band;
- the populated Studio overview;
- the directory.

No decorative motion was added.

## 5. Accessibility

**Responsive matrix** (`tmp/s74-1/matrix.cjs`, results in `tmp/s74-1/responsive-matrix.json` and `matrix.txt`):

- 640 checks: 8 widths (320, 360, 375, 390, 430, 768, 1024, 1440) × Chromium and iPhone WebKit × 40 routes across public, Studio and Admin, including the Admin guest screens.
- 0 horizontal overflow, 0 pages missing a single `h1`, 0 broken images.
- **New check:** 0 clipped text. This catches content cut off inside `overflow: hidden` containers, which is how the region-band bug escaped the S74 sweep.
- **Small targets: 4 unique** (all at least 40 px tall, against the 44 px target):
  - "Tezpur Tea Supply" link on the homepage, 41 px;
  - the three Studio editor section links, 40 px.
    These are carried forward and listed in section 9.

**Colour contrast** (`tmp/s74-1/contrast.cjs`, computed WCAG ratios):

- 78 pages (1440 and 390 px), 5,183 text elements on solid backgrounds.
- 377 elements over photographs were skipped. Those are covered by the bands' dark gradient, but a computed check cannot see it.
- 2 failures, both fixed: the clay kickers on Admin login and unauthorized (4.12:1 at 12 px) now use copper-ink.
- The first contrast attempt inside the matrix was invalid: a lost backslash broke its colour parser. It was caught by a coverage sanity check and replaced by this sweep.

**Keyboard** (`tmp/s74-1/keyboard-pass.cjs`; real Tab, Shift+Tab, Enter and Escape key events; nothing submitted):

- Skip link reaches and focuses main.
- Header search accepts typing and submits on Enter.
- The catalog quick filter is applied with Enter and exposed with `aria-current`.
- Landing sibling navigation is reachable with a visible focus ring.
- Empty recovery and Admin login submits keep focus on the invalid email field (native validation).
- The Marketplace mobile Menu and the Admin Sections menu open and close with Enter.
- Admin keyboard sign-in.
- Dashboard Tab order, with visible rings on all and Shift+Tab reversal.
- The reject dialog opens on Enter and focus starts on Cancel. Tab and Shift+Tab never reach the page behind it. Escape closes it, focus returns to Reject, and nothing is submitted.
- Reduced motion: the dialog has no animation.
- Studio: the new-business form opens with focus inside it.
- The contact form opens and cancels.
- The tea editor's Save tea draft is reachable and in view on its sticky bar.

**Bug found and fixed:**

- Closing the new-business form left focus on `<body>`. Focus was returned inside a `requestAnimationFrame` before the button had re-mounted; the code was unchanged since S70, so the S71 pass was timing luck.
- It now returns focus in an effect after commit (`studio-start.tsx`).

Final keyboard result on the final build: 38/38 pass.

**Reduced motion:** motion is opt-in under `prefers-reduced-motion: no-preference` in both apps. The new sibling chips use a colour transition only.

**Screen-reader semantics:**

- landmarks; one `h1` per page;
- breadcrumb `nav`s; `aria-current` on navigation, filters and siblings;
- `aria-labelledby` sections; labelled forms;
- status and alert roles;
- the native modal dialog;
- `sr-only` completion text on checklists.

**No real NVDA or JAWS test was performed;** neither is installed.

## 6. Performance

All measurements are local production builds through the demo stack, using the available browser tools. Lighthouse was not run.

**Directory filter investigation** (`tmp/s74-1/filter-profile.cjs`; Pixel 7 emulation, 4× CPU, 7 runs each):

| Median                            | Before (S74)                 | After (S74.1)              |
| --------------------------------- | ---------------------------- | -------------------------- |
| Click to UI settled               | 2,987 ms (range 1,753–3,485) | 1,318 ms (range 904–3,066) |
| Click to URL change               | 2,533 ms                     | 1,068 ms                   |
| Long tasks in the interaction     | 994 ms (4 tasks)             | 337 ms (2 tasks)           |
| Server wait for the filtered page | 24 ms                        | 5 ms                       |

**Diagnosis:**

- **Backend or network:** not the cause. The server answers in 5–40 ms.
- **Filtering logic:** not the cause. Filtering happens server-side.
- **Images:** not the cause. Image requests after the click are cached or lazy.
- **Cause:** under CPU throttle, Next.js `Link` prefetching fired about 13 dynamic RSC renders around the click (every filter chip, the sort options, supplier rows and home). Parsing those payloads competed with the real navigation on the main thread.

**Fix:**

- `prefetch={false}` on the 11 same-page filter, sort, applied-filter and pager links in `ds/discovery.tsx`.
- Supplier and tea destinations keep prefetching.
- The comparable median improved by 56%.
- The S73 3.5 s versus S74 4.1 s difference was within run-to-run variance (single runs ranged 1.75–3.66 s), not a regression.

**Page metrics** (`tmp/s74-1/perf-marketplace*.txt`, `perf-admin.txt`):

| Area        | LCP                        | CLS     |
| ----------- | -------------------------- | ------- |
| Marketplace | 88–684 ms across both runs | ≤ 0.023 |
| Admin       | 44–548 ms                  | ≤ 0.003 |

- `/teas` desktop measured 1,184 ms in one run and 572 ms on repeat. The first run's DCL was also slow, so it was a run spike.
- The perf harness's single-run "filter click to settled" swings from 1,333 to 3,330 ms between consecutive runs. The 7-run medians above are the reliable figure.

## 7. Regression results

**Intermediate run** (the build before the last two fixes), kept for transparency:

| Check        | Result                                                                                              |
| ------------ | --------------------------------------------------------------------------------------------------- |
| Typecheck    | pass                                                                                                |
| API unit     | 100/100                                                                                             |
| Admin        | 16 passed, 2 skipped                                                                                |
| Web fixture  | 17 passed, 3 skipped (the new S74.1 spec runs on Chromium only, by design)                          |
| Web API-mode | 85 passed, 1 failed: a 90 s timeout in the slowest WebKit 1440 px screenshot loop, not an assertion |

**Integration:**

- The first run had 21 failures, all in `auth.integration-spec.ts` setup. That suite then passed 22/22 on its own.
- The next full run had 5 failures in `rates.integration-spec.ts`: 5 s hook timeouts while I ran browser sweeps in parallel (self-inflicted CPU contention).
- **Diagnosis:** the API suites share one disposable database, and Jest reorders them by cached timing. The `auth` setup picks any demo organization expecting a tea, and its teardown hit a wholesale-rate foreign key left by another suite. This is a pre-existing test-isolation weakness. S74.1 changed no API code or API tests.

**Acceptance (S60 and Gate 3):**

- Two runs failed: registration stayed on `/register`, and no register request reached the API.
- Three consecutive runs on the same build then passed: one journey traced, one untraced, then the full suite 4/4.
- I tested and ruled out pre-hydration input loss: values survived hydration in 5/5 throttled runs, with nothing submitted.
- Root cause not identified. Recorded as intermittent (section 9).

**Lint:**

- Root `pnpm lint` reports 763 errors, all inside `.agents/skills/` (installed agent skill files, not product code).
- ESLint with that folder excluded passes with 0 warnings.
- The one product error, an empty pattern in the new spec, was fixed.

**Format:**

- All app source and test directories pass.
- Two files fail: `docs/11_DECISIONS.md` and `packages/config/ui-theme.css`, both unchanged since the pre-S70 baseline commit. Left as they are.

### Final build

Final build: after the focus-return and contrast fixes. Output: `tmp/s74-1/regression-final-summary.txt` and `tmp/s74-1/regression-final/`. All checks passed.

| Check                                                         | Result                                                                                                                                 |
| ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| ESLint (excluding `.agents/**`, `--max-warnings 0`)           | pass                                                                                                                                   |
| Prettier: web, Admin and API source and tests, plans          | pass                                                                                                                                   |
| Typecheck (all packages)                                      | pass                                                                                                                                   |
| API unit                                                      | 100/100                                                                                                                                |
| API integration (disposable database)                         | 95/95, cleanup verified                                                                                                                |
| Admin Playwright                                              | 16 passed, 2 skipped                                                                                                                   |
| Web fixture upstream                                          | 17 passed, 3 skipped by design (including `s741-visual.spec.ts`)                                                                       |
| Web API-mode (Chromium and iPhone WebKit)                     | 86/86                                                                                                                                  |
| S60 acceptance and Gate 3 (both engines, disposable database) | 4/4, cleanup verified                                                                                                                  |
| Keyboard pass (final build)                                   | 38/38                                                                                                                                  |
| Contrast sweep (final build)                                  | 0 failures in 5,183 elements                                                                                                           |
| Five-role manual access (`tmp/s61b/manual-access.cjs`)        | Marketplace and all five role cases pass in Chromium and WebKit                                                                        |
| Cross-tenant (`cross-tenant.cjs`)                             | A foreign business shows "This business is unavailable"; the BFF returns 404                                                           |
| Admin coverage (`admin-coverage.cjs`)                         | Anonymous users redirected on all 10 routes; the admin reaches all 10; approved owner, pending owner and unverified buyer are rejected |

No test was deleted, skipped or loosened. The only test edits are the new S74.1 spec and its Chromium-only evidence capture.

## 8. Codex access outcome

- **Setup check:** `/codex:setup --json` reports ready:
  - CLI 0.172.0, advanced runtime available;
  - ChatGPT login active and verified;
  - shared session runtime.
- **One bounded probe task** (read-only, one sentence) with the configured default model failed:
  `Codex error: The 'gpt-5.5' model is not supported when using Codex with a ChatGPT account.`
- No other model names were tried, as instructed.
- **Codex executed no review or implementation in S74.1.** All work and review is Claude's.
- **To enable Codex:** the owner needs to confirm a model this ChatGPT plan supports, or connect an account with Codex model access. Then run `/codex:review` or `/codex:adversarial-review` on this branch.

## 9. Remaining limitations

- No real NVDA or JAWS pass. Lighthouse not run.
- Text over photographs (377 elements) is not machine-checked for contrast; it relies on the bands' dark gradient.
- **Four targets are 40–41 px tall** (target 44 px):
  - the homepage index link;
  - three Studio editor section links.
- **Intermittent acceptance failure:** two runs in which registration did not submit. The root cause was not found, and it passed on the three following runs.
- **API integration suites share one disposable database:** results depend on suite order (pre-existing).
- The 1440 px WebKit marketplace screenshot test is close to its 90 s timeout.
- Rate and article detail pages were verified with synthetic records only. The local demo has no published rates or articles.
- The Codex review is outstanding.
- **Not launch-ready:** live email and SMS, Cloudinary and the scanner, staging, and owner visual approval remain.

## 10. Local commits

All on `s74/full-platform-ui-ux`. Nothing has been pushed.

| Commit                              | Contents                                                                                |
| ----------------------------------- | --------------------------------------------------------------------------------------- |
| `e18f2db`, `e08663b`, `584b822`     | S74 (see docs 81 and 82)                                                                |
| `7931a34`                           | S74.1 code: remaining routes, fixture spec, visual, accessibility and performance fixes |
| (the commit containing this report) | doc 83 and the phase tracker                                                            |

## 11. Owner visual approval pack

Twelve actual rendered screenshots, in `tmp/s74-1/final-screenshots/approval-pack/`:

- Marketplace images use the local demo, whose suppliers are labelled fictional.
- Images marked `synthetic` use the labelled S73 design fixtures (populated states the demo does not have), regenerated on the S74.1 build.

| #   | Screen                                           | Path                                                                                   |
| --- | ------------------------------------------------ | -------------------------------------------------------------------------------------- |
| 1   | Marketplace homepage, desktop                    | `tmp/s74-1/final-screenshots/approval-pack/01-marketplace-home-desktop.png`            |
| 2   | Marketplace homepage, mobile                     | `tmp/s74-1/final-screenshots/approval-pack/02-marketplace-home-mobile.png`             |
| 3   | Supplier profile, desktop                        | `tmp/s74-1/final-screenshots/approval-pack/03-supplier-profile-desktop.png`            |
| 4   | Supplier profile, mobile                         | `tmp/s74-1/final-screenshots/approval-pack/04-supplier-profile-mobile.png`             |
| 5   | Tea catalog, desktop                             | `tmp/s74-1/final-screenshots/approval-pack/05-tea-catalog-desktop.png`                 |
| 6   | Tea detail, mobile                               | `tmp/s74-1/final-screenshots/approval-pack/06-tea-detail-mobile.png`                   |
| 7   | Studio overview, desktop (synthetic)             | `tmp/s74-1/final-screenshots/approval-pack/07-studio-overview-desktop-synthetic.png`   |
| 8   | Studio overview, mobile (synthetic)              | `tmp/s74-1/final-screenshots/approval-pack/08-studio-overview-mobile-synthetic.png`    |
| 9   | Admin dashboard, desktop (synthetic)             | `tmp/s74-1/final-screenshots/approval-pack/09-admin-dashboard-desktop-synthetic.png`   |
| 10  | Admin dashboard, mobile (synthetic)              | `tmp/s74-1/final-screenshots/approval-pack/10-admin-dashboard-mobile-synthetic.png`    |
| 11  | Admin populated review case, desktop (synthetic) | `tmp/s74-1/final-screenshots/approval-pack/11-admin-review-case-desktop-synthetic.png` |
| 12  | Admin populated review case, mobile (synthetic)  | `tmp/s74-1/final-screenshots/approval-pack/12-admin-review-case-mobile-synthetic.png`  |

**The visual direction is not owner-approved.** This pack is for the owner's final review.
