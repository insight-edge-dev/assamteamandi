# S78 M3.1: Wholesale Prices Visible for the Executive Presentation

Date: 6 December 2026, for the 7 December presentation. Branch `s78/marketplace-first`, built on `6598d61` (M3). **Implemented and tested locally. Nothing was pushed or deployed. Owner visual review is still required.**

## 1. What changed

- **One shared local-demo snapshot** of ten published Assam Tea Sellers references now lives in the API service layer. The homepage, `/rates` and any future Flutter client read it through the same `GET /v1/reference-rates` endpoint, with the same filters, sorting and paging.
- **Homepage:** the rate board now sits directly below the hero, before "Start from the leaf". It is titled "Assam Tea Wholesale Rates" and shows:
  - the subtitle and a source line, "Assam Tea Sellers · 2–8 Dec 2026";
  - a price range calculated from the rows;
  - all ten grades, lots and ₹/kg prices;
  - the third-party disclosure;
  - a "View All Wholesale Rates" button linking to `/rates`.
  - Each row links to `/rates`, filtered to its grade.
- **`/rates`:** no code change was needed. The board fills from the API, so all ten rows appear by default, and search, grade filter and sorting all work. The supplier quote section is unchanged.
- **Phone `/rates` records** are more compact: the Details toggle shares a line with the lot. An open Details panel spans the full width.

## 2. Snapshot data

Location: `apps/api/src/rates/reference-rate-snapshot.ts`.

| Lot   | Grade  | ₹/kg |
| ----- | ------ | ---- |
| ATS01 | BPS    | 176  |
| ATS05 | BOP    | 370  |
| ATS22 | BOPSM  | 257  |
| ATS39 | BOPSM1 | 166  |
| ATS40 | BP     | 257  |
| ATS49 | BP1    | 159  |
| ATS50 | PF     | 308  |
| ATS54 | PF1    | 177  |
| ATS55 | OF     | 230  |
| ATS64 | D      | 227  |

Shared metadata:

- **Source:** Assam Tea Sellers, <https://www.assamteasellers.in/assam-tea-weekly-price.php>.
- **Dates:** published 2 Dec 2026; valid 2–8 Dec 2026 inclusive, by the Asia/Kolkata date.
- **Units:** INR per kg.
- **Not invented:** no supplier ownership, stock, image, certification or purchase link.

**From 9 December the rows appear only under "Expired".** The homepage then shows its empty state.

## 3. Safety rules

**Development only.** The snapshot is served only when all three conditions hold:

- `DEPLOYMENT_ENV=development`;
- `NODE_ENV=development`;
- `REFERENCE_RATE_SNAPSHOT` is not `disabled`.

It is off in test, staging and production, and when NODE_ENV is undefined. A unit test matrix covers each case. Separately, production already returns no reference rates at all.

**Steps aside for real data.** The snapshot is used only when the database has **zero** published reference rates. As soon as Admin publishes one record, only database records are returned. An integration test covers this, so the two sources can never be duplicated.

**Never written to the database.** The snapshot is never stored in `ReferenceRate` or the supplier quote table. Admin can still create, import, publish and replace data as before.

**Flagged in the API.** The response carries `snapshot: true|false`, which is documented in OpenAPI and the generated contracts.

## 4. Source verification and licensing

- Only ATS01 and ATS05 were checked independently against the source page, during M3.
- The other eight rows come from the owner's M3.1 brief.
- The owner authorised displaying these rows in a local presentation.
- **Reproduction rights for production are still not confirmed** (see M3 §7). The production gate is the safeguard.

## 5. Verification

| Check                                                                                    | Result               |
| ---------------------------------------------------------------------------------------- | -------------------- |
| API unit (includes 4 new snapshot tests)                                                 | 104/104              |
| API integration (includes the new fallback and step-aside test)                          | 102/102              |
| Web Playwright, API mode                                                                 | 98/98                |
| Web Playwright, fixture mode                                                             | 17 passed, 3 skipped |
| Admin Playwright                                                                         | 22 passed, 2 skipped |
| Demo checks at 1440, 1024, 768, 430, 390, 375, 360 and 320 px (`tmp/s78/m31-checks.cjs`) | 111/111              |
| Web, Admin and API typecheck; ESLint; Prettier on changed files                          | Clean                |

The demo checks cover:

- **Homepage:**
  - the board follows the hero directly, and "Start from the leaf" follows the board;
  - exactly ten unique rows, with exact grades and prices;
  - the range ₹159–₹370 across 10 grades;
  - the source line and link.
- **`/rates`:** ten unique rows with exact prices; lot search (ATS54); grade filter (BOPSM); price sorting in both directions; nothing listed as expired while the rows are valid.
- **Overflow:** none at any width, including with a Details panel open.
- **Navigation:**
  - "View All Wholesale Rates" opens `/rates`;
  - a homepage row opens the filtered board;
  - keyboard focus is visible on the rows.
- **No JavaScript:** the homepage and `/rates` both show ten rows.
- **Content on `/rates`:** attribution and disclosure are present, the supplier section is intact, and there is no cart or "Buy now".

Screenshots are local and not committed. They are in `tmp/s78/m31/`:

- hero plus board at 1440, 1024, 768, 390 and 320 px, plus 390 WebKit;
- the full `/rates` page at the same widths.

**Not verified:**

- a real screen-reader pass;
- staging or production behaviour.

Automated success is not visual approval.
