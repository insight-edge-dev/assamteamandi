# S61A Marketplace header and homepage preview

30 November 2026. **Owner visual review pending.** The live local preview is [http://127.0.0.1:3000/](http://127.0.0.1:3000/). It uses the existing development NestJS API and PostgreSQL demo dataset. The public read endpoints returned 8 companies and 24 teas.

## Baseline and updated screenshots

Captured before the UI edit and after the final layout adjustment using `pnpm dev`. The homepage captures wait for the real listing content and both brand fonts. Playwright hid the Next.js diagnostic indicator during screenshots. The paths below are relative to the repository root and stored in ignored local QA output.

| Browser               | Width | Baseline                                                | Updated                                               |
| --------------------- | ----: | ------------------------------------------------------- | ----------------------------------------------------- |
| Chromium              |   320 | [baseline](../tmp/s61a/baseline/chromium-home-320.png)  | [updated](../tmp/s61a/updated/chromium-home-320.png)  |
| Chromium              |   360 | [baseline](../tmp/s61a/baseline/chromium-home-360.png)  | [updated](../tmp/s61a/updated/chromium-home-360.png)  |
| Chromium              |   375 | [baseline](../tmp/s61a/baseline/chromium-home-375.png)  | [updated](../tmp/s61a/updated/chromium-home-375.png)  |
| Chromium              |   390 | [baseline](../tmp/s61a/baseline/chromium-home-390.png)  | [updated](../tmp/s61a/updated/chromium-home-390.png)  |
| Chromium              |   430 | [baseline](../tmp/s61a/baseline/chromium-home-430.png)  | [updated](../tmp/s61a/updated/chromium-home-430.png)  |
| Chromium              |   768 | [baseline](../tmp/s61a/baseline/chromium-home-768.png)  | [updated](../tmp/s61a/updated/chromium-home-768.png)  |
| Chromium              |  1024 | [baseline](../tmp/s61a/baseline/chromium-home-1024.png) | [updated](../tmp/s61a/updated/chromium-home-1024.png) |
| Chromium              |  1440 | [baseline](../tmp/s61a/baseline/chromium-home-1440.png) | [updated](../tmp/s61a/updated/chromium-home-1440.png) |
| iPhone-profile WebKit |   320 | [baseline](../tmp/s61a/baseline/webkit-home-320.png)    | [updated](../tmp/s61a/updated/webkit-home-320.png)    |
| iPhone-profile WebKit |   360 | [baseline](../tmp/s61a/baseline/webkit-home-360.png)    | [updated](../tmp/s61a/updated/webkit-home-360.png)    |
| iPhone-profile WebKit |   375 | [baseline](../tmp/s61a/baseline/webkit-home-375.png)    | [updated](../tmp/s61a/updated/webkit-home-375.png)    |
| iPhone-profile WebKit |   390 | [baseline](../tmp/s61a/baseline/webkit-home-390.png)    | [updated](../tmp/s61a/updated/webkit-home-390.png)    |
| iPhone-profile WebKit |   430 | [baseline](../tmp/s61a/baseline/webkit-home-430.png)    | [updated](../tmp/s61a/updated/webkit-home-430.png)    |

Related views include the [390 px mobile menu](../tmp/s61a/updated/webkit-menu-390.png), [desktop pending search](../tmp/s61a/updated/chromium-search-pending-1440.png), company directory at [390 px before](../tmp/s61a/baseline/chromium-companies-390.png) and [after](../tmp/s61a/updated/chromium-companies-390.png), and tea catalog at [1440 px before](../tmp/s61a/baseline/chromium-teas-1440.png) and [after](../tmp/s61a/updated/chromium-teas-1440.png). The [baseline metrics](../tmp/s61a/baseline/checks.json) and [updated metrics](../tmp/s61a/updated/checks.json) record measured viewport widths, fonts, search positions, control bounds, motion, and interaction checks.

## Visual audit and implementation

- The baseline wrapped the entire primary navigation across two rows on mobile. At 390 px the header itself measured 156 px and the primary search button ended at y=625 px, including the local demo notice. The original header linked to Companies, Teas, Wholesale rates, Knowledge Hub, Regions and Account. The search used a GET request to `/companies?q=…` and blank submission loaded all companies.
- The public header now uses a 64 px mobile masthead and an 80 px desktop masthead. It keeps the existing wordmark, Account and every discovery route. Desktop shows a separate action group with Search, Account and Manufacturer Studio. Mobile keeps Account in the masthead and groups discovery, Search and Studio in an in-flow disclosure. Link navigation closes the disclosure, Escape returns focus to Menu, and current discovery links use both visual state and `aria-current`. The search entry uses native fragment navigation to move focus to the input.
- The hero leads with “Source tea directly from Assam.” Outfit display type and a ruled Forest panel give the company search and business-type shortcuts distinct roles. The approved palette, wordmark and favicon remain in use. Existing imagery consists of the brand reference board, favicon and public listing media, including clearly identified fictional demo marks. The composition uses typography and the business index without adding a hero photograph.
- The reusable Marketplace button and labeled search field live in `apps/web/src/components/marketplace-ui.tsx`. The Tailwind v4 CSS theme adds semantic surface, ink, muted ink, inverse, rule, field boundary and focus roles. Shared Marketplace values cover the 80rem container, fluid gutters, section spacing, Outfit display scale, 6 px control radius and 44 px touch-target minimum. The search field and button render at 52 px. The shared public primitives have web consumers in this slice. The cross-app package can be extracted when a second app consumes the styles or primitives.
- The search remains a GET form with a 120-character field. Hydrated submissions use a Next.js transition with a disabled button and a live update. Without JavaScript, the browser submits the same query. An empty or whitespace-only search returns the full directory, where the existing filtering, empty and error states still apply. The hero renders independently of listing requests, with a loading status and the existing recovery state below it.
- The in-scope primitives have restrained 100 ms color transitions gated by the user’s motion preference. The menu opens and closes immediately. The first render exposed an Account/Menu collision at 320 px, tight heading wraps, and mismatched field and button heights. The final render shows at least 11 px between Account and Menu, 8 px between Account and the wordmark at 320 px, and aligned search controls. The 320 px wordmark wraps within its column.

## Responsive and accessibility results

Live Chromium passed at 320, 360, 375, 390, 430, 768, 1024 and 1440 CSS px. Live iPhone-profile WebKit passed at 320, 360, 375, 390 and 430 CSS px. The homepage had no document-level horizontal overflow, and Outfit and DM Sans loaded on both engines. At 390 px the search button now ends at y=498 px, 127 px earlier than the baseline. At 320 px it ends at y=542 px, 148 px earlier.

Chromium verified the skip link, focus ring, header Search focus transfer and Enter submission. Both engines verified the mobile disclosure, touch and link behavior, active route, Escape and focus return, the matching result, and an empty query. Chromium also verified query encoding, whitespace-only input, pending announcement, the disabled submit control and native GET with JavaScript disabled. Both engines recorded zero transition duration on the primary button under reduced motion. Normal text pairings measured 10.82:1 for Forest/Paper, 6.43:1 for muted ink/Paper and 6.75:1 for Honey/Forest. The field boundary measured 3.99:1 on Paper.

Physical iPhone and screen-reader checks remain open. Windows WebKit covers the emulated phone viewport and touch, with Chromium covering full keyboard Tab order.

## Impeccable and shadcn/ui

The manual Impeccable source detector returned no findings. At 390 and 1440 px, the rendered detector returned zero primary findings and four text-wrap advisories below the hero. At 390 px the first featured heading ends with a short line, and “region.” sits alone at the end of the regional introduction. At 1440 px, “offer.” sits alone in two existing product excerpts. The Playwright visual review identified and guided fixes for the narrow-header, hero wrapping and control-alignment issues recorded above. See the [source audit](../tmp/s61a/impeccable-source.json), [390 px audit](../tmp/s61a/impeccable-390x844.json), and [1440 px audit](../tmp/s61a/impeccable-1440x960.json). No automatic hooks were configured.

Adopted no shadcn/ui registry components. Native button, labeled input, links and the disclosure provided the necessary semantics and interaction behavior for this slice.

## Test results and scope

The Marketplace production build, TypeScript check and scoped ESLint passed. An isolated production-build preview with its API unavailable retained the homepage title and working search form, and submitting the search reached the existing directory error state.

All 30 affected Marketplace checks passed across the main run and a focused rerun. These checks cover search, directory filters and pagination, deep links, public media and contact privacy, keyboard focus, and all eight viewport widths in both Chromium and WebKit. The initial WebKit keyboard assertion assumed the first Tab would reach the search field. The updated test checks the native Menu disclosure first and the field second, then submits with Enter. The corrected check passed in both engines.

The real S60 cross-application journey passed in Chromium and in a serial iPhone-profile WebKit rerun, with disposable database cleanup verified. Two earlier WebKit attempts timed out at different points in the protected journey, once waiting for the Studio contact-review confirmation and once during registration. The serial rerun passed the unchanged journey with its normal timeouts. The cause of the earlier timeouts remains unconfirmed.

The public header is shared across public routes. Listing and catalog layouts, Buyer Account, authentication, Manufacturer Studio and Admin content remain outside this slice. The preview used existing demo records. The acceptance harness uses disposable local databases and offline email and SMS fixtures. All four consumed provider diagnostic markers matched their prior metadata. No provider delivery or deployment took place.

## Owner review items

1. Review the desktop headline, Forest business-type panel, and search priority against the approved brand direction.
2. Review the closed and expanded mobile masthead, including the wordmark at 320 px and the placement of Account and Studio.
3. Try `Borpathar` and an empty query in the local preview. Confirm that the company-search label and tea catalog link reflect how buyers begin sourcing.

S61A stops at this preview. Owner approval is open before expanding the redesign to additional pages.
