# S61B Checkpoint B: Marketplace rollout

1 December 2026. The R5.1 design is now used on every public Marketplace route. The routes use the existing API calls, URL parameters, publication rules and contact protection. Only the presentation changed. The owner still needs to review the running Marketplace before the visual direction counts as approved.

## Route status

| Route                                           | Status   | Notes                                                                                                                                                                                                                                                 |
| ----------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Homepage `/`                                    | Complete | The R5.1 hero now lines up with the masthead. Below it: R5.1 supplier cards, a "From garden to grade" processing diagram, tea type links, R5.1 tea cards and the Brahmaputra district diagram                                                         |
| Manufacturer directory `/companies`             | Complete | R5.1 refine panel and mobile filter sheet, supplier cards and applied-filter chips. All earlier filters are kept: `q`, `role`, `region`, `specialization`, `processing`, `verified`, `location`, `sort`, `page`                                       |
| Manufacturer profile `/companies/[slug]`        | Complete | Identity header: logo or initials, demo and verification badges, key facts, and a CTC or orthodox texture taken from the supplier's own data. Also: About, capability list, a contact panel that stays in view, the tea catalog and the media gallery |
| Tea catalog `/teas`                             | Complete | R5.1 catalog. Keeps `role`, `verified` and the hidden `company` parameter. A supplier filter chip shows the supplier's name                                                                                                                           |
| Tea detail `/companies/[c]/teas/[t]`            | Complete | Product photo, or a texture panel for the tea's processing method with a caption explaining it. Also: specification table, supplier panel and protected contact                                                                                       |
| Wholesale rates `/rates`, `/rates/[id]`         | Complete | Quote cards with a gold price block ("Request price" when no price is given), figures in fixed-width numerals and validity dates. The detail page has a large price block and the contact panel. Expired quotes are filtered by the API as before     |
| Regions `/regions/[slug]`, `/categories/[slug]` | Complete | Page intro, R5.1 company and tea cards, empty states, and the district diagram on region pages                                                                                                                                                        |
| Knowledge Hub `/learn`, `/learn/[slug]`         | Complete | Filter bar, article cards with a cover image or a geometric placeholder, and an article layout with a capped line length. Sources and related articles are kept. The JSON-LD escaping is unchanged                                                    |
| Header, footer, search, filtering               | Complete | Footer redesigned with the official stacked logo PNG (unchanged), link groups and the no-checkout note. Header kept. Account and Studio links no longer prefetch                                                                                      |

The demo database has no published rates or articles. The rate and article layouts were therefore checked against a visual-QA fixture, described under Verification.

## Design system

The R5.1 tokens are now defined once in `apps/web/src/app/globals.css`:

- **Colours:** paper, panel, ink, muted, rule, outline, action and focus, plus `--heritage` (Forest #183F35) and a restrained gold group: `--gold`, `--gold-soft` and `--gold-rule`.
- **Shape and motion:** a 1rem radius and the easing curve `--ease-out: cubic-bezier(0.23,1,0.32,1)`.
- **Browser details:** themed text selection, caret, focus ring and underline offset.
- **Typography:** Space Grotesk for display text and DM Sans for interface text, unchanged from R5.1.

Shared components:

| Component                                                                                                                                             | File                                                |
| ----------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| `SupplierCard` and `TeaCard`, now exported. The title is the link and covers the whole card; a heading-level option allows `h3` inside sections       | `components/source-exploration/source-listings.tsx` |
| `MarketplaceDirectory` (production directory and catalog)                                                                                             | same                                                |
| `FilterControls`: hidden fields, text fields, and labels linked with `htmlFor`                                                                        | `components/source-exploration/source-controls.tsx` |
| `PageIntro`, `SectionHead`, `ArrowLink`, `DemoBadge`, `VerificationBadge`, `EmptyState`, `ListingSkeleton`, `MediaGallery`, `CapabilityList`, `Field` | `components/marketplace/parts.tsx`                  |
| Page patterns: identity header, facts, two-column body, panels, specification table, quote cards, reading layout, gallery                             | `components/marketplace/marketplace.module.css`     |
| `RatePrice`, `RateFacts`, `RateQuote`                                                                                                                 | `components/rate-facts.tsx`                         |

shadcn/ui was not added. The interactions it would supply are already handled accessibly by the existing native dialog, `details` and form controls.

## Illustrations

All three are original vector geometry drawn for Assam Tea Mandi. Each one is tied to real marketplace vocabulary rather than decoration (`components/marketplace/illustrations.tsx`):

1. **Two leaves and a bud.** The plucking standard, drawn as a geometric mark with a gold bud. It appears in empty, error and 404 states, page intros, and tea pages without a photo.
2. **From garden to grade.** Six processing steps: plucking, withering, rolling or CTC, oxidation, drying, and sorting and grading. The CTC and orthodox steps link to `/teas?processing=…`, and the grading step links to each grade filter. The descriptions are general, well-established processing facts with no statistics.
3. **Brahmaputra districts.** A schematic of Guwahati, Tezpur, Jorhat, Sivasagar, Dibrugarh and Tinsukia, in their real west-to-east order, each linking to its region page. It is captioned "Schematic, not to scale".

Supplier and tea textures come from each record's processing method: dots for CTC, ruled lines otherwise. No business photographs, certifications, reviews or statistics were invented.

## Craft-floor corrections

- Removed every eyebrow label above headings.
- Removed one-sided accent bars from page headers and the contact panel.
- Tracking no longer goes below -0.04em (R5 used -0.059em).
- The hero now lines up with the masthead container.
- Removed the outdated line "Contact comes in a later release".
- Hover lift and button press effects apply only on devices with a precise pointer and when reduced motion is off. They last 120–200ms and use the custom easing curve.
- Loading placeholders pulse only when reduced motion is off.
- Supplier links inside cards and breadcrumb links now have 44px touch targets.

## Behaviour preserved, with two deliberate fixes

- The directory's supplier name is now a link whose accessible name is the company name, as S60 requires.
- The tea `h1`, the contact panel text, "Business not verified", rate labels, Knowledge labels and every "Read article: …" name are unchanged.
- **Accessibility fix 1.** Labels that wrapped a select gave it an accessible name like "Grade All". Every filter now uses an explicit `htmlFor` and `id`. This also fixes the R5.1 filter panel, which was announcing names such as "Business type Any".
- **Accessibility fix 2.** Account and Studio links no longer prefetch. Rendering those pages checks the session, and speculative prefetches spent the API's 20 requests per minute auth limit. A single sign-in still makes 11 API requests from the existing account flow; that flow was not changed.

## Verification

| Check                                                                                                           | Result                                                                                                                                                                                                                                                                                                                  |
| --------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Responsive matrix: 2 engines (desktop Chromium, iPhone 13 WebKit) × 8 widths (320–1440) × 17 routes, 272 checks | **No horizontal overflow, exactly one `h1` on every page, no broken images.** Expected console noise: the 404 page logs its own 404, and two intermittent WebKit prefetches were cancelled by navigation. Remaining "small targets": card title links, which cover the whole card, and the 24px hero photo-credit links |
| Keyboard pass, Tab through `/`, `/companies`, a profile and `/rates` in both engines                            | All 283 focus stops are visibly indicated                                                                                                                                                                                                                                                                               |
| Rates and Knowledge fixture specs, Chromium and iPhone WebKit                                                   | **4/4 passed** after the label fix. The Knowledge spec now opens the mobile Menu before checking main-navigation links; that menu has been collapsed since the S61A header                                                                                                                                              |
| S60 cross-application regression (`pnpm --filter @assam/api test:acceptance`)                                   | **Passed in Chromium and iPhone WebKit**; disposable databases were removed and the removal was verified. The final-build rerun is listed in the S61B report                                                                                                                                                            |
| Checkpoint A role checks on the final build                                                                     | Both engines: Marketplace and all five roles passed. Admin coverage passed. The harness now waits out the 20/min auth limit between engines, because both engines share one loopback client                                                                                                                             |
| TypeScript, ESLint, Prettier, Marketplace production build                                                      | Passed                                                                                                                                                                                                                                                                                                                  |
| Impeccable detector on the changed UI                                                                           | Clean, after the mobile river line moved off a one-sided border                                                                                                                                                                                                                                                         |
| Data                                                                                                            | Project database: 8 companies, 24 teas, 19 migrations. Demo: 5 identities, 1 grant, training companies unchanged. All 4 reservations intact                                                                                                                                                                             |

**Visual-QA fixture.** `tmp/s61b-b/visual-fixture.cjs` (Git-ignored) serves synthetic, labelled rates and articles on port 4199 and passes everything else through to the demo API. A second Marketplace server on port 3199 renders those pages. Nothing is written to any database.

**Not run.** The legacy Phase 1 `apps/web/test/marketplace.spec.ts` predates the S61A homepage. It still expects "Source tea directly from Assam." and the old filter UI, and it needs the real API on port 4100, which the demo occupies. Updating it is a follow-up.

## Screenshots

These are captures of the running Marketplace, not preview mock-ups:

- `tmp/s61b-b/after/<route>-<width>.png` for home, companies, teas, company, tea, region, rates and learn at 1440, 1024, 768, 390 and 320 px.
- `tmp/s61b-b/after/fx-{rates,rate,learn,article}-<width>.png` for the fixture-backed rate and article layouts.
- `tmp/s61b-b/after/section-home-*-390.png` and `teas-filter-sheet-390.png` for mobile details.
- `tmp/s61b-b/before/` holds the starting state for comparison.

## Remaining UI issues

- The owner has not yet reviewed the running Marketplace.
- The hero photo-credit links are 24px. That meets WCAG 2.5.8 AA but not the 44px Apple guideline.
- The legacy `marketplace.spec.ts` needs updating for the S61A and S61B public UI.
- The rate and article layouts were checked only against synthetic data, because the demo has no approved rates or articles.
- Account, Studio and Admin screens still use the earlier visual style. They are Checkpoints C, D and E.

Next checkpoint: **C, buyer account and authentication UI.** It has not started.
