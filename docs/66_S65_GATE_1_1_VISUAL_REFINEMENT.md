# S65 Gate 1.1: visual refinement

1 December 2026. This is a focused refinement of the Gate 1 direction the owner chose to keep, covering the homepage, supplier discovery and the buyer dashboard. The fonts (Bricolage Grotesque and Instrument Sans), the forest-and-gold palette, the official logos, Phosphor icons and the licensed photography are all unchanged. **Owner visual approval is required before Gates 2–6.**

## Before and after

The side-by-side is `tmp/s66/after/comparison-gate1-vs-gate1-1.png`. Before: `tmp/s66/before/`. After: `tmp/s66/after/`.

| Screen                           | Desktop (after)                                       | Mobile 390 px, iPhone WebKit (after)                                                      |
| -------------------------------- | ----------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Homepage                         | `home-desktop.png`, `home-desktop-fold.png`           | `home-mobile-fold.png`, `menu-mobile-open.png`                                            |
| Supplier discovery               | `discovery-desktop.png`, `discovery-desktop-fold.png` | `discovery-mobile-fold.png`, `discovery-mobile-results.png`, `discovery-mobile-empty.png` |
| Buyer dashboard (verified buyer) | `account-desktop.png`                                 | `account-mobile-fold.png`, `account-mobile-profile-edit.png`                              |

## Implemented changes

### Homepage

- **Featured supplier rule:** the hero card features the most recently updated published supplier with at least two published teas (`lib/home-showcase.ts`). It shows the real catalog count and keeps the **Demo** label. The empty-catalog training company is no longer featured. If no supplier qualifies, the card becomes a truthful "Browse every published profile" link.
- **Featured card:** now a single full-card link.
- **Hero search:** the Suppliers/Teas scope switch is now a set of tabs inside one white search card, above the field and the gold Search button. The placeholders are shorter.
- **Hero proportions:** heading 2.35–3.85 rem, the supporting copy at 42ch, and the image crop re-centred on the pluckers (62% 45% on mobile, 55% 50% on desktop).
- **Section spacing:** the gap between the hero and the categories is tighter. Suppliers now sit on a full-width white band, so sections are distinguishable.
- **Category bento:** all five tiles are real licensed photographs with legible gradients and live counts. Two new images: "Assam-Tee SFTGFOP1" (orthodox leaf, CC BY-SA 3.0, soultea.de / André Helbig) and a silver-needle white tea (public domain, LDFrancis). Both are credited in the footer.
- **Supplier spotlight:** features a different supplier from the hero card. Its published teas appear as grade tiles, and a "View supplier profile" affordance sits at the bottom. Beside it is a compact list of four more suppliers with catalogs, plus a "Browse all suppliers" button.
- **Product cards:** a 5:4 media area; the fallback shows "Grade" above the real grade over that tea type's tint and processing texture. The specs are an aligned definition row (Grade, Processing, Origin).

### Supplier discovery

- **Desktop results:** one bordered table with column headers (Supplier, Location, Specializes in, Catalog) and divided rows that each link as a whole. This replaces separate cards.
- **Company identity:** the name, then business roles, then status. "Not verified" is now quiet text; "Business verified" keeps its green seal badge and the semantics are unchanged.
- **Fallback marks:** initials over a tint from the supplier's tea type, plus a faint processing pattern (CTC dots, orthodox lines). No logos are invented.
- **Mobile:**
  - The description is hidden, so search, type chips, filters and the first result come sooner.
  - The filters trigger has a funnel icon and an active-filter count.
  - The sort control uses short visible labels (Default / A to Z / Recent) with full accessible names.
  - Count and sort share a row; "found" stays in the accessible text.
  - Long names wrap, and important targets are at least 44px.
- **Empty state:** an illustration, a reason that reflects the active filters, and Clear filters and Browse the tea catalog actions.

### Buyer dashboard

- **Two-column layout:** the main column holds a compact readiness strip, the pending-contact notice (only when one exists) and one profile panel. A sticky side column holds the shortcuts.
- **Readiness:** a three-segment indicator ("2 of 3") and compact step rows. The "Add purpose" action leads to the existing professional-profile page.
- **Account section:** inline name save, and email and phone rows with Confirmed or Confirmation required. On narrow screens the rows stack.
- **Professional profile:** now editable in place, with purpose (required), company and city (optional), and Save or Cancel. It uses the existing `PUT /me/professional-profile` call. No new account features were added.
- **Side column:** Continue sourcing (Companies, Tea catalog, Wholesale rates); Privacy and sign-in, with "Reset password" (the existing `/account/recovery` route) and **Sign out**; and the Manufacturer Studio prompt.
- **Mobile:** tighter vertical padding.

### Global

- **Header:** logo 1.95 rem on mobile and 2.25 rem on desktop.
- **Mobile menu:** gained a supplier search field. Fixed a contrast bug where the "Manufacturer Studio" button text was invisible.
- **Development notice:** now a neutral system strip with a "Preview" tag and a one-line version on phones, so it can't be mistaken for brand marketing. It appears only outside production.
- **Footer:** more compact (smaller logo, tighter rows). The photography credits and the no-checkout note are kept.
- **Selects:** consistent custom chevron; iOS no longer renders the grey native control.

## Functional results

| Check                                                                                                                                              | Result                                                                                                                                                                                                                                                                              |
| -------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Homepage search scope routing; discovery chips, combined facets, filter-chip removal, sort, mobile filter disclosure, empty state                  | Passed in Chromium and iPhone WebKit                                                                                                                                                                                                                                                |
| Featured supplier is never the empty-catalog company, and shows a real count of at least 2 teas                                                    | Passed in both engines                                                                                                                                                                                                                                                              |
| Mobile navigation (menu, then Teas) and menu search (then `/companies?q=`)                                                                         | Passed in both engines                                                                                                                                                                                                                                                              |
| Unverified buyer: sent to phone verification; dashboard shows the phone step outstanding with an action to `/account/verify-phone`; sign-out works | Passed in both engines                                                                                                                                                                                                                                                              |
| Verified buyer: both confirmations shown; profile editor opens, the purpose is required, and Cancel closes it without saving                       | Passed in both engines. Nothing was submitted, so demo data is unchanged                                                                                                                                                                                                            |
| S60 cross-application regression (registration, verification, publication, protected contact authorization, session revocation)                    | **Passed in both engines.** Disposable databases removed and verified                                                                                                                                                                                                               |
| Checkpoint A five-role check and Admin coverage                                                                                                    | Passed in both engines                                                                                                                                                                                                                                                              |
| TypeScript, ESLint, Prettier, Marketplace production build                                                                                         | Passed                                                                                                                                                                                                                                                                              |
| Data                                                                                                                                               | Project database: 8 companies, 24 teas, 19 migrations. Demo: 5 identities, 1 active Admin grant. All 4 reservations intact. The demo's single professional-profile row belongs to the approved owner, is time-stamped 07:14 UTC (before this pass), and was not written by Gate 1.1 |

## Accessibility results

- **Responsive matrix:** 48 checks (2 engines × 8 widths, 320–1440 px × 3 routes) found no horizontal overflow, one `h1` per page, no broken images and no targets under 36px. The only error entry is WebKit reporting prefetches the harness cancelled by navigating.
- **Keyboard:** all 249 focus stops across the three pages are visibly indicated in both engines.
- **Contrast:** the new pairs meet WCAG AA. Notice text on the fill is 7.2:1; quiet status text on white is 5.3:1. Tile text is white over a 72% dark gradient.
- **Labels:** the sort control has full accessible names, the readiness meter is exposed as "2 of 3 steps complete", and each step has a complete or not-complete label.
- **Detector:** clean on every changed file.

## Remaining issues

- The reverse logo's own field colour differs very slightly from the footer green, so on some displays a faint edge may be visible.
- A real screen-reader pass on actual assistive technology hasn't been done.
- Every catalog-bearing supplier is a fictional demo company, so the featured supplier always carries a Demo label in this environment.
- Dark mode is not implemented.
- Gates 2–6 have not started. The legacy `marketplace.spec.ts` is still to be updated.

## Local preview

- Homepage: http://127.0.0.1:3100/
- Supplier discovery: http://127.0.0.1:3100/companies
- Buyer dashboard: http://127.0.0.1:3100/account (sign in as `buyer` or `unverified-buyer` from `tmp/local-ui-demo/credentials.json`)
