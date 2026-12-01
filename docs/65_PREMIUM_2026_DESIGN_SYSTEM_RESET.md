# S65 Gate 1: 2026 design system reset

1 December 2026. This gate introduces a new visual system and three working benchmark screens, built on real data: the homepage, supplier discovery and the buyer account dashboard. **Owner approval is required before Gates 2–6.** The rest of the Marketplace, Studio and Admin are not restyled yet. They use the new header and footer, but their page content is still in the Checkpoint B style.

## 1. Problems with the current UI (Checkpoint B / R5.1)

- **Hero:** a large centred heading over a soft, washed-out photo. There's no product proof and only one search mode.
- **Palette:** beige-green throughout. One sage family carried both surfaces and accents, and the forest green was greyer than the logo's.
- **Typography:** Space Grotesk at display sizes looked quirky, and DM Sans looked generic for interface text. The heading and body weights were too close together.
- **Repetition:** the same tinted-header card appeared on every page, and filtering used dropdowns plus an Apply button.
- **Missing purpose:** no imagery tied to tea categories, no featured supplier, no section inviting manufacturers to list, and a weak footer.
- **Icons:** hand-drawn paths in mixed weights.

## 2. Researched references (live captures in `tmp/s65/refs/`)

| Site                      | Observations used                                                                              |
| ------------------------- | ---------------------------------------------------------------------------------------------- |
| Linear (linear.app)       | Left-aligned heading; the real product shown as proof; a restrained single-line nav            |
| Vercel (vercel.com)       | Generous whitespace, a split hero, a trust strip _below_ the hero, monochrome product surfaces |
| Raycast (raycast.com)     | A framed nav and one bold brand-coloured visual moment                                         |
| Framer (framer.com)       | A tight heading-to-subtitle-to-call-to-action stack; the product demo as the hero asset        |
| Faire (faire.com)         | A search-first header, category pill tabs, a photo hero that pivots straight into discovery    |
| Tridge (tridge.com)       | A "Which product do you trade?" search with popular chips, and real market data as proof       |
| Thomasnet (thomasnet.com) | **Not inspected.** It returned HTTP 403 to automated access, so no observations are claimed    |

Principles applied: search first, with a scope switch and real popular chips (Faire, Tridge). The hero shows live product proof, a real recently updated supplier card, instead of an illustration (Linear, Framer). There's a single dark brand moment (Raycast). Discovery uses facets and dense rows (Thomasnet-style information architecture, from general knowledge only). Nothing was copied.

## 3. New art direction

A contemporary B2B marketplace with a premium Assam identity:

- **Surfaces and colour:** cool, crisp product surfaces with one deep-forest brand panel, plus real Assam photography.
- **Category tints:** bark, leaf and straw tints come from each record's own tea type.
- **Gold:** used only for primary calls to action on dark surfaces and for progress, never for status warnings.
- **Text:** plain functional copy, no small labels above headings, and no invented statistics. All counts are live.

## 4. Palette (from the logo pixels)

The colours were sampled from the logo itself: wordmark #083818, emblem field #084828, leaf #287808 and bud #F8D888.

| Token                          | Hex                              | Use                                                          |
| ------------------------------ | -------------------------------- | ------------------------------------------------------------ |
| `--ds-canvas` / `--ds-surface` | #F4F7F5 / #FFFFFF                | Page and card surfaces (cool neutral)                        |
| `--ds-text` / `-2` / `-3`      | #0C1A13 / #42534A / #5F6F66      | Text, at 17.9 / 8.2 / 5.3 : 1 on white                       |
| `--ds-forest-950` / `-900`     | #06281A / #0A3A24                | Hero and dark panels / primary buttons (12.8 : 1 with white) |
| `--ds-emblem-field`            | #084828                          | Footer, matching the reverse logo's own field exactly        |
| `--ds-leaf-600` / `-100`       | #2B7A1F / #E7F3DF                | Icons and links / verified tint                              |
| `--ds-gold-400` / `-100` / ink | #EFC764 / #FBF2D8 / #6E5112      | Calls to action on dark (9.8 : 1) / demo badge (6.6 : 1)     |
| `--ds-bark-*`, `--ds-straw-*`  | #F1E8DF/#5B3B22, #F6EFDF/#6B5729 | Black-tea and white-tea category tints                       |

Every pair passes WCAG AA. The lowest is muted text on the canvas at 4.93 : 1.

## 5. Typography

The fonts are self-hosted with `@fontsource-variable`, licensed under OFL, and pinned to 5.3.0. **Bricolage Grotesque** is used only for display text: hero, page titles and section headings. **Instrument Sans** is used for all interface text, body copy and data. Neither has appeared in R1–R5. I compared the candidates in a specimen render (`tmp/s65/type-specimen.png`).

| Role                   | Size                                            | Weight / tracking                          |
| ---------------------- | ----------------------------------------------- | ------------------------------------------ |
| Display XL (hero)      | 2.4–3.9 rem                                     | 640 / −0.032em, at most 2 lines on desktop |
| Display L (page title) | 2–3.1 rem                                       | 620 / −0.028em                             |
| Display M (section)    | 1.55–2.15 rem                                   | 620 / −0.022em                             |
| Card title             | 1.0625–1.125 rem                                | 620–650                                    |
| Body / interface       | 0.9375 rem (inputs 1 rem)                       | 400–560                                    |
| Label / metadata       | 0.8125 rem                                      | 620 / 450                                  |
| Data                   | Tabular figures for counts, prices and progress |                                            |

## 6. Component architecture (`apps/web/src/components/ds/`)

| File                                              | Contents                                                                                                                                                                                                                    |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ds.module.css`                                   | Root type context, container, type scale, buttons (primary, secondary, ghost, gold, on-dark), input, badges (verified, demo, attention), chips, card, section head, skeleton, interaction rules                             |
| `header.module.css` + `navigation.tsx`            | Sticky translucent header with the official logo, nav with a gold current-page indicator, a search entry, Account, a Manufacturer Studio button, and the `details` mobile menu (Escape and focus return kept)               |
| `footer.module.css` + `site-layout.tsx`           | Emblem-field footer with the reverse logo, link groups, the no-checkout note and photography credits                                                                                                                        |
| `cards.tsx` / `cards.module.css`                  | `SupplierMark`, `Verification`, `DemoTag`, `SupplierRow` (container-query layout), `SupplierSpotlight`, `ProductCard` (photo, or the real grade over its processing texture)                                                |
| `hero-search.tsx`                                 | Search with a Suppliers/Teas radio switch; `#home-search` kept; works without JavaScript                                                                                                                                    |
| `supplier-discovery.tsx` / `discovery.module.css` | Search bar, business-type chips, facet links (rail and mobile disclosure), location field, sort control, removable filter chips, pagination, empty state and skeleton                                                       |
| `account-dashboard.tsx` / `account.module.css`    | Readiness panel with a 3-step checklist, account details with the name form, professional profile, a pending-contact panel (only when a contact is in progress), sourcing shortcuts, privacy note, skeleton and error state |

Rules:

- **Radii:** controls 10px, cards 16px, panels 24px, chips fully rounded.
- **Elevation:** tinted forest shadows; elevation only on hover.
- **Icons:** Phosphor (`@phosphor-icons/react` 2.1.10, MIT), one family throughout.
- **shadcn/ui:** not added. Native `details`, radio and form controls already give the required accessibility without another dependency.

## 7–12. Screenshots of the running Marketplace (`tmp/s65/shots/`)

| Screen                         | Desktop 1440                                          | Mobile (iPhone 13 WebKit, 390)                                |
| ------------------------------ | ----------------------------------------------------- | ------------------------------------------------------------- |
| Homepage                       | `home-desktop.png`, `home-desktop-fold.png`           | `home-mobile-fold.png`, segments `home-m0`–`m4.png`           |
| Supplier discovery             | `discovery-desktop.png`, `discovery-desktop-fold.png` | `discovery-mobile-fold.png`, segments `discovery-m0`–`m2.png` |
| Buyer account (verified buyer) | `account-desktop.png`                                 | `account-mobile.png`, segments `account-m0`–`m2.png`          |

## 13. Comparison with Checkpoint B

The side-by-side is `tmp/s65/shots/comparison-checkpoint-b-vs-gate1.png`.

| Area                    | Checkpoint B                                  | Gate 1                                                                                                                      |
| ----------------------- | --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Hero                    | Centred heading over a pale photo, one search | Split dark brand panel, art-directed photo of pluckers, scoped search, popular chips, live supplier card                    |
| Discovery               | Selects plus Apply, a 3-column card grid      | Search bar, type chips, instant facet links, sort control, removable chips, dense comparable rows                           |
| Homepage below the hero | Repeated card sections                        | Category bento with photos and live counts, supplier spotlight and list, catalog rail, region band, manufacturer invitation |
| Account                 | Two-column form page                          | Readiness checklist, clear verified and unverified states, profile, shortcuts, privacy note                                 |
| Brand                   | Greyed forest, beige                          | Logo-accurate forest, emblem-field footer, controlled gold                                                                  |

## 14. Design skills applied

- **Taste:** design read and dials (variance 6, motion 4, density 5). No small labels above headings, no em dashes, one accent, consistent radii, real images, hero of at most 2 lines and 20 words, a shared call-to-action intent, a copy self-audit.
- **Redesign:** audit first, then type and palette, then states, keeping routes and copy voice.
- **Impeccable:** the craft-floor checks and the detector are clean on all new files. Doctor was run; its finding is reported below.
- **Better Typography:** 16px inputs, tabular figures, `text-wrap: balance` and `pretty`, controlled tracking.
- **Emil, Animate and Review Animations:** one authored hero entrance (520ms ease-out with a 50ms stagger). Hover is gated to fine pointers; press scales to 0.97; durations are 120–220ms; only transform and opacity animate; reduced motion removes movement.
- **Animation Performance:** no scroll listeners; image zoom on hover only, using transform.
- **Mobile Native:** 44px targets, no ungated hover, `touch-action`, a scroll-snap catalog rail, `overscroll-behavior` on the menu panel.

## 15. Interaction quality

- Hero search: scope switch, pending state and a live status message.
- Facets and sort are plain links, so the URL keeps the state and the back button works.
- Removable filter chips and a "Clear all" link.
- Account: inline save of the name with a status message, a focused error alert, a skeleton while loading, and a session-required state with a sign-in link.

## 16. Responsive QA (`tmp/s65/gate1-qa.cjs`, `tmp/s65/gate1-matrix.json`)

**Matrix:** 48 checks: 2 engines × 8 widths (320–1440) × 3 routes, with the account route signed in.

**Result on the final build:**

- **Layout:** no horizontal overflow, exactly one `h1` everywhere, no broken images.
- **Touch targets:** none under 36px. Stretched card links are excluded.
- **Fixed during QA:**
  - A closed mobile menu panel spilled past the edge at 320px.
  - A grid column could not shrink below its content at 320px.
- **Remaining noise:** the only errors are WebKit reporting the previous page's in-flight requests as cancelled when the harness navigates. That is a harness artifact.

## 17. Functional regressions

| Check                                                                                                                                   | Result                                                                                                        |
| --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Gate 1 functional checks (search scope routing, type chips, combined facets, chip removal, sort, mobile filter disclosure, empty state) | Passed in Chromium and iPhone WebKit                                                                          |
| S60 cross-application regression                                                                                                        | **Passed in both engines.** Disposable databases removed and verified                                         |
| Rates and Knowledge fixture specs (they exercise the new header and its mobile menu)                                                    | **4/4 passed**                                                                                                |
| Checkpoint A five-role check and Admin coverage                                                                                         | Passed in both engines                                                                                        |
| TypeScript, ESLint, Prettier, Marketplace production build                                                                              | Passed                                                                                                        |
| Data                                                                                                                                    | Project database: 8 companies, 24 teas, 19 migrations. Demo: 5 identities, 1 grant. All 4 reservations intact |

## 18. Accessibility

- **Contrast:** every token pair meets WCAG AA (see section 4).
- **Keyboard:** all 248 focus stops on the three pages are visibly indicated in both engines.
- **Structure:** one `h1` per page, labelled landmarks ("Main navigation", "Business type", "Sort results", "Applied filters"), a radio-based scope switch, labels linked to their inputs, status regions and a skip link.
- **Motion and transparency:** reduced motion and `prefers-reduced-transparency` are respected.
- **Not covered:** a screen-reader pass on real assistive technology.

## 19. Local preview URLs

- Homepage: http://127.0.0.1:3100/
- Supplier discovery: http://127.0.0.1:3100/companies, for example http://127.0.0.1:3100/companies?role=estate&processing=orthodox
- Buyer dashboard: sign in at http://127.0.0.1:3100/login with the `buyer` entry from `tmp/local-ui-demo/credentials.json`, then open http://127.0.0.1:3100/account
- Admin (unchanged): http://localhost:3101/login

## 20. Owner approval required

Gate 2 (rolling the system across the Marketplace) and Gates 3–6 have not started and need explicit approval.

**Revert path:** the Checkpoint B homepage, directory and account route files are saved in `tmp/s65/checkpoint-b-backup/`. Restoring those three files returns the routes to Checkpoint B. The new header and footer are the remaining global changes.

## Assets and dependencies added

**Fonts and icons:**

- `@fontsource-variable/bricolage-grotesque` 5.3.0 (OFL)
- `@fontsource-variable/instrument-sans` 5.3.0 (OFL)
- `@phosphor-icons/react` 2.1.10 (MIT)

**Photography:** Wikimedia Commons images, cropped and resized to WebP in `apps/web/public/images/marketplace/`. Credits are in `lib/photo-credits.ts` and in the footer.

| Image                              | Author       | Licence      |
| ---------------------------------- | ------------ | ------------ |
| Tea workers                        | Nayan j Nath | CC0          |
| Tea estate on the river            | TR3268       | CC0          |
| A tea estate in Dibrugarh district | Joli         | CC BY-SA 4.0 |
| CTC tea in the drying roller       | shankar s.   | CC BY 2.0    |
| Assam-hajua                        | Oraola       | CC BY-SA 4.0 |
| Dried tea leaves, Longjin          | Romain Guy   | CC BY-SA 2.0 |

The hero photo is 380 KB, at 1600px for 2× displays.

**Impeccable doctor:** one "route" finding, `hook-not-installed`. Its offered fix is `impeccable hooks on`. It was not applied, as instructed. Every workspace also lacks PRODUCT.md and DESIGN.md.

**Not done:** dark mode (the platform is light-only for now), Gates 2–6, and the legacy `marketplace.spec.ts` update.
