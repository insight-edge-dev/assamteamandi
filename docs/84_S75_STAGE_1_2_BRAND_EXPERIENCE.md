# S75 Stages 1–2: the Assam Tea Exchange brand experience

Status, 3 December 2026: **Stages 1 and 2 are built and await owner review.** The visual direction is **not** approved. Stages 3–6 (Marketplace rollout, Studio, Admin, final QA) have not started and will not start without approval.

Concept: **The Assam Tea Exchange. Rooted in Assam. Built for trade.** The site should read as a buyer's field guide to Assam tea: place, process and grade lead, and the trade rules (direct contact, no checkout) are explained rather than hidden.

## What was built

| Stage | Deliverable                                                                                                                                          | Where                                                                                        |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| 1     | Brand tokens: colour, motion, accent typeface                                                                                                        | `apps/web/src/app/globals.css` (`--x-*`, `--m-*`, `[data-reveal]`)                           |
| 1     | Design Lab: colour, type options, live motion demo, all 24 tea plates, 8 supplier identities, diagrams, photography inventory                        | `/design-lab` (`apps/web/src/app/design-lab/`). Returns 404 when `isProduction()`; `noindex` |
| 1     | Grade plates: procedural, graphic tea illustrations                                                                                                  | `components/exchange/tea-plate.tsx`                                                          |
| 1     | Supplier identities for the 8 demo suppliers                                                                                                         | `components/exchange/identity.ts`                                                            |
| 1     | Diagrams: district river, grade scale, contact privacy, publication vs verification                                                                  | `components/exchange/diagrams.tsx`                                                           |
| 1     | Interactive CTC/orthodox comparison; bush-to-bag scroll story; scroll reveal                                                                         | `method-compare.tsx`, `process-story.tsx`, `reveal.tsx`                                      |
| 1     | Six new licensed photographs                                                                                                                         | `apps/web/public/images/marketplace/`, `lib/photo-credits.ts`                                |
| 2     | Homepage (8 beats: hero with district river, catalog shelf, supplier register, bush-to-bag story, CTC/orthodox, grade scale, terms of trade, makers) | `apps/web/src/app/page.tsx`                                                                  |
| 2     | Supplier profile (Borpathar Leaf Works and every other profile)                                                                                      | `app/companies/[companySlug]/page.tsx`                                                       |
| 2     | Tea detail (Borpathar Breakfast CTC BP and every other tea)                                                                                          | `app/companies/[companySlug]/teas/[productSlug]/page.tsx`                                    |

No API, database, migration, authentication, contact, authorization, Studio or Admin code changed. The routes and data contracts are the same, and the profile and tea templates apply to every supplier and tea.

## Brand system

### Colour

Built on the approved palette, with ink variants so that text meets 4.5:1:

| Token                                      | Value                       | Job                                                         |
| ------------------------------------------ | --------------------------- | ----------------------------------------------------------- |
| `--x-forest`                               | #183f35                     | Deep tea green: headlines, primary action, dark bands       |
| `--x-forest-deep`                          | #0f2a23                     | Panels inside dark bands                                    |
| `--x-leaf` / `--x-leaf-ink`                | #77a17a / #3a6644           | Botanical green: markers and rivers / guide labels as text  |
| `--x-paper` / `--x-parchment` / `--x-sage` | #f6f7f0 / #f0ebdc / #e1ebdd | Grounds                                                     |
| `--x-charcoal`                             | #1d2421                     | Body text                                                   |
| `--x-honey` / `--x-brass-ink`              | #f0bd62 / #74530f           | Brass: on dark green only / brass text on light             |
| `--x-clay` / `--x-clay-ink`                | #c17b48 / #87461d           | Copper: record markers / eyebrows, accent words, demo flags |

Semantic statuses keep the S70 tokens: mint for approved, amber for pending, copper for changes requested, stone for inactive.

### Typography: a decision for the owner

The S75 brief asked for a complementary display face to be investigated, without replacing fonts blindly. I found a conflict:

- AGENTS.md names Outfit and DM Sans.
- docs/65–66 record that the owner kept **Bricolage Grotesque and Instrument Sans** at S65 Gate 1, and existing tests assert them.

**I kept the active pair and did not change the tests.** I added **Fraunces** (variable italic, SIL OFL 1.1, `@fontsource-variable/fraunces` 5.3.0) as a proposed editorial accent: one emphasised word per heading, and pull lines. It is never used for body or UI.

The Design Lab shows three options side by side:

- **A:** the current pair.
- **B:** the current pair plus the Fraunces accent. This is what Stage 2 uses.
- **C:** Outfit and DM Sans.

**Owner decision needed.**

### Motion language

| Token                                          | Value                          | Use                                   |
| ---------------------------------------------- | ------------------------------ | ------------------------------------- |
| `--m-ease-leaf`                                | cubic-bezier(0.22, 1, 0.36, 1) | Reveals                               |
| `--m-ease-press`                               | cubic-bezier(0.32, 0.72, 0, 1) | Controls                              |
| `--m-ease-swap`                                | cubic-bezier(0.65, 0, 0.35, 1) | Crossfades, tab panels                |
| `--m-dur-touch` / `state` / `reveal` / `stage` | 160 / 320 / 720 / 1100 ms      | Feedback / selection / reveals / hero |
| `--m-stagger`                                  | 80 ms                          | Between staggered items               |

Where it is used:

- **Hero:** the headline arrives line by line from a clipped mask, and the photograph is uncovered by a paper shutter (`scaleY`).
- **Hero parallax:** restrained and scroll-driven (`animation-timeline: view()`), so it runs on the compositor and is ignored where unsupported.
- **Bush-to-bag story:** the sticky image crossfades to the step being read (IntersectionObserver).
- **CTC tab:** the toothed rollers turn once and granules fall twice.
- **Orthodox tab:** the rolling press orbits twice.
- **Cards:** lift on hover; the CTA's nested icon shifts.

Rules:

- Reveals, the hero, the story crossfade, the parallax and the illustrations animate only `transform` and `opacity`. Controls (tabs, district chips) also use short background-colour transitions of 160 ms; Codex pointed out that my first wording overstated this. The `[data-reveal]` hidden state applies only after JavaScript arms an element, and never with reduced motion.
- Elements already on screen when the page hydrates are never hidden, so there is no flash and no layout shift.
- Animations stop before 5 s (WCAG 2.2.2).

Evidence (`tmp/s75/final/report.json`):

- With reduced motion: 0 hidden reveal elements, and the headline animation is `none`.
- With JavaScript disabled: the h1 renders and 0 reveal elements are hidden.

**Motion demonstration:** `tmp/s75/final/video/s75-motion-home.webm` (Playwright screen recording at 1280×800). It shows the hero entrance, the scroll story and the switch between the CTC and orthodox tabs. The Design Lab also has a "Replay entrance" control.

## Asset inventory

### Photography (Wikimedia Commons; licence checked against each file's `extmetadata`, 3 December 2026)

New in S75:

| Key         | File                                            | Author            | Licence       | Place as recorded                       |
| ----------- | ----------------------------------------------- | ----------------- | ------------- | --------------------------------------- |
| `withering` | Assamese tea withering room                     | Bourne & Shepherd | Public domain | Assam, historic studio photograph       |
| `grading`   | The processed CTC tea is now graded             | shankar s.        | CC BY 2.0     | Vagamon, Kerala (not Assam)             |
| `sifter`    | The processed CTC tea is now ready to be packed | shankar s.        | CC BY 2.0     | Vagamon, Kerala (not Assam)             |
| `granules`  | Assam CTC Hanamizuki 2009                       | USAGI-WRP         | CC BY 3.0     | Retail Assam CTC, photographed in Japan |
| `lakhimpur` | A tea estate in North Lakhimpur, Assam          | Joli              | CC BY-SA 4.0  | North Lakhimpur, Assam                  |
| `plucker`   | Tea plucker, Assam, India                       | Diganta Talukdar  | CC BY 2.0     | Nagaon district, Assam                  |

How they were prepared and credited:

- Each file was resized and re-encoded to WebP. Adaptations of CC BY-SA works stay CC BY-SA.
- Credits appear next to each photograph and in the site footer's photography credits, which list every entry in `photo-credits.ts` automatically.

Rejected candidates:

- Two Kerala factory photographs show third-party brand names on sacks.
- A tasting-set photograph shows a brand name on its cups.
- Photographs of named real estates were not used for general beats.
- No image generator was used for any asset.

### Original artwork (project-authored, procedural SVG; no image generator)

**Grade plates.** One per tea, so 24 distinct plates for the demo catalog:

- **Particle size** follows the listing's own wording: CTC BP medium granules, BOP small granules, dust fine particles. Orthodox leaf is drawn as twisted strands; green leaf in green tones, partly flat.
- **Composition** (sieve, drift or ruled strip) differs for each of a supplier's three teas and rotates by supplier.
- **Colour and linework** follow the supplier identity.
- Each plate carries the printed label "ILLUSTRATION · NOT A PRODUCT PHOTO". Its accessible name says it is an illustration.
- Supplier-published photos replace plates automatically.

**Supplier identities.** These come only from each record's role, district and processing method:

- the CTC factory gets roller-teeth engraving;
- the estate, contour rows;
- the wholesaler, a ledger;
- the Guwahati brand, river lines;
- the export-focused supplier, meridians ("no credentials implied");
- the green-tea grower-maker, leaf veins;
- the distributor, chevrons;
- the orthodox brand, strands.

They never apply in production or to real suppliers, who get a neutral frame plus their own approved media.

**Diagrams:**

- District river: schematic, labelled "not to scale" and "district names, not facility locations".
- Grade scale.
- CTC roller and orthodox rolling-table illustrations.
- Oxidation illustration (used because there is no licensed photograph of that step).
- Contact privacy flow.
- Publication vs business verification tracks.

## Content and provenance

Every page separates **supplier records** from **general guides**. A copper square marks "Supplier record · demo" and a green dot marks "General guide · not about this supplier".

General tea facts were checked against Wikipedia's _Crush, tear, curl_, _Assam tea_, _Tea processing_ and _Tea leaf grading_ articles (last edited 1 Nov 2025 to 30 Nov 2026):

| Statement used                                                                                         | Basis                                                                        |
| ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| CTC = crush, tear, curl; toothed rollers make small, hard pellets                                      | Supported (CTC article)                                                      |
| Quick, dark brew; suits tea bags                                                                       | Supported (CTC article)                                                      |
| First CTC machine in service in Assam in 1930                                                          | Supported (Amgoorie Tea Garden, McKercher). "Invented by" is **not** claimed |
| Orthodox leaf rolled into wrinkled strips, by hand or machine                                          | Supported (Tea processing)                                                   |
| Withering reduces moisture and softens leaf for rolling                                                | Supported (Assam tea, Tea processing)                                        |
| _C. sinensis_ var. _assamica_, Brahmaputra valley, mostly at or near sea level; first and second flush | Supported (Assam tea)                                                        |
| Grades: whole leaf, broken, fannings, dust; tips are buds; "tippy" means many tips                     | Supported (Tea leaf grading)                                                 |
| Green tea heated soon after plucking to stop oxidation                                                 | Supported (Tea processing)                                                   |

Claims I removed after the check:

- Milk tea (not found).
- Shade-tree cultivation (not found; the photo alt text only describes what is visible).
- "Grades are not about quality" (the source contradicts it).
- "Rolling breaks cells so oxidation begins" (not checked).
- A colour-change description of oxidation (softened to "darkens").

**Role guides** (`guides.ts`) are short, general definitions of what a factory, estate, wholesaler and other business types usually do, plus questions to ask. They are editorial, not sourced. They are labelled "General guide · not about this supplier" and make no claim about any record.

**Not done in Stage 2:** Knowledge Hub drafts. They are planned for Stage 3. No article, author, date or citation was created or published.

**Nothing was invented** for demo suppliers: no history, facilities, capacity, certifications, awards, reviews, prices, tasting notes or activity. Demo flags appear in the hero note (when all profiles are demo), on every register row, on the trade card, in the profile banner and in the tea detail notice.

**Known data note (not changed):** the seeded demo enrichment text includes the phrases "dependable CTC grades" (Tezpur) and "suited in principle to strong milk tea". These live in the local demo database, not in code changed here. Rewording them means re-running `demo:enrich`, which is left for owner approval.

## Critique

### My own critique (after viewing every screenshot)

Fixed during Stage 2:

- Full-page desktop hero type pushed the search and facts below the fold; the maximum size was reduced.
- The large shelf plate cropped its labels; it now uses `meet`.
- Register names overflowed at 1024–1180px; `nowrap` now applies only from 80rem.
- District markers overlapped in the profile's narrower column; the river now uses a container query.
- The same grade from different suppliers had identical compositions; composition now rotates per supplier.
- The orthodox count included green teas under a black-tea heading; it now reads "listings use orthodox".
- Looping illustration animations would have broken WCAG 2.2.2; iterations are now capped.

Still weak:

- The bush-to-bag story leaves a tall empty right column in full-page captures. This is inherent to sticky storytelling and fine in live use.
- The orthodox rolling-table drawing is the least convincing illustration.
- Plates for teas of the same grade are related rather than strikingly different. I believe this is honest (they are the same grade) but it can be pushed further.
- The site footer still uses the older emblem green, which is a Stage 3 item.
- `Local Demo · Riverbank Tea Works` (a local test business with 0 teas) appears in the register. It is a real approved local record, so I left it.

### Codex (gpt-6-luna, via the Codex companion)

The pre-change critique is in `tmp/s75/codex/critique-before.txt` and the Stage 2 critique in `tmp/s75/codex/critique-stage2.txt`. Its findings and my responses are summarised below.

**How Codex was used:**

- Diagnosis: the Codex configuration's default model, `gpt-5.5`, is not in this account's model catalog (`codex debug models`). The configuration was not edited; tasks pass `--model gpt-6-luna`, which the catalog lists and which works.
- Codex ran read-only twice: a critique of the S74.1 pages before any S75 change, and a critique of the Stage 2 result.
- In the second pass Codex stated that it **could not render the screenshots** in its sandbox. Its visual comments therefore come from code and file names; it did not view the images.

**Stage 2 findings, and what I did:**

| Codex finding                                                               | Action                                                                                                                                                                               |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Homepage is long, and buyers reach listings late                            | **Changed:** the catalog shelf and supplier register now follow the hero; the education sequence comes after them                                                                    |
| `ProcessStory` calls `IntersectionObserver` without a feature check         | **Fixed:** guarded; the first step stays active and phones keep their inline images                                                                                                  |
| "Not a listed supplier" note sat after the story                            | **Fixed:** moved into the lede under the heading                                                                                                                                     |
| "Transform and opacity only" overstated (tabs transition background colour) | **Corrected** in this document; controls use 160 ms colour transitions                                                                                                               |
| Hero image lacked intrinsic size                                            | **Fixed:** `width`/`height` added (the 4:3 container already reserved space)                                                                                                         |
| Homepage horizontal scroll at 1024 (from `report.json`)                     | **Fixed:** register `nowrap` from 80rem only                                                                                                                                         |
| Identities are generated, not evidence                                      | **Accepted as a constraint:** fictional suppliers have no real evidence and inventing some is forbidden. Identities stay schematic and labelled; real suppliers' own media take over |
| Plates may blur together at thumbnail size                                  | **Partly addressed:** compact plates hide labels and sit beside a large printed grade; a simpler grade mark for dense lists is proposed for Stage 3                                  |
| Tea detail repeats supplier/contact context on phones                       | **Open for Stage 3:** the supplier panel and contact options both sit in the aside                                                                                                   |
| Typography is not Outfit/DM Sans                                            | **Owner decision:** see Typography. I did not override the S65 choice                                                                                                                |
| Verify the educational claims                                               | **Done before Codex's review:** see Content and provenance                                                                                                                           |
| Design Lab token table on phones                                            | **Open:** this is an internal page                                                                                                                                                   |

Codex's status for its earlier critique:

- **Resolved:** faux-specimen artwork, the clipped mobile rail, hover-only motion.
- **Partly resolved:** most of the rest.
- **Not resolved:** the Outfit/DM Sans fonts (an owner decision), the long mobile tea detail, and the long mobile homepage. The homepage was then reordered after its review.

## Functional regression

Run locally on the final Stage 2 code (logs under `tmp/s75/regression-2-2` and `tmp/s75/regression-3`):

| Check                           | Result                         |
| ------------------------------- | ------------------------------ |
| Lint / format / typecheck       | 0 errors / clean / 0 errors    |
| API unit                        | 100/100 passed                 |
| API integration                 | 95/95 passed, cleanup verified |
| Admin Playwright                | 16 passed, 2 skipped           |
| Web Playwright, fixture mode    | 17 passed, 3 skipped           |
| Web Playwright, API mode        | 86/86 passed                   |
| Acceptance                      | 2 passed (run twice)           |
| Production build (`next build`) | OK                             |

**Test changes:** the only test edit is the expected homepage heading in `apps/web/test/marketplace.spec.ts` (three places): "Assam tea, direct from its makers." became "Rooted in Assam. Built for trade." No business-rule assertion was changed, removed or skipped. The profile and tea pages kept their tested wording ("Approved and public", "Business not verified", "Product specifications").

**Found and fixed during regression:**

- Run 1: 20 web API-mode failures, all caused by the old headline. Fixed by updating the copy expectation above.
- Run 2: six WebKit failures in the full-page fit test. WebKit cannot capture images taller than 32,767 px, and the mobile homepage (about 12,600 CSS px at 3× DPR) exceeded it. On phones the bush-to-bag story is now a swipeable, keyboard-focusable rail instead of six stacked steps. The mobile homepage is now 10,193 px tall and all browsers pass.

**Final evidence on the production build (port 3100):**

- 0 horizontal overflow at 320, 360, 375, 390, 430, 768, 1024 and 1440 px for the homepage, profile and tea detail.
- 0 console errors.
- Reduced motion: no hidden reveals, headline animation `none`.
- JavaScript disabled: the headline renders and no content stays hidden.
- Full-page heights: homepage 10,459 (desktop) and 10,193 (mobile); profile 5,089 and tea detail 4,596 (mobile).

**Not verified:** no Lighthouse run, no screen-reader pass (only automated and keyboard checks), no real-device testing. Codex did not view the images.

## Screenshots and evidence

`tmp/s75/final/` contains:

- full pages at desktop (1440) and mobile (390) for the homepage, profile, tea detail and Design Lab;
- viewport captures: hero (desktop and mobile), story, orthodox tab, profile and tea heroes on mobile;
- `report.json`: the 8-width overflow sweep (320/360/375/390/430/768/1024/1440), console errors, and the reduced-motion and no-JS checks;
- `video/s75-motion-home.webm`.

These are local-only files and are not committed.

## Owner decisions requested

1. Visual direction for Stages 1–2: approve, or request changes.
2. Typography: option A, B (used here) or C.
3. Whether to reword the two demo-enrichment phrases (requires `demo:enrich`).
4. Approval to start Stage 3 (Marketplace rollout and Knowledge Hub drafts).
