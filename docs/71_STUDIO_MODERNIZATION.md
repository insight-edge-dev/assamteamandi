# S70 Gate 4: Manufacturer Studio modernization

## Workspace shell

- **Shell:** `components/studio/studio-shell.tsx` with `studio.module.css`, mounted by `app/studio/layout.tsx`. The public Marketplace header and footer are hidden on `/studio` through `components/public-chrome.tsx`.
- **Sidebar** (desktop, 16.5 rem, logo field colour):
  - Official `reverse.png` logo with "Manufacturer Studio" beneath it.
  - Business card showing the business name and its publication status.
  - Grouped icon navigation: Workspace, Business, Catalog and Trust, with active states.
  - Footer links: View public profile (approved businesses only), Back to the marketplace, Your account, Sign out.
- **Top bar:** breadcrumb (Studio, business, page) and a "Local preview · test data only" tag outside production.
- **Mobile:** logo bar plus a Menu button that opens a modal `<dialog>` drawer.
  - The drawer slides in, has a backdrop and closes on Escape.
  - Focus starts on the close button.
- **Skip link:** goes to the Studio content.

## Pages

- **Overview (new):** `/studio/[id]/overview`, built from live API data only.
  - Identity panel with separate Publication and Business verification badges.
  - Four-step publication journey.
  - Tiles for teas, media, rates and contact methods (real counts).
  - Next steps computed from real state:
    - description and specialisations missing;
    - evidence submission and changes requested;
    - first tea and draft teas;
    - logo and media corrections;
    - contact method;
    - optional verification;
    - draft rates.
  - Reviewer feedback from publication review, verification, media, tea and rate review reasons.
  - No invented metrics. Optional data that fails to load is treated as empty, never guessed.
- **Business list** (`/studio`): carded businesses with their publication badge, linking to the Overview; a draft-creation form; an onboarding illustration.
- **Every feature page** uses the new header and a panel:
  - Business profile, Specializations, Contact methods, Profile changes, Tea catalog, Media and brochures, Wholesale rates, Evidence and verification.
  - Headings are unchanged, and tests rely on them.
- **Legacy feature components:** forms, upload and review logic are untouched. Inside the workspace their legacy theme variables resolve to design-system tokens, so buttons, inputs, headings and notices adopt the approved look.
  - Side-stripe notices became bordered notices.
  - File pickers are styled.
  - Media and catalog empty states gained icons and an illustration.
  - Redundant "Back to company profile" links were removed, since the sidebar replaces them.

## Behaviour and security

- **Unchanged:** API calls, ownership checks, CSRF, publication approval, media and evidence authorisation, and the Cloudinary fail-closed behaviour.
- **Separate states:** publication approval and business verification are never merged into one badge.
- **Navigation change:** the business list now opens the Overview. The S60 journey was updated to open the profile editor from the Overview route; its behaviour assertions are unchanged.

## Verified

- **Approved owner** (Local Demo · Riverbank Tea Works): Overview shows "Publication approved", "Not verified", journey complete, and tasks for first tea, logo, contact method and optional verification.
- **Pending owner** (Local Demo · Hillpath Tea Works): Overview shows "Publication in review", journey at independent review, and the "with an independent reviewer" task. Neither company was modified.
- **Screenshots:** `tmp/s70/studio/`, desktop 1440 and mobile 390, for both owners on every page, plus the open mobile drawer.

## Not yet done

- Feature components still use their original internal layouts; a deeper redesign of the forms is not done:
  - a product table;
  - media grid thumbnails;
  - the rate editor.
- An 8-width matrix for signed-in Studio pages has not been run (see doc 74).
