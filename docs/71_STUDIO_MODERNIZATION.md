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

- Feature components still use their original internal layouts (sessions 2 and 4 later redesigned the product table, media grid, contact methods and rate editor):
  - a product table;
  - media grid thumbnails;
  - the rate editor.
- An 8-width matrix for signed-in Studio pages has not been run (see doc 74).

## Session 2 (2 December 2026)

- **Tea catalog management: COMPLETE.** Rebuilt on the real product API.
  - Search by name and status filters with live counts (All, Drafts, In review, Published, Archived).
  - A management table from 56 rem wide (tea identity with grade thumbnail, two-line description and a product-photo link with a real count; classification; status badge with review reason; actions). Below 56 rem each tea becomes a card.
  - Icon actions: Edit, Submit for review, Request or archive. Rows in review are marked "Locked while in review".
  - A shimmer loading state that is still under reduced motion.
- **Product editor: COMPLETE.**
  - Sections: Identity (name, description with a live character count), Classification (type, origin, grade, processing) and Specifications.
  - Unsaved-change marker and a browser leave warning; switching to another tea while there are unsaved edits asks first.
  - Save and submit messages appear only after the API confirms.
  - The editor sits below the table so the table keeps its width.
  - Every original API call, permission rule and label is unchanged.
- **Media manager: PARTIAL.**
  - Assets are now a responsive thumbnail grid (4:3 previews, PDF tiles, status chips).
  - Upload, replace, reorder, removal and review logic is unchanged and still fails closed.
  - Not done: a drag-to-reorder interface and an in-page preview dialog.
- **Evidence and verification: COMPLETE for clarity.**
  - A two-panel explainer separates Publication approval from Business verification and states that verification is never inferred from publication.
  - Document handling is unchanged and private.
- **Company profile, contacts and rates editors: PARTIAL.** They use the scoped design-system restyle from session 1. A deeper section-by-section redesign of the rate editor and profile form is still to do.
- **Screenshots:**
  - `tmp/s70/acceptance/studio-catalog-{desktop,mobile}.png` and `tmp/s70/acceptance/studio-media-{desktop,mobile}.png`: a real tea created in the disposable database during S60.
  - `tmp/s70/studio/`: the demo owners.

## Session 4 (2 December 2026)

- **Contact methods: COMPLETE.** The four permanent forms are replaced by a channel manager (WhatsApp, Phone, Email, Website).
  - Each channel card shows an icon, name, short description and its actual status: "Available to buyers", "`<status>` · private" or "Not set". A pending replacement gets its own chip, and a reviewer decision appears with its reason.
  - One private form opens at a time, through "Add `<channel>`" or "Update `<channel>`". Saving closes it, and Cancel discards it. A channel whose replacement is in review is locked.
  - Saved destinations are never shown back. The encrypted proposal workflow, review requirement and buyer-contact eligibility are unchanged. Demo companies show "Not set"; nothing is invented.
  - The layout is a 2-column grid from 48 rem and a single column on mobile.
- **Wholesale rate manager: COMPLETE.**
  - The header carries a "Create rate" action. When rates exist, there is a search by tea or SKU and status filters (All, Drafts, In review, Live, Closed). Rates are listed as cards with price or Request price, minimum quantity, validity and a status chip.
  - The empty state is an illustration, "No rate drafts yet." and a short explanation; there is no blank region.
  - The editor is grouped into four numbered sections: 1 Product and classification, 2 Price and minimum quantity, 3 Validity (expired quotes are never current), 4 Conditions.
  - Field labels, validation, API calls and the draft, submit and withdraw actions are unchanged.
- **Tests updated:** S60 and the accounts spec now open the channel form ("Add Phone", "Update Phone", "Update WhatsApp") before filling it.
