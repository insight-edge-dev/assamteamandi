# S75.1 — Brand experience refinement (local checkpoint)

Date: 4 December 2026. Branch `s74/full-platform-ui-ux`, local only. **Not owner-approved. Stopped for owner review; Stage 3 not started.**

S75.1 refines the S75 "Assam Tea Exchange" pages (homepage, supplier profile, tea detail, footer, Design Lab). Nothing was deployed or pushed, and no live providers were contacted. The API, database, migrations and demo data are unchanged.

## 1. Image generation report (blocked)

The brief asked for seven generated assets: 1 hero, 5 grade concepts and 1 process illustration, produced through Codex `image_gen` only if the tool was genuinely available. **None were generated: 0 of 7.**

What was checked (prompts and transcripts in `tmp/s75.1/codex/`, not committed):

| Check                                                     | Result                                                                                                   |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Codex CLI                                                 | 0.172.0, signed in                                                                                       |
| Configured model `gpt-5.5`                                | Rejected as unsupported; not forced again                                                                |
| Codex companion (plugin) image request                    | Failed: "tool discovery returned no matching tools"                                                      |
| `codex exec` on `gpt-6-luna` and `gpt-5.6-luna`           | The only image tool exposed was `view_image` (it reads images; it cannot create them)                    |
| `imagegen` skill                                          | Installed at `.system/imagegen`; its built-in mode depends on `image_gen`, which was not exposed         |
| `image_generation` feature flag                           | Listed as stable, but no generation tool reached the session                                             |
| Images API fallback (`scripts/image_gen.py`, needs a key) | **Not used.** It needs a separately funded `OPENAI_API_KEY` and network spend; that is an owner decision |

No generated image exists in the repository, and none is presented as generated anywhere.

### What was made instead (hand-coded SVG, clearly not generated)

These are original, procedural SVG illustrations written in code. None is a photograph, and none represents any supplier's stock or facilities.

| Asset                       | File                                               | Notes                                                                                                                                                                                                                                                                              |
| --------------------------- | -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Grade "still life" plates   | `apps/web/src/components/exchange/tea-still.tsx`   | Dry tea drawn on a surface (heap, tasting dish or spill). Particle form follows the listing only: BP medium granules, BOP small, Dust fine, orthodox twisted strips, green flatter and olive, white downy buds. Every full-size plate prints "ILLUSTRATION · NOT A PRODUCT PHOTO". |
| Manufacturing scenes (7)    | `apps/web/src/components/exchange/process-art.tsx` | Pluck, wither, shape (orthodox roller and CTC rollers), oxidise, dry, grade and trade samples. One short explanatory movement per scene, played a few times, then still.                                                                                                           |
| CTC and orthodox method art | `MethodArt` in `process-art.tsx`                   | Machine plus a magnifier: "Small, hard granules" for CTC, "Long, twisted strips" for orthodox                                                                                                                                                                                      |
| Shared geometry             | `apps/web/src/components/exchange/art-geometry.ts` | Pure helpers (seeded random, ribbons); keeps client components free of server-only imports                                                                                                                                                                                         |

Rendering cost: particles are merged into banded paths (about 50 elements per plate). Plates are 22–50 KB of markup, half density when compact. They appear only on the homepage, profile, tea detail and Design Lab, not in catalog lists. Codex raised catalog-scale cost; that is why they stay out of lists.

**Rollback:** `PLATE_STYLE` in `apps/web/src/components/exchange/plate.tsx`. Set it to `'s75'` to restore the S75 plates everywhere; it is one line. The still-life plates are live in this local build only so they can be reviewed in context. Codex rated this "High: unapproved art enabled". It stays live deliberately as a local preview and is listed under owner decisions below.

## 2. What changed

**Homepage**

- Narrative order: Hero → Register (find suppliers) → Shelf (explore teas) → Bush to bag (understand the product) → CTC/Orthodox and grades → Terms (understand trade) → Makers (start a conversation).
- The S75 sticky scroll story, with its long blank columns and wrong image pairings, was replaced:
  - **Desktop:** a step list sits beside one figure. The illustration and any photograph always belong to the chosen step, and the photograph shows as a credited inset.
  - **Phones:** a numbered stepper (01–06, with a "Next" button that returns to step 1 at the end). It is rendered on the server, so nothing changes layout when the page loads.
  - **Without JavaScript:** the full illustrated six-step list is shown instead (a `<noscript>` rule).
  - Step text was corrected where a photograph shows something specific. Example: "the photograph shows CTC tea inside a drying drum."
- The CTC/Orthodox toggle uses the new method illustrations.
- The hero photograph loads a 640 or 960 px file on phones instead of the 1440 px master: 78 or 163 KB instead of 342 KB.
- **Removed the streaming `<Suspense>` boundary around the whole homepage.** In S75, the page content arrived inside a hidden container that only JavaScript revealed. With JavaScript disabled, visitors saw only a loading skeleton. The swap from skeleton to content also caused a CLS of 0.42. The page is now complete HTML on arrival.
  - **Correction to the S75 report (doc 84):** it said "JavaScript disabled: no content stays hidden". That check only looked at reveal animations; in fact the main homepage content stayed hidden. That is fixed here.
- Phone section spacing is tighter (about 50 px instead of 67 at 320 px). The desktop maximum is unchanged.
- On phones, the Register's featured card shows two facts per row, and table rows are slightly tighter.

**Supplier profile:** the header has an identity block (mark, roles, name, place) and a "Works with" list (processing, tea types, grades listed; all taken from the record and catalog). It also shows up to three compact plates of the grades this demo supplier lists, captioned "Illustrations of the grades this demo supplier lists. Not product photographs." All tested wording is unchanged: "Approved and public", "Business not verified", "Contact unavailable", and the fictional-company notice. The contact jump link appears only for non-demo suppliers.

**Tea detail:** the page centres on the product.

- The demo note reads "Fictional supplier: it cannot be contacted, and no prices, stock, tasting or laboratory results are claimed."
- On phones, the supplier panel no longer repeats the byline; it keeps only the two states (publication, business verification).
- The contact jump appears only for non-demo suppliers.
- **Breadcrumb:** a crumb now wraps as a whole, so a separator can no longer sit alone on a line. This was a Codex finding; verified at 320–430 px.

**Footer:** a deep forest band now leads with two routes:

- **Buying tea:** browse the catalog; contact options open after sign-in and verification.
- **Making or trading tea:** open Manufacturer Studio; a profile goes public only after an administrator approves it.

The rest of the footer sits on the exact green baked into the official reverse logo, so the logo appears flush and **unaltered**. On phones the link groups form two columns. The disclaimer and credits are unchanged.

**Motion** (checked against the repository's `.agents/skills/review-animations` standard; see section 6):

- Step changes take 200–240 ms with ease-out; the photo inset takes 280 ms.
- The profile header entrance takes 720 ms, staggered by 60/130 ms.
- Scene animations are capped at a few repetitions and run only for the active step.
- With reduced motion, all movement stops and only the short opacity change marking a new step remains.

**Design Lab** (`/design-lab`, returns 404 in production):

- A new S75.1 section with a status note on the image-generation blocker.
- The five grade concepts side by side, S75 against S75.1.
- The `PLATE_STYLE` rollback note.
- All seven manufacturing scenes.
- An error message if the catalog API fails. Previously the comparison just disappeared (a Codex finding).
- The token table is in a keyboard-scrollable region.

Studio, Admin, the API, contact gating, verification and privacy rules were not touched.

## 3. Performance (measured, before and after)

Script `tmp/s75.1/perf.cjs`, run on the local production build (`next start`):

- **Device and network:** emulated phone (390×844, DPR 3), 4× CPU slowdown, 1.6 Mbps / 150 ms latency, median of 3 runs.
- **Measures:** LCP and CLS come from the browser's PerformanceObserver; TBT is the sum of long tasks over 50 ms.
- **Before:** the S75 build (`696f2f6`).

These are lab numbers on one machine and vary by roughly ±15% between runs. **This is not Lighthouse;** Lighthouse is not installed and was not run.

| Page       | Metric           | S75            | S75.1          |
| ---------- | ---------------- | -------------- | -------------- |
| Homepage   | LCP              | 11,824 ms      | 5,328 ms       |
|            | CLS              | 0.424          | 0              |
|            | Long-task total  | 5,339 ms       | 1,066 ms       |
|            | Transfer         | 1,525 KB       | 1,101 KB       |
|            | Images           | 913 KB         | 375 KB         |
|            | DOM nodes        | 4,351          | 3,002          |
| Profile    | LCP / CLS        | 2,828 ms / 0   | 2,308 ms / 0   |
|            | Transfer / nodes | 607 KB / 2,365 | 661 KB / 1,252 |
| Tea detail | LCP / CLS        | 2,672 ms / 0   | 2,400 ms / 0   |
|            | Transfer / nodes | 602 KB / 2,298 | 601 KB / 817   |

**CLS root cause:**

1. The short homepage skeleton let the footer appear on screen, and streamed content then pushed it down. This dates from before S75.
2. In an intermediate S75.1 build, the phone list switched to the stepper when JavaScript loaded.

Both are fixed: the homepage renders in one pass without a skeleton, and the stepper is server-rendered.

## 4. Browser evidence

Script `tmp/s75.1/final.cjs`, run on the production build; outputs are in `tmp/s75.1/final/` (local, not committed).

- **Horizontal overflow:** none for the homepage, profile, tea detail and Design Lab at 320, 360, 375, 390, 430, 768, 1024 and 1440 px. That is 32 checks in Chromium and 32 in WebKit with the iPhone 13 profile.
- **Console errors:** none on any page, desktop or phone.
- **Keyboard:**
  - The story list moves with arrow keys, Home and End, with a roving tab stop and a visible focus ring.
  - The method tabs move with the arrow keys and update `aria-selected`.
  - The phone "Next" button works from the keyboard.
- **Reduced motion:** 0 hidden reveals, 0 running animations.
- **JavaScript disabled:** the full homepage renders. On phones the six-step list replaces the stepper; on desktop all six step texts are present.
- **Recordings (real browser video):**
  - `tmp/s75.1/final/video/s75-1-desktop-story-methods-profile.webm`: clicks through the six steps, switches the CTC/orthodox tabs, then opens the profile.
  - `tmp/s75.1/final/video/s75-1-phone-stepper.webm`: taps through the phone stepper.
- **Full-page heights** (CSS px): homepage 8,411 at 1440 px (S75: 10,459) and 10,272 at 390 px in Chromium (10,201 in WebKit; 10,736 at 320 px); profile 5,524 and tea detail 4,736 at 390 px.
- **Comparison board:** `tmp/s75.1/board/index.html` has 14 panels pairing S75 and S75.1 screens, plus the plate and illustration sheets.

## 5. Regression

| Check                             | Result                                                                                                                                    |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Typecheck (all packages)          | Passed                                                                                                                                    |
| ESLint on `apps/` and `packages/` | 0 problems                                                                                                                                |
| ESLint on the whole repository    | Fails only in the tracked `.agents/skills/**` files (third-party skill scripts committed in the baseline). Pre-existing, not changed here |
| Prettier, changed files           | Clean                                                                                                                                     |
| Prettier, whole repository        | Pre-existing warnings in `.agents/skills/**`, `docs/11_DECISIONS.md` and `packages/config/ui-theme.css`; none of these were modified      |
| Web production build              | Passed                                                                                                                                    |
| Web Playwright, fixture mode      | 17 passed, 3 skipped (same skips as S75)                                                                                                  |
| Web Playwright, API mode          | 86/86 passed (Chromium and iPhone WebKit)                                                                                                 |
| Acceptance                        | 2 passed (run twice by the script)                                                                                                        |

The API, Admin and database were not changed, so API unit/integration tests and the Admin build were not re-run for S75.1. No test was edited, skipped or weakened. The full suites ran on the build before the last change (the phone "Next" button now staying present on the last step). The marketplace browser tests (30 passed, Chromium and WebKit, all eight widths) and the full evidence script were then re-run on the final build.

**Found and fixed during regression:**

- **WebKit fit test at 320 px.** WebKit cannot capture a full page taller than 32,767 device pixels. At 3× that is about 10,922 CSS px, and the homepage measured 11,100 at 320 px. Tighter phone section spacing, the footer columns and the Register card brought it to 10,736. That leaves about 190 px of headroom, which is a real limit: homepage length on narrow phones needs watching.
- **Two lint errors in S75.1 code:** a variable reassigned after render in Design Lab, and an unused disable comment. Both fixed.

## 6. Reviews and skills

**Independent Codex review** (`codex exec -m gpt-6-luna`, read-only). The transcripts are in `tmp/s75.1/codex/`.

- **Code review of the S75.1 diff:**
  1. Unapproved art live (kept as a local preview; owner decision).
  2. Story focus semantics: duplicate `aria-current` removed. The phone "Next" button no longer disappears, so focus is never lost.
  3. Catalog-scale render cost: plates kept off catalog lists; particle counts and markup reduced.
  4. Design Lab hid API failures: fixed.
  5. White-tea concept omitted: not changed, because the brief asks for five concepts.
- **Visual review:** Codex opened all nine S75.1 screenshots and sheets by absolute path. It found no clipping or overlap.
  - Acted on: the breadcrumb separator and the footer group separation.
  - Not acted on, left as suggestions for the owner:
    - align the hero overlay modules to the photo grid;
    - a progress connector on the phone stepper;
    - one background for all plates;
    - one outline weight across all illustration families;
    - lighter header artwork, with the demo label beside the name.

**Skills.** Only guidance that was actually read and applied is claimed:

- **Applied:**
  - `redesign-existing-projects` and `high-end-visual-design` (user-level skills) for the audit-first approach and restraint in layout and motion.
  - `.agents/skills/review-animations` and its `STANDARDS.md`. Its rules on duration (under 300 ms for UI), easing (strong ease-out) and reduced motion ("gentler, not zero") led to the timing changes in section 2.
- **Present but not read or applied:** `animate`, `animation-performance`, `better-typography`, `emil-design-eng`, `impeccable` and `mobile-native`. These are committed in `.agents/skills/`; they are not claimed.

**Not verified:** no Lighthouse run, no screen-reader pass (only automated and keyboard checks), no real-device testing.

## 7. Demo text: proposals only (not applied)

The demo catalog text is database content. Changing it needs an approved `demo:enrich` run, so nothing was rewritten.

| Current                                  | Suggested                                          |
| ---------------------------------------- | -------------------------------------------------- |
| "dependable CTC grades"                  | "CTC grades for blending"                          |
| "suited in principle to strong milk tea" | "a strong, dark CTC style often used for milk tea" |

## 8. Owner decisions needed

1. **Grade plates:** keep the S75.1 still-life plates, or roll back to S75 (`PLATE_STYLE`, one line).
2. **Art direction:** approve or redirect the hand-coded illustration family (plates, manufacturing scenes, method art).
3. **Typography:** option B (Bricolage Grotesque and Instrument Sans, plus a Fraunces italic accent; see doc 84) is implemented but **provisional**. The brand guide names Outfit and DM Sans. Choose A, B or C. S75.1 made no font change.
4. **Generated imagery:** whether to fund and allow the Images API fallback (an API key and spending), or keep SVG-only illustration. No key was requested or used.
5. **Stage 3:** start only after this review.
