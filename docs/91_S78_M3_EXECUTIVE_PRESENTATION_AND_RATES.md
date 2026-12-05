# S78 M3: Executive Presentation Cleanup, Wholesale Rate Board and Admin Price Management

Date: 5–6 December 2026. Branch `s78/marketplace-first`, built on `6907acb`. **Implemented and tested locally. Nothing was pushed or deployed. Owner visual review is still required.**

**The ingestion is blocked; the feature is not.** The rate board, Admin management, API, migration and homepage section are implemented and tested. No rows from the external source were imported, because permission to reproduce them has not been established (§7). Until that is resolved, the local demo shows the honest empty state.

> **Update (M3.1, 6 December 2026):** for the 7 December presentation, local development now falls back to a ten-row owner-supplied snapshot when no reference rate is published. The snapshot is disabled in test, staging and production, and steps aside once Admin publishes data. See `docs/92_S78_M3_1_PRESENTATION_RATES.md`.

## 1. Summary

| Area                    | Result                                                                                                                                                                                                                              |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P1 presentation cleanup | Development-facing text was removed from every public route. Generated images carry a short "Concept visual" tag and photographs carry "Representative image". Provenance stays in the asset manifest and the footer image credits. |
| P2 `/rates`             | A new External Wholesale Reference Board sits above the supplier quotes, which keep their own section and behaviour. It has a masthead summary, filters, a ₹ table, expired handling, an explainer and source attribution.          |
| P3 Admin                | "Wholesale reference rates" management: list, search, filter, sort, add, edit, public preview, publish, unpublish, archive, restore, CSV import (check first, then import as drafts, then publish the batch), and change history.   |
| P4 reference data       | **0 rows imported.** Permission to reproduce the source's rows is not established, so the workflow is ready but ingestion is blocked.                                                                                               |
| P5 homepage             | A "Wholesale Tea Rates" section shows up to 10 persisted, currently valid records, never padded, with an empty state. It sits after the tea sections and before "How contact works", and links to `/rates`.                         |
| P6 polish               | Compact phone header (56 px). The district diagram wraps instead of clipping. Verification labels always name the business. Homepage counts identify demo listings. The `/rates` table reflows below 1024 px.                       |
| Tests                   | API integration 101/101, API unit 100/100, web API-mode 98/98, web fixture 17 passed and 3 skipped (unchanged), Admin 22 passed and 2 skipped (pre-existing), demo QA 110/110.                                                      |

## 2. P1: what was removed, and what disclosure was kept

Removed from public routes:

- The "Preview · Local development build" strip in the footer, along with its CSS.
- The long generated-image captions (for example "Generated scene of an imagined tasting room…"), the repeated "Illustrative image" paragraphs, the per-image hover tooltips, the "not this tea" notes and "Editorial illustration, simplified."
- The field guide's "Platform guide · not a published article" badge. It is now "Assam Tea Mandi guide", with a shorter lede.
- "General guide · illustrative images" on tea pages. It is now "General guide · concept visuals".

Kept, and made consistent:

- **A short visible tag on every generated image:** "Concept visual". Licensed photographs say "Representative image". The QA script checks that every `/images/s78/gen/` image on seven routes has its tag.
- **The footer "Image credits" disclosure:** "Images labelled 'Concept visual' were created for Assam Tea Mandi and do not show any listed supplier, premises or product. Representative photographs are credited below." The photograph credits are unchanged. Generator provenance stays in `design/assets/s78/manifest.json`.
- **Page-level notes:** the supplier directory and profile say representative images show the kind of leaf, not the supplier's own tea. The demo profile says "This demo company has no photographs or documents."
- **Demo identification:** demo suppliers keep their "Demo" labels. The homepage count note now says how many listings are demo records (§6).
- **Unchanged:** security, privacy, legal, contact-privacy and error copy. Publication approval and business verification remain separate facts. `/design-lab` still returns `notFound()` in production and is `noindex`. The `/preview` navigation appears only on preview paths in development.

The automated check fails on any of these strings appearing on `/`, `/companies`, `/teas`, `/rates`, a supplier profile, two tea pages or `/learn`: "Local development build", S70–S79 labels, Codex, Midjourney, DALL·E, ChatGPT, "image model", "AI-generated", "Generated scene", "imagined", "Illustrative image", fixture, lorem. All routes pass.

## 3. Data model and API

### Migration

`apps/api/prisma/migrations/202612050001_reference_rates` is additive and runs in a single transaction.

**`ReferenceRate`**

- Source: name, `http(s)` URL.
- Optional lot code and optional tea type (FK).
- Grade code and optional grade name.
- `priceInrPerKg` as `Decimal(12,2)`; optional `quantityKg` as `Decimal(14,3)`.
- The source's own quality note and an editorial note.
- Dates: `observedOn`, `validFrom`, `validUntil`.
- Status: `DRAFT`, `PUBLISHED` or `ARCHIVED`; `lockVersion`; `publishedAt`.
- Import link, `importKey` (unique), creator and updater.

**`ReferenceRateEvent`** is an append-only audit record holding the action, actor and a JSON diff. A database trigger rejects `UPDATE` and `DELETE`.

**`ReferenceRateImport`** stores a file checksum (unique), the actor and counts.

**Database CHECK constraints:**

- price > 0 and not NaN;
- quantity null or > 0;
- `validFrom ≤ validUntil`;
- `PUBLISHED` requires `publishedAt`;
- the source URL must start with `http://` or `https://`;
- import counts must be consistent;
- the checksum must be hex.

There are no relations to companies, products or supplier rates, so reference prices cannot be tied to a supplier, fictional or otherwise.

**Migration safety:**

- The migration first passed in an isolated database: all 20 migrations deployed, every constraint was rejected as expected, the trigger blocked update and delete, and the database was then dropped.
- The local demo database `assam_tea_mandi_s61b_29ee0b7e1d7d6dbf` was backed up with `pg_dump -Fc` to `tmp/s78/db-backups/…-2026-12-05T17-08-16-306Z.dump` (268 KB).
- `prisma migrate deploy` then applied only this migration.
- No demo records were changed or seeded.

### Public API

`GET /v1/reference-rates` is a public, `no-store` endpoint.

- Query: `q`, `grade`, `type`, `source`, `min`, `max` (whole rupees), `period=current|past`, `sort=recent|price-asc|price-desc|grade`, `page`, `limit ≤ 100`.
- "Current" means published and today (Asia/Kolkata) falls within `validFrom..validUntil`. "Past" means published with `validUntil < today`. **An expired row is never returned as current**, and each item carries `current: boolean`.
- The response includes a period summary: total, lowest and highest price, latest observed date, validity span, sources, grades and tea types.
- Drafts and archived rows are never public.
- The endpoint uses the same environment gate as supplier rates.

### Admin API

All Admin routes are under `/v1/admin/reference-rates`. They use `AdminBridgeGuard` plus an explicit `AdminAccess` grant on every request.

| Routes                                                    | Purpose                             |
| --------------------------------------------------------- | ----------------------------------- |
| `GET /`, `GET /options`, `GET /:id` (with history)        | Read                                |
| `POST /`, `POST /:id/edit`                                | Create and edit, with `lockVersion` |
| `POST /:id/publish`, `/unpublish`, `/archive`, `/restore` | State changes                       |
| `POST /imports` (dry run or commit; 10 per minute)        | CSV import                          |
| `POST /imports/:id/publish`                               | Publish a batch                     |

Behaviour:

- Edits use optimistic locking (409 on conflict).
- A rate that has expired cannot be published or kept published as current (422).
- Archived rates must be restored before editing.
- Every change writes an event, and edits record a before/after diff.
- Money is handled as decimal strings end to end.
- Text fields reject markup, control characters and spreadsheet-formula prefixes.
- Validity is limited to 92 days, and the observed date cannot be in the future.

OpenAPI and the generated contracts were regenerated: 10 paths were added and none removed.

## 4. How to update rates in Admin

1. Sign in to Admin and open **Directory and content → Wholesale reference rates**.
2. **One rate:** choose **Add a rate**. Enter the source name and address, the date observed, the lot (optional), the grade code, the price in ₹ per kg, and the valid from and valid until dates. The rate is saved as a **private draft**. Open it, check the **public preview**, tick the confirmation and choose **Publish**.
3. **Many rates:** choose **Import CSV**. Paste or upload rows using the template header shown, then choose **Check file**. Nothing is saved at this stage: errors are listed by line and field. Then choose **Import N new rates as drafts**.
   - Rows whose source, lot and observed date match an existing record are skipped as duplicates.
   - Re-submitting an identical file is refused.
   - From the result, open the batch, tick "I checked these N drafts against the source", and choose **Publish batch**. Drafts whose validity has already ended stay unpublished.
4. **Corrections:** edit a published rate directly. The change appears on the public board on the next request, and the history shows who changed what.
5. **Removal:** use **Unpublish** to make it a private draft again, or **Archive** to hide it everywhere. **Restore as draft** brings an archived rate back.
6. Rates drop out of "current" automatically the day after "valid until". They remain under **Expired** on the board.

Supplier-published rates are still reviewed separately in **Rate Reviews**. That queue and its rules are unchanged, and the integration test confirms supplier rates are unaffected.

## 5. Attribution and validity on the public surfaces

- **`/rates` masthead**
  - Title "Assam Tea Wholesale Rates", with "Explore published tea prices by grade, source and date."
  - A summary of the selected period: latest observed date, validity span, lowest and highest ₹/kg, and the number of entries.
  - The summary is never calculated from a filtered subset.
- **Source strip**
  - The source name and host, linked with `rel="noopener noreferrer nofollow"`.
  - Wording: "Prices a third-party seller published for its own lots, recorded as dated references. They are not quotes from suppliers listed on Assam Tea Mandi, not auction averages, and not stock available here."
- **Table**
  - Columns: Grade | Lot / reference | Source | Price/kg | Quantity (shown only when any row has one) | Date / validity, with a "Valid" or "Expired" tag | Details.
  - Details holds the observed date, tea type, the source's own description, an editorial note and the source link.
  - Below 1024 px each row becomes a compact record, so there is no sideways scrolling.
- **Controls** (server-rendered, no JavaScript needed)
  - Visible: search, grade code and order.
  - Under **More filters**: type of tea, source, and a ₹ range.
  - Also a "Valid today / Expired" choice, **Update board** and **Reset**.
  - Labels are explicit and distinct from the supplier filters.
  - An inverted price range shows an alert, and the supplier board is unaffected.
- **States**
  - Empty: "No reference prices are valid today", with a link to expired references.
  - No matches: "No references match these filters", with a reset link.
  - API failure: "Reference prices could not be loaded", with the supplier quotes still shown.
- **Explainer:** "Reading these rates" covers the per-kg meaning, why grades differ, reference versus quote, and how to talk to a supplier.
- **Homepage:** up to 10 current records showing source, observed date and validity, and the note "References are not quotes from suppliers listed on Assam Tea Mandi". Then "View all wholesale rates".
- **Never present:** a cart, "Buy now", checkout, or any copying of the source's photographs or design.

## 6. P6 polish

- **Mobile header:** the bar is 56 px below 1024 px (was 64 px), with a 1.7 rem mark. The desktop header is unchanged. QA confirms it is at most 58 px at 390 px.
- **District diagram:** on narrow containers the stops now wrap instead of scrolling sideways, which had clipped the last district at the screen edge. QA confirms no clipped stops at 8 widths.
- **Verification wording:** "Not verified" became "Business not verified", and "Verified business" became "Business verified", in records, cards and the homepage lead. A verification badge can no longer be read as publication status.
- **Demo counts:** the homepage register now reads "8 of 9 supplier listings are demo records with fictional details, and are labelled as demo wherever they appear." This is the local demo today. The Grades count shows "+" when the counted page is partial, instead of a possible undercount.
- **No-JavaScript:** `/rates` used a route-level `loading.tsx`. Without JavaScript this left the board hidden behind "Loading listings…", the same defect M1 fixed on `/companies` and `/teas`. The boundary was removed, so the first response contains the board.
- **Filter density:** only three reference controls show by default; the rest are under "More filters". The supplier filters still appear only when quotes exist or a filter is active.
- No identity marks, images or demo records were changed, and no non-demo suppliers were added.

## 7. P4: verified import count and the blocked ingestion

**Verified rows imported: 0.**

- The source page ("Assam Tea Sellers", `https://www.assamteasellers.in/assam-tea-weekly-price.php?lang=en`) was checked. It publishes a bulletin dated 2 December 2026, valid 2–8 December, with a next update on 9 December and a range of ₹157–₹370 per kg.
- Ten rows (ATS01–ATS10) were transcribed and checked for this review.
- The brief allows importing rows only if reproduction is authorised. No licence, terms or written permission covering that was found or supplied. The rows were therefore not imported and are not committed anywhere in the repository.

To unblock, any one of these works:

- (a) the owner confirms written permission from the source;
- (b) the owner chooses a source whose terms allow reproduction;
- (c) the owner enters prices they hold the rights to.

After that, an administrator imports at most 10 rows through **Import CSV**. The import is idempotent: the same lot and observed date are skipped, and an identical file is refused.

The local demo board currently shows the empty state, and the homepage section shows "No reference prices are valid today…". The populated screenshots below come from synthetic fixtures in the disposable test database ("Fixture Price Bulletin", `prices.example.test`, lots FX01–FX12).

## 8. Screenshots (local, not committed)

- **Populated board**
  - `tmp/s78/m3/rates-board-chromium.png` (1280 px)
  - `tmp/s78/m3/rates-board-iphone-webkit.png` (390 px)
- **Homepage section**
  - `tmp/s78/m3/home-rates-chromium.png`
  - `tmp/s78/m3/home-rates-iphone-webkit.png`
- **Admin**
  - `tmp/s71/fixtures/reference-rate-list-{chromium,webkit}.png`
  - `tmp/s71/fixtures/reference-rate-detail-{chromium,webkit}.png` (preview, record, publication and change history)
  - `tmp/s71/fixtures/reference-rate-import-check-{chromium,webkit}.png`
- **Demo routes:** `tmp/s78/shots/m3/` holds 36 captures. These cover `/`, `/rates`, a supplier profile and a tea page at 1440, 1024, 768, 430, 390, 375, 360 and 320 px in Chromium, plus 390 px in WebKit. All had 0 horizontal overflow, 0 broken images and 0 console errors.

## 9. Verification

| Check                                                         | Result                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| API integration (`pnpm --filter @assam/api test:integration`) | 12 suites, **101/101**. Includes `reference-rates.integration-spec.ts` (6 tests): auth (401, revoked grant 403), invalid input, lifecycle and audit (event table immutable), expiry, filters and sorts, CSV dry run, errors, duplicate file 409, overlap skip, batch publish, and supplier rates unchanged.                                                                                                                               |
| API unit                                                      | 11 suites, **100/100**                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Web, API mode (`pnpm test:web`)                               | **98/98** (86 existing plus 12 new in `reference-board.spec.ts`, Chromium and iPhone WebKit)                                                                                                                                                                                                                                                                                                                                              |
| Web, fixture mode                                             | **17 passed, 3 skipped**, the same as before. `public-rates.spec.ts` passes against the new page.                                                                                                                                                                                                                                                                                                                                         |
| Admin Playwright                                              | **22 passed, 2 skipped** (the `trusted-ingress` skips predate this work). New `reference-rates.spec.ts` (3 tests × 2 engines): add, rejected input, confirmation-gated publish, edit with diff history, archive, CSV errors, import once and duplicate refused, batch publish, and 403 redirects to `/unauthorized` with no writes.                                                                                                       |
| Demo QA (`tmp/s78/m3-checks.cjs`)                             | **110/110**. Covers: no dev text; concept-visual tags; no broken images; target sizes; one h1 per route; header height; homepage section order, copy, persisted count match and link; demo note; `/rates` structure; no cart; 8-width overflow for `/`, `/rates` and the profile; district diagram clipping; no direct contact links; credits; no-JS home and `/rates`; reduced motion on 5 routes; keyboard focus rings; no page errors. |
| Typecheck, lint, format                                       | Web and Admin typecheck pass. ESLint (`--max-warnings 0`) is clean on apps and packages. Prettier is clean on changed files. Root `pnpm lint` still reports pre-existing errors in `.agents/skills/impeccable` and `design/assets/s78/prep-images.cjs`, outside this work.                                                                                                                                                                |
| Contrast                                                      | The board uses the existing forest, ink and muted tokens on ivory. Measured: muted `#55625b` on ivory 6.07:1 and on parchment 5.57:1; brass-ink eyebrows 6.22:1; state tags (forest on sage) 9.51:1. No new colour pairs fall below 4.5:1.                                                                                                                                                                                                |

### Performance

Measured on a phone profile at 390 px, with 4× CPU and network throttling; each figure is the median of 3 runs.

| Page                   | LCP             | CLS | Transfer | Note                          |
| ---------------------- | --------------- | --- | -------- | ----------------------------- |
| `/`                    | 3.07 s / 3.21 s | 0   | 1,008 KB | M2: 2.52 s, CLS 0.039, 921 KB |
| `/rates` (empty)       | 3.43 s          | 0   | 686 KB   | LCP is the header band        |
| Supplier profile       | 2.56 s          | 0   | 878 KB   | M2: 1.98 s                    |
| `/companies` (control) | 2.52 s          | 0   | 617 KB   | M2: 1.94 s, identical bytes   |

**This machine was slower during this run.** The control page, which M3 barely touched, slowed by 0.58 s with byte-identical transfer, and TBT rose from 534 to 995 ms. The homepage LCP change is within that drift and cannot be attributed to M3.

**The homepage image set is unchanged.** The diff adds no `img`, `picture`, `src` or preload. The higher image bytes come from the perf script's throttled scroll-through: on a page 437 px taller, more lazy images finish loading inside the measurement window. CLS on the homepage improved to 0.

The 2.5 s mobile LCP target is **still not met** on `/` or `/rates`.

## 10. Regressions checked and remaining issues

- Supplier rate review, contact privacy, the purpose requirement, publication and verification states, tenant isolation, auth and session boundaries, Studio and Buyer Account: unchanged and covered by the existing suites, which all pass. Admin changes are limited to the new section and its nav entry.
- **Known limitation:** when Admin rejects a manual save (for example a zero price), the form comes back with the error but **empty**, so the editor must re-enter the values. CSV import keeps its input. Preserving field values is a follow-up.
- **Known limitation:** the reference board's period summary describes the whole selected period (current or expired), not a filtered subset. This is by design but worth noting.
- The `/rates` route-level loading skeleton was removed for no-JS correctness, so slow responses show the browser's own progress indicator.
- **Not verified:**
  - a real screen-reader pass (NVDA and JAWS are not installed);
  - live staging or production behaviour;
  - the source's reproduction terms (§7).
- **Decisions:** D-11 remains Open for supplier-published prices. The scope note for admin-published external references is recorded in `docs/11_DECISIONS.md`.

Automated success is not visual approval. Owner review of `/rates`, the homepage section and the Admin screens is required.
