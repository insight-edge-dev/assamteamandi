# S61A Revision 3 official brand modernization

30 November 2026. The full homepage is available for owner visual review at [http://127.0.0.1:3000/preview/modern-trade](http://127.0.0.1:3000/preview/modern-trade). Start the existing local Marketplace and API with `pnpm dev` if the preview is closed. The route uses both the Next.js development and deployment-mode gates.

## Official artwork

All five approved Desktop PNGs were visually inspected, inspected for pixel dimensions and alpha, and copied byte-for-byte to `apps/web/public/brand/assam-tea-mandi/`. SHA-256 matched every original. The site serves the PNGs directly at their natural aspect ratios.

| Asset                    | Pixels     | Proportions and background                     | Preview placement                                       |
| ------------------------ | ---------- | ---------------------------------------------- | ------------------------------------------------------- |
| `horizontal.png`         | 1353 × 402 | 3.37:1, transparent canvas                     | Tablet and desktop masthead                             |
| `compact-horizontal.png` | 362 × 114  | 3.18:1, transparent canvas                     | Single-row mobile masthead                              |
| `emblem.png`             | 272 × 237  | 1.15:1, transparent canvas                     | Mark alongside the sourcing workflow                    |
| `stacked.png`            | 288 × 235  | 1.23:1, transparent canvas                     | Footer brand presentation                               |
| `reverse.png`            | 404 × 214  | 1.89:1, fully opaque, sampled corner `#014725` | Manufacturer Studio panel on its matching green surface |

The main and mobile lettering were read in the rendered mastheads. The emblem has room for its detail on the workflow panel, and the stacked version keeps its complete wordmark in the footer. Browser checks verified which header source loaded and compared the rendered and intrinsic aspect ratios. [Logo inspection data](../tmp/s61a-r3/logo-inspection.json)

## Art direction and component system

Concept B’s search-first order leads into a complete, light-surface homepage. A large Outfit headline and an asymmetric tea-estate photograph establish location and trade context. The elevated search form is followed by four supported business categories, company profile cards, sourcing-oriented tea cards, an ordered Discover → Explore → Connect section, Manufacturer Studio and the branded footer. The menu is a compact white panel with dedicated account and Studio actions.

The reusable preview components cover Button and Action, the existing Search Field, the preview navigation, Section Heading, Business Type Tile, Manufacturer Card, Tea Product Card, Status Badge and category labels, content surfaces, loading skeleton and recoverable empty or unavailable states. The cards consume the actual public API. Published supplier logos and product images render when available. Name initials and a grade and processing plate provide neutral fallbacks. Demo labels and the independent verification status reflect the source records. The manufacturer action opens the existing Studio flow and describes submission for review. The footer links to the requested contact mailbox.

The photograph shows a tea estate in Dibrugarh and serves as regional editorial imagery separately from supplier or product photos. The credit names Joli, links the CC BY-SA 4.0 license and discloses the display crop. [Photo source](https://commons.wikimedia.org/wiki/File:A_tea_estate_in_Dibrugarh_district,_Assam.jpg) · [License](https://creativecommons.org/licenses/by-sa/4.0/)

### Final UI palette

| Role                               | Value                             | Application                                          |
| ---------------------------------- | --------------------------------- | ---------------------------------------------------- |
| Heritage Green                     | `#064526`                         | Main actions, link text and focus outlines           |
| Midnight Forest                    | `#092D20`                         | Hero ink and the photograph’s location tag           |
| Studio green                       | `#014725`                         | Sampled from the reverse PNG for its hosting surface |
| Tea Leaf Green                     | `#438F26`                         | Muted tint in discovery tile icons                   |
| Jaapi Gold                         | `#EAB83E`                         | Dark-surface focus                                   |
| Jaapi Red                          | Official artwork colors           | Cultural detail in the supplied full-color logos     |
| White · Soft Ivory · Light Surface | `#FFFFFF` · `#F9FAF6` · `#F2F6F1` | Cards, main canvas and catalog section               |
| Dark Ink · Secondary               | `#182521` · `#546158`             | Primary and supporting copy                          |
| Subtle border · Field boundary     | `#DCE6DE` · `#798E80`             | Surface dividers and the search control boundary     |

The palette applies to the R3 preview. The logo artwork retains its original colors.

### Typography

Rendered Manrope, Plus Jakarta Sans, Instrument Sans, Geist, Outfit and DM Sans with the same heading fragment and business labels. At 48 px, the fragment “Assam’s makers.” measured 372, 387, 369, 381, 358 and 378 px respectively. Outfit produced the shortest measured display line and the intended geometric heading. DM Sans kept the dense labels readable and retained the existing local, licensed UI font. The sampled alternatives use SIL Open Font License files and stayed in ignored QA output. The preview adds no font payload or dependency. [Rendered specimens](../tmp/s61a-r3/typography.png) · [Measurements](../tmp/s61a-r3/font-measurements.json)

## Visual review and rendered evidence

Taste and the redesign audit informed the section rhythm and moved the first sourcing action ahead of photography on small screens. Better Typography informed the face evaluation and 16 px search field. The Emil skills guided short pointer transitions, compositor-only drawer entry, keyboard dismissal, focus return, and reduced-motion gating. The rendered critique replaced repetitive grade blocks with grade and processing plates, added role icons and reviewed the exported artwork in the mastheads, the workflow, footer and Studio panel. The navigation uses a native dialog. Impeccable flagged the location tag’s heavy underline and a lone word in the mobile footer. The final design uses a simpler tag and shorter footer copy. No shadcn/ui components or automatic hooks were added.

| Review item         | Screenshot                                                                                                                                   |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Full desktop · 1440 | [Chromium](../tmp/s61a-r3/screenshots/chromium-full-1440.png)                                                                                |
| Desktop hero · 1440 | [Chromium](../tmp/s61a-r3/screenshots/chromium-home-1440.png)                                                                                |
| Tablet · 768        | [Chromium](../tmp/s61a-r3/screenshots/chromium-home-768.png)                                                                                 |
| Full mobile · 390   | [iPhone-profile WebKit](../tmp/s61a-r3/screenshots/webkit-full-390.png)                                                                      |
| Mobile hero · 390   | [iPhone-profile WebKit](../tmp/s61a-r3/screenshots/webkit-home-390.png)                                                                      |
| Small mobile · 320  | [iPhone-profile WebKit](../tmp/s61a-r3/screenshots/webkit-home-320.png)                                                                      |
| Open mobile menu    | [iPhone-profile WebKit](../tmp/s61a-r3/screenshots/webkit-menu-390.png)                                                                      |
| Manufacturer cards  | [Chromium](../tmp/s61a-r3/screenshots/manufacturers-1440.png)                                                                                |
| Tea product cards   | [Chromium](../tmp/s61a-r3/screenshots/tea-cards-1440.png)                                                                                    |
| Functional search   | [Pending](../tmp/s61a-r3/screenshots/chromium-search-pending-1440.png) · [Matching result](../tmp/s61a-r3/screenshots/webkit-search-390.png) |

The viewport matrix uses `{chromium|webkit}-home-{width}.png` in the same screenshot folder. The final Playwright run recorded 16 passing viewport checks and zero browser exceptions. Impeccable returned zero findings on the final scoped source and both rendered widths. [Browser measurements](../tmp/s61a-r3/checks.json) · [Source audit](../tmp/s61a-r3/impeccable-source.json) · [Mobile audit](../tmp/s61a-r3/impeccable-390x844.json) · [Desktop audit](../tmp/s61a-r3/impeccable-1440x960.json)

## Accessibility and interaction checks

- Chromium and iPhone-profile WebKit each covered widths of 320, 360, 375, 390, 430, 768, 1024 and 1440 CSS px. Tests measured document overflow, header overlap, 44 px minimum header controls, 16 px search input text, the responsive PNG and its aspect ratio, and one visible footer.
- Browser checks covered navigation, loaded images, native dialog focus containment and Escape with focus return, search focus, reduced motion, manufacturer and tea deep links, role filters, and demo status. Search used the actual `Borpathar` result and the eight-company blank query, with additional checks for encoded input, submitting feedback, and native GET with JavaScript disabled.
- Measured contrast ratios include Heritage Green on white at 11.13:1, secondary text on ivory at 6.21:1 and on the catalog surface at 5.96:1, the search field boundary on white at 3.50:1, demo badge text at 6.76:1, verified badge text at 7.45:1, and white text and gold focus on Studio green at 10.88:1 and 5.92:1 respectively. Physical-device and screen-reader checks remain open.

## Functional regression and production guard

The S60 cross-application journey passed in Chromium and iPhone-profile WebKit. It covered buyer verification and protected contact, supplier submission, independent Admin review, and public publication. The runner verified cleanup for each disposable database and used offline email and SMS transports. The development database served the existing demo records, and all four consumed provider reservation files retained their original timestamps and lengths. [S60 regression results](../tmp/s61a-r3/s60-regression.txt)

The Marketplace production smoke test served the public homepage with HTTP 200 and returned HTTP 404 for `/preview/modern-trade`. The 404 response contained no R3 markup. TypeScript, scoped ESLint, Prettier and the Marketplace production build passed. [Production guard result](../tmp/s61a-r3/production-guard.txt)

## Owner approval

Review the logo scale and safe area at desktop and mobile sizes, the photograph and credit, the company and tea grade treatment, and the layout of the mobile menu and Studio panel. R3 remains a local preview awaiting visual approval before any public rollout or further slice.
