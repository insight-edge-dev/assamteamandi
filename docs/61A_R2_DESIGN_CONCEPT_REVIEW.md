# S61A Revision 2 concept review

30 November 2026. Both concepts are available for owner visual review. The local previews use the existing Marketplace, NestJS API and development demo records.

| Concept                       | Local preview                                            | 1440 px desktop                                                                                                                    | 390 px mobile                                                                                                                | Open mobile navigation                                            | Functional search                                                                                                                                       |
| ----------------------------- | -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A · Assam Editorial Heritage  | [Preview](http://127.0.0.1:3000/preview/assam-editorial) | [Viewport](../tmp/s61a-r2/screenshots/a-chromium-home-1440.png) · [Full page](../tmp/s61a-r2/screenshots/a-chromium-full-1440.png) | [Viewport](../tmp/s61a-r2/screenshots/a-webkit-home-390.png) · [Full page](../tmp/s61a-r2/screenshots/a-webkit-full-390.png) | [iPhone WebKit](../tmp/s61a-r2/screenshots/a-webkit-menu-390.png) | [Pending](../tmp/s61a-r2/screenshots/a-chromium-search-pending-1440.png) · [Matching result](../tmp/s61a-r2/screenshots/a-webkit-search-result-390.png) |
| B · Modern Tea Trade Platform | [Preview](http://127.0.0.1:3000/preview/tea-trade)       | [Viewport](../tmp/s61a-r2/screenshots/b-chromium-home-1440.png) · [Full page](../tmp/s61a-r2/screenshots/b-chromium-full-1440.png) | [Viewport](../tmp/s61a-r2/screenshots/b-webkit-home-390.png) · [Full page](../tmp/s61a-r2/screenshots/b-webkit-full-390.png) | [iPhone WebKit](../tmp/s61a-r2/screenshots/b-webkit-menu-390.png) | [Pending](../tmp/s61a-r2/screenshots/b-chromium-search-pending-1440.png) · [Matching result](../tmp/s61a-r2/screenshots/b-webkit-search-result-390.png) |

The captures above are rendered Playwright screenshots. The full width matrix is under `tmp/s61a-r2/screenshots/`, using `{a|b}-{chromium|webkit}-home-{width}.png`. The viewport matrix and interaction evidence are recorded in [checks.json](../tmp/s61a-r2/checks.json).

## Concept A · Assam Editorial Heritage

A Paper masthead and a two-line Outfit headline lead into a wide documentary image of a tea estate in Dibrugarh. The shift in heading weight gives “of Assam tea” a quieter second line. A thin Honey rule and typeset photo credit give the image an editorial frame. The headline, introduction and search appear first on phones. On tablets the image sits beside the search, with the field and button sized to the available column. The regional link and four supported business-type routes connect the photograph’s sense of place with actual discovery.

The photograph is an existing documentary work by Joli, sourced from Wikimedia Commons under CC BY-SA 4.0. The preview identifies the location, credits the creator and links the license. The source thumbnail is stored locally and cropped in display, with responsive delivery through Next Image. The photo illustrates the region, with its caption and attribution separate from company listings. [Photo source](https://commons.wikimedia.org/wiki/File:A_tea_estate_in_Dibrugarh_district,_Assam.jpg) · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)

## Concept B · Modern Tea Trade Platform

A full-width deep Forest sourcing area leads with a wide company field and a Honey submit action. Catalog and rate links sit directly under the search. The next Sage band groups the supported business types into a ruled index, with the live company directory and tea listings visible together below on desktop. On phones, the workflow follows the same order in a single column. This direction uses the palette, type hierarchy and structured results to establish a trade-platform identity.

## Shared UI and interaction

- Kept the existing brand typography and wordmark. Both variants use the existing Marketplace semantic palette, Button, Field and manufacturer search logic. Presentation is scoped to the previews. The gallery and technical record need no new application dependencies or shadcn/ui registry components.
- Desktop groups discovery links and account actions in a single masthead. The mobile and tablet masthead uses a one-line wordmark and a Menu button. A native modal drawer includes the existing discovery destinations, Account and Manufacturer Studio, with a full-row hit area for each route. At desktop widths, the main navigation is available without opening a menu.
- The drawer contains focus while open, closes with Escape and returns focus to Menu. Its search link closes the drawer and focuses the page field. The drawer leaves the underlying layout in place and closes when the viewport switches to desktop. Controls respect reduced motion and the drawer opens immediately.
- Both forms keep GET `/companies?q=…` as the no-JavaScript fallback. They use the same matching, empty, pending and error behavior as the existing Marketplace. The variant pages use the shared discovery data loader. The four business-type links submit existing directory role values.
- The visible development notice now says that fictional demo listings have contact disabled and that eligible suppliers use protected contact. Navigation retains the existing route and session behavior.
- Preview routes require a development Next.js process and development deployment mode. Both returned HTTP 404 from a production-mode build, including with the deployment environment set to development. The standard homepage remained available at `/`.

## Design and QA review

Taste guided the contrast between a place-led editorial composition and a compact sourcing workflow. Better Typography guided the controlled heading breaks, 16 px mobile form field and body measure. Emil’s mobile and motion guidance informed the native modal, Escape and focus return, immediate navigation and 44 px minimum header target. The rendered review caught unnecessary scrollbar gutter, narrow drawer hit areas, awkward tablet image placement and a wordmark whitespace hydration mismatch. The revisions included conditional gutter compensation, full-width tap rows, a tablet split, and explicit wordmark spans.

Manual Impeccable checks used the installed detector with no automatic hooks. An early rendered pass flagged a stranded heading line and card excerpts ending in one-word lines. The review shortened and balanced the heading and adjusted excerpt wrapping within the previews. The final source scan and all four rendered scans returned zero findings. [Source](../tmp/s61a-r2/impeccable-source.json) · [A mobile](../tmp/s61a-r2/impeccable-assam-editorial-390x844.json) · [A desktop](../tmp/s61a-r2/impeccable-assam-editorial-1440x960.json) · [B mobile](../tmp/s61a-r2/impeccable-tea-trade-390x844.json) · [B desktop](../tmp/s61a-r2/impeccable-tea-trade-1440x960.json)

### Responsive, accessibility and search checks

- Both concepts rendered in Chromium and iPhone-profile WebKit at 320, 360, 375, 390, 430, 768, 1024 and 1440 CSS px. Across those 32 combinations, the wordmark stayed on one line, visible header controls were at least 44 px tall, and there was no document overflow or header overlap. At 390 px the primary button ends at approximately y=523 in A and y=506 in B, including the development notice.
- Both engines exercised native menu focus containment and Escape focus return, full-row targets, viewport resize from open mobile menu to desktop navigation, and stable document geometry while the menu is open. Search focus is visible. The 16 px field and static drawer avoid forced interaction motion. The search button had zero transition duration under reduced motion. Physical-device and screen-reader checks remain open.
- Both concepts and engines sent `Borpathar` to `/companies?q=Borpathar` and displayed Borpathar Leaf Works. A blank query returned the eight demo companies, and the manufacturer role shortcut applied the actual directory filter. Chromium also covered the encoded `Borpathar Leaf` query, pending status and disabled control, no-match feedback and GET navigation with JavaScript disabled. The live API read endpoints returned eight companies and 24 teas.

The final capture run recorded 32 viewport checks and six interaction scenarios without browser errors. It produced 46 screenshots. TypeScript, scoped ESLint, formatting and the Marketplace production build passed.

### Functional regression

The S60 cross-application journey passed in Chromium and iPhone-profile WebKit. The isolated runner verified registration and protected contact, Studio submission and independent Admin approval, publication, and permission boundaries. Both disposable database cleanups were verified. The development preview used the existing demo records and the four consumed provider diagnostic reservations retained their metadata.

## Owner decision

I recommend **Concept A** because the documented Assam landscape and deliberately framed search give the public homepage a distinctive sense of place while keeping the first sourcing action prominent. Concept B is a strong option if the homepage should prioritize frequent buyers who start with a supplier name, category or rate.

Review the desktop and mobile compositions, the open drawer, the sourcing copy and the credited photo. Select A or B and approve the photo and its credit treatment if selecting A. A replacement production photo, if desired, should show a documented Assam estate or garden with usage permission and a wide crop that leaves the tea rows recognizable at desktop and mobile sizes.

S61A Revision 2 stops at the local previews. The chosen direction and expansion into later slices await owner approval.
