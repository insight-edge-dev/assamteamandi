# S78 Stage M1: Marketplace-first foundation, directory and catalog

Branch `s78/marketplace-first`, created from S77 `23259f0`. Local commits only; nothing was pushed or deployed.

**Status: implemented locally and stopped for owner visual approval.** Passing tests is not visual approval. Stage M2 has not started: supplier profiles, tea pages, regions, categories, the Knowledge Hub and wholesale rates still use the S65/S77 design. Studio, Buyer Account and Admin were not touched.

## 1. What changed

| Area                            | Change                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Marketplace kit                 | New `apps/web/src/components/mk/`: discovery shell, supplier record, tea card, grade mark, client compare. It uses the S77 homepage tokens: parchment and tea green, brass for structure, clay for CTC, leaf for green tea. Type is Bricolage (page titles), Fraunces roman (record names) and Instrument Sans (interface).                                                                                                                                                                   |
| Supplier directory `/companies` | Dark ledger-ruled masthead with search and business-type tabs. **Browse by district** index with live counts from the API. Wide records on desktop: identity mark, roles, Fraunces name, two-line excerpt, verification, demo label, district, tea and processing terms, catalog count, and the actions **View teas** (opens `/teas?company=…`) and Profile. Compact cards on phones with the excerpt hidden. Filter drawer, applied-filter chips above the count, and a compact empty state. |
| Tea catalog `/teas`             | **Grade** index (BOP, BP, Dust, Whole leaf) with live counts and process-coloured grade marks. Cards show the supplier's own image first, otherwise a licensed **category photograph** (labelled "Category photo"), otherwise a typographic grade panel. Spec line, supplier link, and **Compare** (up to 3, sticky tray, comparison dialog that highlights differing rows; sessionStorage only, no network). Compact horizontal rows on phones.                                              |
| Homepage                        | Hero now uses pre-sized static WebP derivatives with a React `preload` (520 px phone crop, about 69 KB) instead of `/_next/image`. The hero text rise no longer fades opacity.                                                                                                                                                                                                                                                                                                                |
| No-JavaScript fix               | `/companies` and `/teas` wrapped results in a streamed Suspense boundary. Without JavaScript, the results stayed inside `<div hidden>` behind the skeleton (checked in raw HTML). The boundary is removed; the first response contains the full listing.                                                                                                                                                                                                                                      |
| Unchanged                       | URL contract (every filter, sort and page is a link or GET form; `prefetch={false}`), API, DTOs, auth, contact privacy, verification versus publication, tenant isolation, demo data, logo. The S65 `Discovery` shell remains for learn and rates (M2).                                                                                                                                                                                                                                       |

## 2. Route inventory

| Route                                   | M1 status                                  |
| --------------------------------------- | ------------------------------------------ |
| `/`                                     | Refined (LCP, hero). Layout from S77 kept. |
| `/companies`                            | Redesigned.                                |
| `/teas`                                 | Redesigned.                                |
| `/companies/[slug]`, tea detail         | M2. Unchanged.                             |
| `/regions/[slug]`, `/categories/[slug]` | M2. Unchanged.                             |
| `/learn`, `/learn/[slug]`               | M2. Unchanged (0 published articles).      |
| `/rates`                                | M2. Unchanged (0 approved rates).          |
| Header, footer                          | Unchanged. See open items.                 |

## 3. Imagery and provenance

- **Licensed photographs only.** Every image is a resize or crop of a photograph already credited in `lib/photo-credits.ts`. `design/assets/s78/manifest.json` lists the 21 derivatives with source, credit key, size and use. `design/assets/s78/prep-images.cjs` reproduces them.
- **Class mapping** (`lib/tea-imagery.ts`):
  - CTC BP: whole granule heap.
  - CTC BOP: close crop of the same granule photograph.
  - CTC Dust: fine leaf in a drying drum.
  - Orthodox black whole leaf: two alternating photographs.
  - Green and white: no honest Assam photograph exists, so these use a typographic grade panel, not a substitute photo. The Longjing photo is not used.
- **Labelling.** Category photographs carry "Category photo" on the card; the full caption and credit are in its title. The catalog note says they show the kind of leaf, not the supplier's lot.
- **Generated images: none exist.** Correction to S77: S77 said "no image tool". More precisely, `codex exec` on this account lists models; `gpt-5.6-terra` claimed image support, but a real run reported the built-in image tool unavailable, with only a paid API-key fallback (not used). The owner pack `design/assets/s78/OWNER_IMAGE_PROMPTS.md` gives exact prompts, paths, sizes, labelling rules and where each image will go. Once the files exist, Claude reviews, crops and integrates them with `generated: true` ("Illustrative image" caption).

## 4. Screenshots and recordings (local, not committed)

- **Before:** `tmp/s78/shots/before/` (home, companies, teas, company, regions, learn, rates at 1440 and 390).
- **After:** `tmp/s78/shots/m1/`. Home, companies, teas, an empty filter state and green teas at 1440, 1024, 768, 390 and 320 in Chromium, plus 390 in WebKit: 30 captures, with no horizontal overflow, broken images or console errors.
- **Recordings:** `tmp/s78/recording/s78-desktop-directory-catalog.webm` and `s78-mobile-directory-catalog.webm`. They show the district filter, combined filters, Clear all, View teas, the grade index, compare (select, tray, dialog, Escape, reload) and the mobile filter drawer.

## 5. Checks

Interaction script `tmp/s78/record.cjs` (read-only):

| Check                                                                                              | Result                                                                                        |
| -------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| District index, combined filters, Clear all, View teas, grade index (desktop and 390)              | Pass                                                                                          |
| Compare: tray, dialog, 2-column table, Escape closes, selection survives reload; no console errors | Pass                                                                                          |
| Keyboard reaches search, grade index and Compare; 3 px focus ring                                  | Pass                                                                                          |
| No JavaScript: catalog and records render, filter drawer opens, compare controls absent            | Pass (after the Suspense fix)                                                                 |
| Reduced motion on `/`, `/companies`, `/teas`: 0 running animations                                 | Pass                                                                                          |
| Touch targets ≥ 40 px in main at 390                                                               | `/companies` pass. `/teas` supplier link raised from 28 px to 40 px; see §7 for the re-check. |

Regression suites (final run in §7):

- `test:web`: 86 passed in API mode; 17 passed and 3 skipped in fixture mode.
- Admin Playwright: 16 passed, 2 skipped.
- `test:acceptance`: 2 + 2 passed.
- Scoped ESLint (0 warnings), Prettier, `tsc --noEmit` and the production build pass.

An earlier run failed the WebKit 320–430 fit test. The test takes a full-page screenshot at DPR 3, and the phone catalog (about 12,500 px tall with poster cards) exceeded WebKit's 32,767 px limit. The compact phone rows fixed the cause (catalog now about 6,600 px); no assertion was changed.

## 6. Performance (throttled mobile)

Setup: 390×844, DPR 3, 4× CPU, 1.6 Mbps and 150 ms latency, cache disabled, median of 3 (`tmp/s76/perf.cjs`). Results shown as two separate runs on the M1 build.

| Page             | LCP              | CLS     | TBT        | Transfer | LCP element |
| ---------------- | ---------------- | ------- | ---------- | -------- | ----------- |
| `/` before (S77) | 5304–5368 ms     | 0–0.038 | ~690 ms    | ~980 KB  | hero image  |
| `/` after        | **2592–3016 ms** | 0–0.045 | 572–771 ms | 856 KB   | hero image  |
| `/companies`     | 2052–3148 ms     | 0       | 626–733 ms | ~615 KB  | lede text   |
| `/teas`          | 2452–2528 ms     | 0       | 473–595 ms | ~858 KB  | lede text   |

Results:

- Home LCP fell by about half.
- CLS stays within 0.1.
- LCP of 2.5 s or less is met only in some runs. It is not reliably met on `/` or `/companies`.

The remaining cost is about 261 KB of web fonts across five families: Bricolage, Instrument Sans, Fraunces roman and italic, plus Outfit and DM Sans from the shared layout. Text LCP waits for the font swap. Narrowing the fonts loaded per route is a cross-route change, so it is proposed for M2.

Phones get the 520 px hero crop even at DPR 3 (`sizes="40vw"`). That keeps the image at about 69 KB; the 780 px crop is 158 KB because of the dense foliage. The slight softness sits under the dark scrim.

## 7. Codex critique and visual audit

Codex (`gpt-6-luna`, read-only, 8 screenshots) ranked 8 problems; full text in `tmp/s78/codex-critique.txt`.

**Acted on:**

- (4) Applied-filter chips now sit above the count and sort.
- (5) Empty state is more compact.
- (7) "Category photo" label made larger and higher-contrast.
- (1) Phone tea rows tightened. Codex suggested full-width 16:7 cards instead; not taken, because it doubles page length and recreates the WebKit capture limit.

**Open for the owner (not changed in M1):**

- (3) Homepage hero headline and search are dense on phones.
- (6) The homepage directory section heading wraps on phones.
- (8) Preview strip, header and breadcrumb take a lot of first-screen height on phones. The header is shared with every route and covered by navigation tests, so it waits for an owner decision.
- (2) Desktop record columns could align more strictly.

**Own audit:**

- The six green-tea cards use identical "WL" panels. That is honest but repetitive until the owner image pack exists.
- The orthodox photographs repeat across 6 suppliers.
- The light band between results and footer comes from the shared footer.
- The "floating" sticky header: not reproduced. In all 30 M1 full-page captures (taken after scrolling to the end and back) the header appears once, at the top. The header is `position: sticky; top: 0` by design. The earlier floating appearance is most likely a stitched-capture artefact taken mid-scroll. That is unconfirmed, because the original screenshot was not available to re-check.

After the critique fixes, two more phone-fit fixes were made:

- The "Category photo" label wrapped instead of truncating to "Category ph…".
- At 320 px, the Demo tag now wraps under the supplier name and the footer is tighter.

Everything was then re-verified on the final build:

- `test:web`: 86 passed; 17 passed and 3 skipped.
- `record.cjs`: 34 of 34 checks pass.
- 30 of 30 captures clean.
- Scoped ESLint and Prettier pass.

Admin (16 passed, 2 skipped) and acceptance (2 + 2) ran earlier in S78, before the critique and phone-fit edits. Those later edits touch only `/companies`, `/teas` and their CSS, and neither suite covers those routes.

## 8. Owner decisions requested

1. Approve, or give direction on, the directory and catalog visual direction (masthead, district and grade indexes, records, cards, compare).
2. Run `design/assets/s78/OWNER_IMAGE_PROMPTS.md` in native VS Code Codex, or decline generated imagery.
3. Header compaction on phones (affects every route).
4. Per-route font narrowing to reach LCP ≤ 2.5 s (M2).

M2 starts only after approval.
