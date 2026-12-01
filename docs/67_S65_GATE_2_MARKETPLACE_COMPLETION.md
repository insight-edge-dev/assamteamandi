# S65 Gate 2: Marketplace completion

1 December 2026. The owner approved the Gate 1.1 visual direction (homepage, supplier discovery, buyer dashboard). Gate 2 applies that design system to every remaining public Marketplace route. Nothing was redesigned. The Gate 1.1 elements carry over unchanged:

- Bricolage Grotesque and Instrument Sans.
- Forest green with controlled gold, on white and cool-neutral surfaces.
- Phosphor icons and the licensed photography.
- The header, footer and search/filter interactions.

Gates 3–6 have not started. **Gate 3 needs separate owner approval.**

## Routes completed

| Route group                | Path                                          | Notes                                                                                                                                                                                                  |
| -------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A. Manufacturer profile    | `/companies/[companySlug]`                    | Identity band with real mark or initials; verification and Demo badges; facts row; About, Capabilities, Tea catalog, Public media; protected contact aside, plus a mobile "Contact supplier" jump link |
| B. Tea catalog             | `/teas`                                       | Same discovery layout as suppliers: search, tea-type chips, facet rail (desktop) or Filters sheet (mobile), sort, active-filter chips, pager                                                           |
| C. Tea detail              | `/companies/[companySlug]/teas/[productSlug]` | Specimen panel (photo, or grade on a type tint with "No product photo supplied"); key facts; specifications; product media; supplier panel and contact options                                         |
| D. Rates directory         | `/rates`                                      | Labelled filter bar, informational note, quote cards (price or "Request price", minimum, validity, last confirmed), empty state                                                                        |
| E. Rate detail             | `/rates/[id]`                                 | Status badge, price hero, facts panel, SKU and notes, View supplier / View tea, contact options tied to the rate                                                                                       |
| F. Regions                 | `/regions/[slug]`                             | Banner header, live company and tea counts, river diagram with the current station marked, companies list and tea grid                                                                                 |
| G. Categories              | `/categories/[slug]`                          | Same template as regions. Black, green and white use their licensed category photographs; others have no photograph                                                                                    |
| H. Knowledge Hub directory | `/learn`                                      | Labelled search, category and tag filters; article cards (cover or leaf fallback); empty states for no articles, no matches and an empty page                                                          |
| I. Article detail          | `/learn/[slug]`                               | Reading column, tags, sources, related articles, back link. JSON-LD and its `<` escaping are unchanged                                                                                                 |
| J. Shared states           | all                                           | Loading skeleton, empty block, restricted (contact options), not-found and error pages, and listing-unavailable / invalid-filter states                                                                |

## Components

New:

- `components/ds/discovery.tsx` (+ `discovery.module.css` product grid): the generic discovery layout and skeleton, plus `hrefFor` for URL-preserving filter links. It drives both `/companies` and `/teas`.
- `components/ds/detail.tsx` and `detail.module.css`:
  - `Crumbs`, `EmptyBlock` and `Gallery`, plus the `indiaDate` formatter.
  - Shared detail, rate, article and empty-state styles.

Rewritten on the design system:

- `components/ds/supplier-discovery.tsx`: `SupplierDiscovery` and `TeaDiscovery`.
- Routes: the profile, tea detail, rates, rate detail, Knowledge Hub directory and article pages.
- Components: `discovery-landing.tsx` (regions and categories), `rate-facts.tsx`, `contact-options.tsx` and `knowledge-card.tsx`.
- Shared states: `ui.tsx` (`Unavailable`), `loading-state.tsx`, `not-found.tsx`, `error.tsx` and `learn/(directory)/loading.tsx`.

Finishing changes in this gate:

- **Footer logo boundary:** `--ds-emblem-field` is now `#014725`, the exact field colour of `reverse.png`. The artwork is not altered and there is no visible box (on-dark text contrast 10.04:1).
- **Touch targets:** every interactive control is now at least 44px tall. This covers chips, facet links, sort, active filters, landing count links, article tags, header links, the header search, the Studio button, footer links, product-card supplier links, the tea-detail byline link and the account step actions.
- **Phone product cards:** below 30rem the specimen area is 2:1 instead of 5:4. A 24-tea catalog no longer runs past 11,000 px on a phone.
- **Header Search link:** `/#home-search` now focuses the homepage search field. Fragment navigation alone does not focus inputs.
- **Duplicate live regions:** the discovery empty state no longer carries `role="status"`, so only the result count is announced.

## Data integration

- Every route uses the existing public API and contracts. There are no API, Prisma, migration or security changes.
- Only published data is shown:
  - Logos, photos and certifications appear only when published.
  - Without them, the page says so ("Photography has not been supplied for this listing.", "No product photo supplied").
  - No stats, prices, articles or certifications are invented.
- The main database has **0 rates and 0 articles**, so `/rates` and `/learn` show their empty states.
- The populated layouts were checked against `tmp/s61b-b/visual-fixture.cjs`:
  - It is an in-memory synthetic API on 4199, labelled "Visual fixture…", and proxies everything else to the demo API.
  - It is served through a second Marketplace on 3199.
  - Nothing was written to any database.
- Contact stays login-gated and is unchanged. Demo suppliers keep "This is a fictional demo company. It cannot be contacted."
- The preview notice, Demo labels and photography credits remain.

## Responsive and accessibility results

- **QA matrix** (`tmp/s67/qa-matrix.cjs`): 13 route states × 8 widths (320, 360, 375, 390, 430, 768, 1024, 1440) × Chromium and iPhone WebKit, for 208 page checks.
  - No horizontal overflow; exactly one `h1` per page; no broken images.
  - No touch targets under 44px. Stretched-card links count as their whole card.
  - Three WebKit checks logged "access control checks" errors. These are prefetches cancelled by the next navigation; reloading those pages and leaving them idle logs nothing.
  - Results: `tmp/s67/qa-matrix.json`, `tmp/s67/qa-matrix.log`.
- **Keyboard** (`tmp/s67/keyboard.cjs`): 545 tab stops over 9 routes at 390 and 1440 px in both engines. Every stop is visible with a focus indicator; for stretched cards the whole card is outlined.
- **Long names:** the fixture's long rate and article titles wrap at 320 px; supplier names wrap in rows and cards.
- **Impeccable detector:** clean (`[]`) on all 25 changed files. Automatic design hooks remain off.

## Regression results

| Check                                             | Result                                                                                                            |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| TypeScript (`@assam/web typecheck`)               | Pass                                                                                                              |
| ESLint (`apps/web/src`, `apps/web/test`)          | Pass, 0 warnings                                                                                                  |
| Prettier (`apps/web/src`, `apps/web/test`)        | Pass                                                                                                              |
| Web production build                              | Pass                                                                                                              |
| Phase 1 Marketplace spec (api mode, both engines) | **30/30 passed** after update                                                                                     |
| Rates and Knowledge fixture specs                 | 4/4 passed                                                                                                        |
| S60 cross-application acceptance                  | Passed; disposable database cleanup verified                                                                      |
| Five local roles (`tmp/s61b/manual-access.cjs`)   | Passed in Chromium and iPhone WebKit                                                                              |
| Admin coverage (`tmp/s61b/admin-coverage.cjs`)    | Passed; buyer and owner sessions rejected by Admin                                                                |
| Data invariants                                   | 8 demo manufacturers (+ training company), 24 teas, 19 migrations, 4 reservations; 0 rates, 0 articles in main DB |

The Phase 1 spec (`apps/web/test/marketplace.spec.ts`) was updated for the approved UI, not deleted. It still asserts:

- search, URL filters, clearing filters and empty states;
- menu dismissal and the search-focus handoff;
- keyboard focus outlines;
- profile media loading, product detail and contact privacy;
- pagination keeping the query;
- fit and brand fonts at all 8 widths.

Only selectors, headings and expected font families changed.

When the spec runs against a standalone API, start that API with `API_BASE_URL=http://127.0.0.1:4100`, because media URLs follow that value.

## Screenshots

All are in `tmp/s67/screens/`. Desktop is Chromium at 1440 px; mobile is iPhone WebKit at 390 px. Each page is full-length and was scrolled through before capture.

| Screen                      | Desktop                                | Mobile                               |
| --------------------------- | -------------------------------------- | ------------------------------------ |
| Manufacturer profile        | `profile-desktop-1440.png`             | `profile-mobile-390.png`             |
| Tea catalog                 | `teas-desktop-1440.png`                | `teas-mobile-390.png`                |
| Tea detail                  | `tea-detail-desktop-1440.png`          | `tea-detail-mobile-390.png`          |
| Rates (fixture-populated)   | `rates-fixture-desktop-1440.png`       | `rates-fixture-mobile-390.png`       |
| Rates (real, empty)         | `rates-empty-desktop-1440.png`         | `rates-empty-mobile-390.png`         |
| Rate detail (fixture)       | `rate-detail-fixture-desktop-1440.png` | `rate-detail-fixture-mobile-390.png` |
| Region                      | `region-desktop-1440.png`              | `region-mobile-390.png`              |
| Category                    | `category-desktop-1440.png`            | `category-mobile-390.png`            |
| Knowledge Hub (fixture)     | `learn-fixture-desktop-1440.png`       | `learn-fixture-mobile-390.png`       |
| Knowledge Hub (real, empty) | `learn-empty-desktop-1440.png`         | `learn-empty-mobile-390.png`         |
| Article (fixture)           | `article-fixture-desktop-1440.png`     | `article-fixture-mobile-390.png`     |
| Not found                   | `not-found-desktop-1440.png`           | `not-found-mobile-390.png`           |

To recapture them:

1. Start the demo.
2. Start the fixture with `node tmp/s61b-b/visual-fixture.cjs`.
3. Start a second Marketplace on 3199 pointed at 4199.
4. Run `node tmp/s67/screens.cjs`.

## Remaining defects and limits

- **No real data for rates or articles:** neither has been published locally, so their populated layouts are verified only with synthetic fixtures.
- **No photography for demo suppliers:** profiles and teas show truthful fallbacks. The only public media is a fictional monogram.
- **WebKit console noise:** WebKit logs cancelled prefetches during fast navigation. This is browser behaviour, not an app error.
- **Prettier warning:** `docs/11_DECISIONS.md` had a Prettier warning before this gate. It was left untouched.
- **Out of scope:** dark mode, Studio, Admin and account redesign belong to later gates. The account step buttons got only the 44px target fix.

## Gate 3

Gate 2 is complete and verified locally. Gate 3 can start once the owner approves it. Gate 3 was not started in this session.
