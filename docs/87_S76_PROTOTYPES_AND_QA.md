# S76 — Art-direction prototypes, Studio and Admin directions, error audit

Date: 4 December 2026. Branch `s74/full-platform-ui-ux`. Local only. Nothing was deployed or pushed.

**Status: stopped for owner review.** Nothing here is a final selection. Stage 3 (platform-wide rollout) has not started. Passing automated checks is not visual approval.

Sections 1–2 (the Codex image investigation and the reference study) are in `docs/86_S76_CREATIVE_RESET_AUDIT.md`.

## 1. Where to look

Start the local demo, then open:

| What                                 | URL (web on port 3100)                                                                                         |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| Side-by-side index                   | `/design-lab/s76`                                                                                              |
| Concept A · Cinematic Assam          | `/design-lab/s76/a`                                                                                            |
| Concept B · Modern Tea Exchange      | `/design-lab/s76/b`                                                                                            |
| Concept C · Interactive Tea Industry | `/design-lab/s76/c`                                                                                            |
| Manufacturer Studio prototype        | `/design-lab/s76/studio`, with `?state=empty` and `?state=error`                                               |
| Admin review companion               | `/design-lab/s76/admin`, with `?state=loading`, `?state=empty` and `?state=error`                              |
| Designed error pages                 | `/no-such-page` (Marketplace 404), `/studio/<any-id>/missing` (Studio 404), Admin `/no-such-page` on port 3101 |

How the prototypes are isolated:

- All S76 routes sit under `/design-lab/s76`. They return 404 when `isProduction()` is true, carry `noindex`, and draw their own header and footer.
- They read the public catalog API only. Nothing is written to the database.
- No production route, component or business rule changed, apart from the error-handling fixes in section 6.

Local captures, which are not committed: screenshots in `tmp/s76/shots/`, recordings in `tmp/s76/video/`, performance JSON in `tmp/s76/perf/`. The harnesses are `tmp/s76/capture.cjs`, `interact.cjs` and `perf.cjs`.

## 2. Art directions (section 3)

Every direction keeps the approved logo unmodified: the reverse lockup on dark grounds, the horizontal or compact lockup on light ones. All fonts are OFL builds already installed through fontsource.

| Direction                 | Display                                                          | Text            | Palette                                                                 | Motion                                                                             |
| ------------------------- | ---------------------------------------------------------------- | --------------- | ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| **A · Modern editorial**  | Outfit 800, tight tracking; Fraunces italic as a one-word accent | DM Sans 17 px   | Deep forest `#0C1F19`, ivory, parchment; Honey and Clay accents         | Photo settles from 1.06 scale; staggered title lines; scroll-linked statement band |
| **B · Premium heritage**  | Fraunces roman with optical sizing, light weights at large sizes | Instrument Sans | Paper `#F2EDE0`, ink, deep green band, Clay                             | Plates rise into place; grade rows fade open                                       |
| **C · Industrial modern** | Bricolage Grotesque at 75% width, uppercase, heavy               | DM Sans         | Deep forest `#0E231D`, panel green, ivory; Honey signal, Leaf data dots | Panel image swaps with a short scale-and-fade; readouts rise                       |

Motion rules, verified:

- Every animation uses transform and opacity only. The S75.1 clip-path reveals were replaced.
- Every animation sits behind `prefers-reduced-motion: no-preference`. With reduced motion, zero animations run on A, B or C in either browser.
- No content waits for JavaScript. Without JS, all three headlines are visible, and Concept C's explorer still switches because it is built from CSS radio buttons.
- Hover effects apply only under `(hover: hover) and (pointer: fine)`.

Imagery:

- Only licensed Wikimedia Commons photographs from `photo-credits.ts` are used, each with a visible credit.
- Tea cards carry "Category photograph, not this supplier’s tea".
- Kerala factory photos are labelled "not Assam".
- No SVG stand-in is presented as imagery. The generated-image slots stay empty (see section 4).

## 3. The three concepts (section 4)

Each concept follows the required order: find suppliers → explore teas → understand the product → understand trade → contact or join.

Each one also includes:

- working search that submits to `/teas` and `/companies` without JS;
- working navigation, including a `<details>` phone menu;
- a manufacturer CTA to `/studio`;
- a demo disclosure, and a privacy statement that clicks never send a buyer's phone or email.

All figures are live counts from the local demo catalog: 9 suppliers and 24 teas. No rates, articles, certifications or commercial figures were invented.

### Concept A — Cinematic Assam

- **Signature:** a full-bleed estate photograph with search as the first action, then a river-photo band reading "9 suppliers. 24 teas. One direct line to each."
- **Interaction:** supplier "credits" filtered by district; the live count is announced to screen readers. A swipeable tea rail has prev/next buttons.
- **Phone:** a tall photo crop, stacked search, and credits set as large type.
- **Strengths:**
  - most emotive;
  - strong sense of place;
  - simplest to read.
- **Weaknesses:**
  - depends on large photography, and the hero is a generic "photo + headline" pattern;
  - the tea rail shows the same five category photos repeatedly;
  - the least tool-like of the three for repeat B2B use.

### Concept B — Modern Tea Exchange

- **Signature:** a dark "grade sheet". Every grade currently listed (BP, BOP, Dust, Whole leaf) opens in place to show its teas and suppliers.
- **Interaction:** a role filter over supplier identity cards, plus keyboard tabs over the catalog shelf (arrow keys, Home and End, with focus following the selection).
- **Phone:** a masthead strip, the collage, then a live index ledger; the shelf becomes a snap rail.
- **Strengths:**
  - most information-dense and editorial;
  - the grade sheet is genuinely useful.
- **Weaknesses:**
  - the serif heritage tone reads closer to premium retail than to a trade floor;
  - the longest page;
  - the heaviest fonts (176 KB).

### Concept C — Interactive Tea Industry

- **Signature:** a supplier × grade matrix built from the live catalog. It is a real table on wide screens; on phones it becomes supplier cards that show only the grades each supplier carries.
- **Interactions:**
  - a leaf-style explorer (CTC, Orthodox, Green, White) with live counts and links to real catalog filters;
  - a "leaf to lot" process stepper;
  - both are native radio groups, so they work without JS and with arrow keys;
  - a grade filter on the matrix.
- **Phone:** the explorer comes first and the matrix collapses to cards.
- **Strengths:**
  - most specific to tea-trade workflows;
  - works as a tool rather than a brochure;
  - lowest dependence on photography;
  - shortest page.
- **Weaknesses:**
  - uppercase compressed display type can feel severe if overused;
  - White shows 0 teas in the demo catalog;
  - the matrix needs paging or virtualisation beyond about 50 suppliers.

### Performance

Measured with `tmp/s76/perf.cjs`: phone 390×844 at 3× DPR, 4× CPU throttle, 1.6 Mbps and 150 ms latency, median of 3 runs. This is a throttled lab run, not Lighthouse.

| Page                         | LCP before → after optimisation | CLS   | TBT    | Transfer (incl. scrolled lazy images) |
| ---------------------------- | ------------------------------- | ----- | ------ | ------------------------------------- |
| Concept A                    | 4.36 s → **2.63 s**             | 0     | 497 ms | 1,380 KB                              |
| Concept B                    | 9.89 s → **2.46 s**             | 0.001 | 436 ms | 1,180 KB                              |
| Concept C                    | 4.63 s → **3.40 s**             | 0.037 | 476 ms | 1,003 KB                              |
| Studio prototype             | 1.38 s                          | 0     | 690 ms | 660 KB                                |
| Current homepage (reference) | 4.05 s                          | 0     | 589 ms | 1,447 KB                              |

The optimisation:

- Photos are served through `next/image` with `sizes`. Concept A's hero uses `getImageProps` for its art-directed `<picture>`.
- The above-the-fold image gets priority.
- Clip-path and opacity-0 entrances were removed.

All three concepts now beat the S75.1 homepage figure of 5.3 s. The remaining cost is about 150 KB of JavaScript and 113–176 KB of fonts; Concept C has the leanest font set. None meets a 2.5 s LCP budget except B, and only narrowly, so this still needs work before any production rollout.

## 4. Asset manifest

| Asset                                                                                                      | Kind                                        | Status      | Source / licence                                                                                   | Used in         |
| ---------------------------------------------------------------------------------------------------------- | ------------------------------------------- | ----------- | -------------------------------------------------------------------------------------------------- | --------------- |
| pluckers (wide and tall)                                                                                   | Licensed photograph (Assam)                 | In use      | Nayan j Nath, CC0                                                                                  | A hero          |
| river                                                                                                      | Licensed photograph (Assam)                 | In use      | TR3268, CC0                                                                                        | A statement     |
| orthodox, black, green, white                                                                              | Licensed category photographs               | In use      | soultea.de / André Helbig CC BY-SA 3.0; Oraola CC BY-SA 4.0; Romain Guy CC BY-SA 2.0; LDFrancis PD | A, B, C         |
| granules                                                                                                   | Licensed photograph                         | In use      | USAGI-WRP CC BY 3.0. Retail Assam CTC, photographed in Japan                                       | A, B, C         |
| ctc (drying drum)                                                                                          | Licensed photograph                         | In use      | shankar s., CC BY 2.0                                                                              | C process       |
| withering (historic)                                                                                       | Licensed photograph (Assam)                 | In use      | Bourne & Shepherd, public domain                                                                   | C process       |
| grading, sifter                                                                                            | Licensed photograph (**Kerala, not Assam**) | In use      | shankar s., CC BY 2.0, labelled on the page                                                        | C process       |
| plucker (Nagaon)                                                                                           | Licensed photograph (Assam)                 | In use      | Diganta Talukdar, CC BY 2.0                                                                        | B join          |
| lakhimpur                                                                                                  | Licensed photograph (Assam)                 | In use      | Joli, CC BY-SA 4.0                                                                                 | Marketplace 404 |
| Supplier monograms (B), coloured identity fields                                                           | Temporary typographic treatment             | In use      | Generated from supplier initials; not imagery                                                      | B               |
| hero-tea-trade-desk; grade-ctc-bp, -bop, -dust; grade-orthodox-black, -green; process-withering-to-rolling | Generated concept images                    | **Missing** | Brief in doc 86 §3. Requires native Codex image generation on the owner's account                  | Not used        |
| Real supplier photography (products, facilities)                                                           | Supplier-provided                           | **Missing** | Comes from verified suppliers through Studio media review                                          | Not used        |

S75.1's hand-coded SVG illustrations are not used in any S76 concept.

## 5. Manufacturer Studio and Admin directions (section 5)

### Studio prototype (`/design-lab/s76/studio`)

The teas are the real demo listings of the supplier with the most teas, Borpathar Leaf Works. Review states and reviewer notes are **synthetic** and labelled wherever they appear; in the demo database every listed tea is published.

**What it contains:**

- **Navigation and header:**
  - desktop sidebar with section switching (Overview, Tea catalog, Company profile, Contact settings);
  - top bar showing the company, the demo label and a public-profile link;
  - a page heading that takes focus when the section changes.
- **Overview modules:**
  - listing state, with publication and business verification shown as separate states;
  - catalog bars by review state;
  - "Needs your attention" with reviewer notes;
  - contact-button clicks, shown as an honest empty state. The demo has no tracked clicks, and the copy says clicks are not messages or sales.
- **Tea catalog:**
  - text filter plus a review-state filter, each with counts;
  - a table on desktop and cards on phones;
  - a detail panel: a right-hand drawer on desktop, a bottom sheet on phones.
  - The panel holds a progress track, reviewer feedback, specifications and disabled actions marked "disabled in prototype". It also explains that editing a published tea creates a draft revision.
- **Keyboard:**
  - `/` opens the catalog and focuses the filter;
  - Escape closes the detail panel and returns focus to the row;
  - focus is trapped inside the panel;
  - a skip link is provided.
- **States:** empty (`?state=empty`), no filter match, and API error (`?state=error`). The error state offers a real reload and makes no claim of success.
- **Phone layout:** a bottom tab bar replaces the sidebar, list cards replace the table, and detail opens as a sheet.

It shows no sales, buyers, revenue or orders.

### Admin companion (`/design-lab/s76/admin`)

- **Queue:** four synthetic items, each with a priority (Overdue, Due today, Normal) and a type filter.
- **Revision diff:** published and submitted values side by side, using `<del>` and `<ins>`. On phones it becomes stacked labelled rows.
- **Evidence context:** stated as private storage only. No file or file name from real evidence is shown.
- **Decision form:**
  - Approve, Request changes or Reject;
  - a note is required for anything but approval, enforced by validation;
  - on submit it states **"Prototype only: this decision was not sent"** and never shows a success message.
- **Audit trail.**
- **States:** loading (a pulsing skeleton using opacity only), empty and failure, switchable from the header.

## 6. Error-state audit (section 6)

### Fixes made

| Area        | Change                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Marketplace | Redesigned root `not-found.tsx` (licensed estate photo, catalog search, Browse/Explore). It keeps the 404 status and the heading "This listing isn’t available."                                                                                                                                                                                                                                                                                                                                          |
| Marketplace | Redesigned root `error.tsx`. It now uses Next 16's `retry()`, which re-fetches; the old `reset()` did not. It shows only Next's opaque digest as a reference: no message or stack. It uses Studio wording under `/studio`.                                                                                                                                                                                                                                                                                |
| Marketplace | New `global-error.tsx` with its own document, logo, retry and home link.                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Studio      | New `studio/error.tsx` and `studio/not-found.tsx`, which render **inside the Studio shell**. A catch-all route `studio/[id]/[...missing]` sends unknown Studio sub-paths to the Studio 404 instead of a Marketplace 404 with no navigation.                                                                                                                                                                                                                                                               |
| Studio      | `account-api.ts`:<br>• a non-JSON response (such as a 502 gateway page) no longer throws a raw `SyntaxError`; it becomes `SERVICE_UNAVAILABLE`;<br>• the API's generic codes (UNAUTHENTICATED, FORBIDDEN, NOT_FOUND, CONFLICT, VALIDATION_FAILED, INTERNAL_ERROR) now have their own messages;<br>• unknown codes fall back by HTTP status instead of always "Check your details";<br>• the 5xx message tells the user to reload and check whether the change was saved, rather than implying it was not. |
| Admin       | New root `not-found.tsx`, `error.tsx` and `global-error.tsx`. Previously there were none, so an unknown Admin URL showed Next's default 404.                                                                                                                                                                                                                                                                                                                                                              |
| Admin       | The shared section `error.tsx`, used by six queues, now uses `retry()`. Its wording was corrected: the old text always said "Your access could not be checked", even for service failures. It adds a route back to the dashboard.                                                                                                                                                                                                                                                                         |

### Coverage matrix

Legend: **V** = Implemented and verified · **U** = Implemented but unverified · **M** = Missing · **N/A** = Not applicable.

| Route / group                      | 404                         | 401/403                                                    | Runtime/API failure                                                        | Empty state                      | Recovery action                                                                              | Tested                                                    |
| ---------------------------------- | --------------------------- | ---------------------------------------------------------- | -------------------------------------------------------------------------- | -------------------------------- | -------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| Marketplace, unmatched URL         | V                           | N/A                                                        | U (root `error.tsx`)                                                       | N/A                              | V (Browse, Explore, search)                                                                  | S76 harness, both browsers                                |
| Supplier / tea / category detail   | V (existing tests)          | N/A                                                        | U (`Unavailable`)                                                          | N/A                              | V                                                                                            | Existing web suite                                        |
| Discovery lists (companies, teas)  | N/A                         | N/A                                                        | U (`Unavailable`)                                                          | U                                | U                                                                                            | Existing web suite (partial)                              |
| Knowledge Hub article              | V (heading unchanged)       | N/A                                                        | U                                                                          | U                                | V                                                                                            | S76 harness and existing test                             |
| Rates list / detail                | U                           | N/A                                                        | U                                                                          | U ("No current wholesale rates") | U                                                                                            | Existing web suite (partial)                              |
| Contact continuation               | N/A                         | V (login-gated; existing API tests)                        | V (coded messages)                                                         | N/A                              | V                                                                                            | Existing API-mode web suite                               |
| Whole web app, root layout failure | N/A                         | N/A                                                        | U (`global-error.tsx`)                                                     | N/A                              | U                                                                                            | Not tested: cannot be forced safely without a code change |
| Studio, unknown sub-path           | V (inside shell)            | N/A                                                        | N/A                                                                        | N/A                              | V (Back to Studio)                                                                           | S76 harness, both browsers                                |
| Studio pages (client API)          | N/A                         | V for 403 (new message); V for 401 (existing Sign in link) | V for a 502 non-JSON response; U for the `studio/error.tsx` render failure | V (existing)                     | **M** for 403/404 inline: the alert shows the right message but has no "Back to Studio" link | S76 harness with browser-side route mocks, both browsers  |
| Studio prototype                   | N/A                         | N/A                                                        | V (`?state=error`)                                                         | V                                | V                                                                                            | S76 harness                                               |
| Admin, unknown URL                 | V (HTTP 404, designed page) | N/A                                                        | U (root `error.tsx`, `global-error.tsx`)                                   | N/A                              | V                                                                                            | curl status only; not rendered in a browser               |
| Admin review queues                | U (`notFound()` → new page) | V (redirect to `/login` and `/unauthorized`; existing)     | U (section `error.tsx`)                                                    | V (existing queues)              | V                                                                                            | Existing admin suite (section 8)                          |
| Admin prototype                    | N/A                         | N/A                                                        | V                                                                          | V                                | V                                                                                            | S76 harness                                               |
| API                                | V                           | V                                                          | V (structured `{error_code, message, request_id}`; no stacks)              | N/A                              | N/A                                                                                          | Existing API suites                                       |

Known gaps, deliberately left for Stage 3:

- Studio inline alerts have no route back on 403/404. Fixing this touches nine Studio components.
- Runtime render failures were not forced in a browser, because that needs a fault-injection hook in production code.
- The Admin 404 was not visually captured.

## 7. QA results (section 7)

### S76 harness

- **Capture (`capture.cjs`):** 13 pages at 1440, 768, 390 and 320 px in Chromium, plus 390 and 320 px in iPhone WebKit, for 78 captures.
  - Zero horizontal overflow after the fixes: the narrow-phone nav and the Admin grid.
  - Every status was as expected (200, or 404 for the error routes).
  - No console errors other than the expected 404/401 resource lines on the 404 pages.
- **Interactions (`interact.cjs`):** **67/67 passed** across Chromium and iPhone WebKit. Covered:
  - filters, tabs, keyboard, matrix and search;
  - Studio `/`, Escape, focus return, empty and error states;
  - Admin note validation and the "not sent" message;
  - real Studio pages with mocked 502 and 403 responses;
  - three 404s;
  - no-JS and reduced motion.
- **How the six first-run failures were resolved:** all six were the checks running too early (before a `requestAnimationFrame` focus restore, an async fetch, or a 700 ms CSS entrance). Waits were added; no assertion was loosened.
- **Recordings:** Chromium interaction videos in `tmp/s76/video/`.

### Regression

See section 8.

## 8. Regression

All runs were on the final build. No test was edited or loosened.

| Check                                                                          | Result                                                              |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------- |
| `tsc --noEmit` (web, admin)                                                    | Pass                                                                |
| `pnpm exec eslint apps packages --max-warnings 0`                              | Pass                                                                |
| Prettier on every changed file                                                 | Pass                                                                |
| `pnpm --filter @assam/web build`, `pnpm --filter @assam/admin build`           | Pass                                                                |
| `pnpm --filter @assam/api test:web`, API upstream (Chromium and iPhone WebKit) | 86 passed, 3 skipped                                                |
| `pnpm --filter @assam/api test:web`, fixture upstream                          | 17 passed                                                           |
| `pnpm exec playwright test` in `apps/admin`                                    | 16 passed, 2 skipped (`trusted-ingress`, an environment-gated spec) |
| `pnpm --filter @assam/api test:acceptance`                                     | 2 + 2 passed                                                        |

Root `pnpm lint` and `format:check` still fail only on the pre-existing tracked files `.agents/skills/**`, `docs/11_DECISIONS.md` and `packages/config/ui-theme.css`. None of these were touched.

## 9. Design evaluation and recommendation (no selection made)

| Criterion                               | A Cinematic | B Exchange | C Interactive                        |
| --------------------------------------- | ----------- | ---------- | ------------------------------------ |
| Specific to tea-trade workflows         | Medium      | High       | **Highest**                          |
| Distinct from generic templates         | Medium      | High       | High                                 |
| Discovery speed (time to a supplier)    | Good        | Good       | **Best** (matrix, explorer)          |
| Phone composition                       | Good        | Good       | **Best**                             |
| Works without JS / reduced motion       | Yes / Yes   | Yes / Yes  | **Yes, interactions included** / Yes |
| LCP (throttled phone)                   | 2.63 s      | **2.46 s** | 3.40 s                               |
| Dependence on missing generated imagery | High        | Medium     | **Low**                              |
| Fit for Studio and Admin language       | Low         | Medium     | **High**                             |
| Brand warmth and sense of place         | **Highest** | High       | Medium                               |

**Recommendation, for the owner to decide:** use **Concept C** as the structural direction for Marketplace, Studio and Admin. Borrow Concept A's photography for one or two marketing moments, such as the homepage hero and the join band, and B's grade sheet as a Knowledge Hub pattern.

Why C:

- It is the only concept whose interactions are themselves tea-trade tools.
- Its type and colour carry directly into the operational Studio and Admin screens.
- It does not depend on the still-missing generated images.

Risks to manage:

- Compressed uppercase display type needs restraint.
- C has the slowest LCP of the three. Its explorer image should get a smaller phone crop.

Owner decisions needed:

1. Choose A, B, C or a hybrid. Option B is not assumed.
2. Approve or reject the Studio and Admin directions.
3. Decide whether to fund native image generation (doc 86 §3) or commission photography.
4. Approve Stage 3 scope, including the Studio inline route-back gap.
