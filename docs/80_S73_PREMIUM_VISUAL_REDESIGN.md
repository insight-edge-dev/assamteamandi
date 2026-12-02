# S73 premium visual redesign: reference implementation

3 December 2026. Branch `s70/baseline`. Local only: no deployment, provider calls, schema changes or demo-data changes.

**Scope (Part H):** six reference screens, built in the real codebase for owner review before any wider rollout. The remaining routes keep their S70/S71 design until this direction is approved.

## 1. What was wrong (structural causes)

| Symptom                                | Cause in code                                                                                                                                                                                                                  |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Rounded white cards on grey everywhere | Every route wrapped content in `StudioSurface`, panels, or `.panel`/`.section` cards, and then nested further cards inside them. The tea editor nested four levels: surface, editor box, a box per field section, preview box. |
| Predictable compositions               | One header-then-cards template for every product: the homepage was a dark hero card, a tile bento, a spotlight card, a card rail and a CTA card.                                                                               |
| Undersized desktop type                | Display sizes capped near 2.25rem. Section titles were about 1.1rem, the same weight as body labels.                                                                                                                           |
| Empty-looking operational pages        | Metric tiles and empty-state illustrations took the space where real records should be. Dashboards showed counts as chips without hierarchy.                                                                                   |
| Stacked-desktop mobile                 | Tables became tall label/value cards. Filter forms used one full-width field per row.                                                                                                                                          |
| Repetitive pills, icons, borders       | Status pills, icon squares and borders were used for every fact, so nothing carried emphasis.                                                                                                                                  |
| Generic supplier profiles              | A boxed identity card and product cards matching the catalog grid, with no company-page structure.                                                                                                                             |
| CRUD-like Admin                        | A title, a filter form and a list. Detail pages stacked panels with the decision at the bottom.                                                                                                                                |

## 2. Design principles applied

1. **Rules before cards.** Sections are separated by hairlines and full-bleed bands. A card is used only when something is a distinct object, such as a table panel, the editor workbench, the case rail or the decision.
2. **One deliberate dark surface per screen** (forest-950), carrying the highest-emphasis content: the homepage hero and supplier band, the Admin workload figure. Gold is an accent for kickers, step numbers and the primary call to action, not decoration.
3. **Real type scale.** Display at up to 5rem on the homepage and 3.5rem on profiles, section titles at 2–3.25rem with tight tracking, and Bricolage Grotesque for numbers that matter. Instrument Sans stays the interface face; table titles use it for density.
4. **Three composition systems on shared tokens:**
   - **Marketplace (editorial):** full-bleed photography, numbered indexes, asymmetric splits.
   - **Studio (workspace):** a company header, a single divided surface, workspace tables.
   - **Admin (workstation):** dense tables, a dark workload band, a case layout with a sticky decision rail.
5. **Real data only.** Every number on the redesigned screens is computed from live API data. Populated visual states come from explicitly synthetic fixtures ("Preview …" names), served in-test and never written to a database.
6. **Phone compositions are designed, not stacked.**
   - Supplier identity stacks over the cover; homepage index rows drop thumbnails.
   - Admin filters use two columns, and queue cards read as one wrapped label: value line.
   - The Studio workspace table becomes labelled rows.
7. **Purposeful interaction only:** row hover tints, thumbnail scale on the tea index, sticky rails and action bars, focus rings, and `prefers-reduced-motion` respected throughout.

## 3. The six reference screens

| #   | Screen                           | Route                                                                           | What changed                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| --- | -------------------------------- | ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Marketplace homepage             | `/`                                                                             | Full-bleed photographic hero with the search first (focus order unchanged) and a factual ledger (supplier profiles, teas, districts, "Direct, no checkout"). A numbered **tea index** replaces the tile bento, with licensed photos as thumbnails. One dark **supplier band**: the featured supplier with the approved demo mark and catalog lines, plus a directory list. The catalog rail notes that grade images are illustrations. A full-bleed origin split, a "How trade works here" strip stating the platform's real rules, and a manufacturer band with numbered steps and a gold call to action. |
| 2   | Supplier profile                 | `/companies/[slug]`                                                             | Full-bleed cover band (approved demo cover artwork); an overlapping supplier mark (approved demo mark); breadcrumbs, a large name, classification and location; separate status badges; a ruled **fact ledger**; an "About" prose and capability list; **catalog entries** as specification rows (grade illustration, type, demo tag, title link, grade, processing, origin); public media; a sticky contact panel. Demo disclosures and non-contactability are unchanged.                                                                                                                                 |
| 3   | Studio overview                  | `/studio/[id]/overview`                                                         | The company is the page heading (mark or approved logo, name, legal name, city, actions). A **publication rail** shows four steps. **Next steps** is a numbered, prioritised list with To do, Fix or Waiting tags. A **Workspace table** (Total, Live, In review, Needs you) for teas, media, rates and contacts replaces the four metric tiles. A **Publication and trust** rail and reviewer feedback complete it. Counts come from live records.                                                                                                                                                        |
| 4   | Studio tea catalog and editor    | `/studio/[id]/teas`                                                             | A compact header and no outer surface. One table panel with a **segmented status control**, ruled rows and a selected-row marker. The editor is a single **workbench**: tinted header, section links, ruled sections (no nested boxes), a quiet preview rail, and a pinned save bar on every viewport. All fields, labels, APIs and locks are unchanged.                                                                                                                                                                                                                                                   |
| 5   | Admin dashboard and review queue | `/dashboard`, `/product-reviews` (and every queue through the shared component) | **Dashboard:** a dark workload band (total requiring a decision, "Start with …" priority link, distribution bar and legend from real counts), and a **Review queues** board (queue, pending, priority, what stays true while waiting) ordered by need, with clear queues muted. **Queues:** denser rows, sans-serif titles, dates with relative age ("Today", "2 days ago", computed at request time), a sticky table header, two-column phone filters and compact phone cards.                                                                                                                            |
| 6   | Admin review detail              | `/product-reviews/[id]`                                                         | A **case layout**. The main column holds the field-by-field comparison and media. A sticky right rail holds the case facts, the **Decision** panel and the review history. Destructive decisions still confirm in the modal dialog. Approval rules and decision fields are unchanged.                                                                                                                                                                                                                                                                                                                      |

**Shared primitives added:**

- `CaseLayout`, `CaseFacts` and `QueueDate age` in `apps/admin/src/components/queue.tsx`.
- `editorial-home.module.css` and `supplier-profile.module.css` in `apps/web/src/components/marketplace/`.
- A rewritten `overview.module.css`, and an S73 override block in `catalog.module.css`.

## 4. Files changed

**Web:**

- `src/app/page.tsx`
- `src/app/companies/[companySlug]/page.tsx`
- `src/app/studio/[id]/overview/page.tsx`
- `src/app/studio/[id]/teas/page.tsx`
- `src/components/studio/studio-overview.tsx`, `overview.module.css`, `catalog.module.css`
- `src/components/marketplace/editorial-home.module.css`, `supplier-profile.module.css` (new)
- `test/s73-studio-visual.spec.ts` (new)
- `playwright.config.ts` (registers it as a fixture spec)

**Admin:**

- `src/app/dashboard/page.tsx`, `dashboard.module.css`
- `src/app/product-reviews/[[...review]]/page.tsx`
- `src/components/queue.tsx`, `queue.module.css`
- `test/s73-visual.spec.ts` (new)

## 5. Screenshots (`tmp/s73/visual-review/`)

| Screen                      | After                                                                                                                                                                     | Before                                                      |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| 1 Homepage                  | `after/home-desktop.png`, `after/home-mobile.png` (live demo)                                                                                                             | `before/home-*`                                             |
| 2 Supplier profile          | `after/profile-desktop.png`, `after/profile-mobile.png` (live demo)                                                                                                       | `before/profile-*`                                          |
| 3 Studio overview           | `after/studio-overview-chromium.png` (populated fixture, 1440 px), `after/studio-overview-iphone-webkit.png`, `after/studio-overview-live-demo-desktop.png` (real counts) | `before/studio-overview-*`                                  |
| 4 Catalog and editor        | `after/studio-catalog-*.png`, `after/studio-editor-*.png` (fixture)                                                                                                       | `before/studio-catalog-*`                                   |
| 5 Admin dashboard and queue | `after/admin-dashboard-*.png`, `after/admin-queue-*.png` (fixture)                                                                                                        | `before/admin-dashboard-*`, `before/admin-queue-mobile.png` |
| 6 Admin review case         | `after/admin-case-*.png`, `after/admin-case-dialog-*.png` (fixture)                                                                                                       | `before/admin-case-*`                                       |

**Capture notes:**

- `chromium` captures are 1440 px desktop; `webkit` and `iphone-webkit` are iPhone 13 width.
- Full-page captures render pinned bars at their containing block's top edge, because the layout viewport stays at the top of the page. In use, the editor's save bar rides at the bottom of the screen; the separate `studio-editor-*` element captures show it in place.

**How to view populated states:**

- **Web:** with the demo stopped (ports 3100 and 4100 free), run `PLAYWRIGHT_UPSTREAM=fixture pnpm exec playwright test test/s73-studio-visual.spec.ts --headed` in `apps/web`.
- **Admin:** run `pnpm exec playwright test test/s73-visual.spec.ts --headed` in `apps/admin`.
- The Marketplace screens are populated by the existing demo suppliers.

## 6. Testing

| Check                                                                                                | Result                                                                                      |
| ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| TypeScript, ESLint and Prettier (web and Admin source and tests)                                     | Pass. One pre-existing ESLint warning remains in `navigation.tsx`, which S73 did not touch. |
| Web and Admin production builds                                                                      | Pass                                                                                        |
| `PLAYWRIGHT_UPSTREAM=api pnpm exec playwright test` (web: accounts, auth, Marketplace, Studio)       | 86/86, after one assertion was updated to the new catalog title (see below)                 |
| `PLAYWRIGHT_UPSTREAM=fixture pnpm exec playwright test` (web, including the new `s73-studio-visual`) | 16 passed, 2 skipped (the trusted-ingress test, which by design needs a relay fixture)      |
| `pnpm exec playwright test` (Admin, including the new `s73-visual`)                                  | 16/16                                                                                       |
| `pnpm --filter @assam/api test:acceptance` (S60 plus Gate 3; disposable database, cleanup verified)  | 4/4                                                                                         |

**Defects found and fixed during design review:**

- Studio catalog overflowed the phone width: the segmented filter widened its grid track.
- The Studio workspace table rendered stacked cells on desktop, and Next-step arrows wrapped onto their own line.
- The profile mark size override had no effect.
- The profile's "Demo listing" jump bar showed on desktop.
- The profile name was cramped beside the mark on phones.
- The homepage supplier cover showed an empty pattern block.
- The supplier excerpt showed the API's mid-word cut.
- The homepage loading state let the footer show, causing a 0.38 layout shift.

**Test change:** `accounts.spec.ts` now expects the catalog heading "Tea catalog" (exact) instead of "Your tea catalog.". This is the same check against the new copy.

**New checks in the S73 fixture specs:** the Studio workspace counts are computed from the records (5 teas, 3 live, 1 in review), reviewer feedback appears, the editor preview updates without saving, and nothing overflows at desktop or phone width. In Admin, the dashboard total adds up the queue counts (17), queue rows show relative ages, the case shows changed fields and history, and the reject dialog opens and closes with Escape.

## 7. Performance

Local production build, Chromium, measured with `node tmp/s70/perf.cjs` (KB transferred, ms; full table in `tmp/s73/perf.txt`). These are measurements, not Lighthouse scores.

| Page             | View    | Images | Total | LCP |   CLS | S70 total and CLS |
| ---------------- | ------- | -----: | ----: | --: | ----: | ----------------- |
| Home             | desktop |   1659 |  2099 | 584 | 0.023 | 1906, 0           |
| Home             | mobile  |    818 |  1262 | 676 |     0 | 1751, 0           |
| Supplier profile | desktop |    463 |   893 | 220 | 0.001 | 889, 0.001        |
| Supplier profile | mobile  |    139 |   569 | 312 |     0 | 566, 0            |

**Notes:**

- The desktop homepage adds about 190 KB of lazy thumbnails (the tea index and supplier cover).
- The mobile homepage is about 490 KB lighter, because it loads the portrait hero crop and skips the index thumbnails.
- JavaScript is unchanged at 152–168 KB.
- The residual 0.023 desktop shift is the hero copy reflowing once fonts settle.
- Admin pages were measured in S71 at about 150 KB JS and 355 KB total; S73 adds only CSS and a small server component.

## 8. Remaining work and rollout plan (after owner approval)

**Not done in S73 (by design, Part H):**

- Every other route keeps its S70/S71 design.
- Codex was not used: its reported quota reset (3 December, 22:28 IST) had not been confirmed, so no call was made.
- No image generator was used, and no new imagery was created. All photos are the existing licensed Wikimedia set, and tea and supplier visuals are the existing demo SVG artwork, labelled as illustrations.

**Proposed rollout, in order:**

1. **Marketplace discovery:**
   - `/companies` directory: editorial header and ruled supplier rows like the homepage directory.
   - `/teas` catalog: catalog entries in the profile's specification-row style, with a grid toggle.
   - Tea detail: cover-band header and a spec sheet.
   - `/categories/*` and `/regions/*`: full-bleed photo headers.
2. **Marketplace content:** `/rates` (dense rate board), `/learn` (editorial article layouts), sign-in and buyer account (Studio-style company header for the buyer, workspace table for contact history).
3. **Studio:**
   - Business profile and specializations: a workbench editor like the tea editor.
   - Media (asset table with thumbnails), rates (the catalog table pattern), contacts (the channel manager inside the workspace surface), evidence (case-style layout).
   - `/studio` business list: company rows.
   - Retire `StudioSurface` route by route.
4. **Admin:**
   - Apply `CaseLayout` to application, change, media, rate and verification details.
   - Give manufacturer and Knowledge Hub lists the dense queue treatment.
   - Company detail: case layout.
   - Taxonomy: inline editable table.
5. **System:**
   - Promote the S73 type scale and section rules into `ds.module.css` tokens.
   - Remove superseded S70 classes once no route uses them.
   - Rerun the 8-width matrix, the keyboard pass and performance after each stage.
