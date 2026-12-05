# S78 Stage M2: Marketplace visual integration with the new asset library

Branch `s78/marketplace-first`, after M1 `7538eac`. Local commits only; nothing pushed or deployed.

**Status: implemented locally, stopped for owner visual review.** Passing tests is not visual approval. Studio, Buyer Account and Admin were not touched. No API, DTO, schema, auth, contact-privacy, verification, approval or tenant rule changed. No database records were created, seeded or migrated.

The M2 brief arrived truncated partway through §9 (Knowledge Hub, at "use reviewed and…"). Everything after that point (likely rates, error states, performance and deliverables) was not received. This stage applies the M1 standards to those areas; see §6.

## 1. Asset audit

Inputs reviewed at full resolution: 14 generated photographs, 15 editorial illustrations (8 process, 7 state), 6 diagrams with mobile variants, 8 demo supplier identities, contact sheets and both manifests. The record of decisions is in `design/assets/s78/m2-integration.json`.

| Decision           | Assets                                                                                                                                                                                                                                                                                                                                                                                                                |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Used               | Trade-floor hero (desktop and phone crops); CTC BOP, CTC Dust, orthodox green and white dry leaf; CTC BP and orthodox black (Knowledge Hub only); three liquor images; grades ladder; process illustrations 01, 02, 03, 05, 06, 07, 08; all 7 state illustrations; 8 demo marks                                                                                                                                       |
| Kept, not used yet | Tasting room and withering room photos: a second tasting room would repeat the hero, and the withering room suits a future article opener. Diagram SVGs: their text is accurate, but it is set in Georgia and Arial, not the brand fonts, and SVG text does not reflow. Their content is rebuilt as HTML instead. Logo lockups: these use system fonts, so pages set the company name in brand type next to the mark. |
| Rejected           | `process-04-ctc-processing` draws CTC rollers as two meshing gears. That is technically misleading: CTC uses serrated rollers turning at different speeds. `originals/assam-tea-test.png` is a generation test.                                                                                                                                                                                                       |
| Checked            | Diagram text has no spelling errors. The protected-contact steps match the product: email and phone verification, purpose before first contact, and no contact details sent on a click. The state illustrations have transparent backgrounds. The demo marks stay readable at 40 px. The phone hero crop is 13 KB.                                                                                                    |

Image priority, enforced in `apps/web/src/lib/tea-imagery.ts`:

1. The supplier's own published image.
2. A licensed category photograph that accurately shows the class, labelled "Category photo".
3. A generated image, labelled "Illustrative image" on an ivory tag so it reads differently at a glance.
4. A typographic grade panel.

Two M1 choices changed under this rule:

- **BOP:** the M1 image was a close crop of the BP photograph, so it did not show a different grade.
- **Dust:** the licensed drying-drum photograph reads as brown liquid at card size.

Both now use generated images. BP and orthodox black keep their licensed photographs.

Category images repeat across listings of the same class; for example, six green teas share one image. Each copy is labelled as a category or illustrative image, never as that listing's photo.

## 2. Demo supplier identities (reversible)

- `DEMO_MARK_SET` in `lib/demo-identities.ts` selects `'s78'` (new marks in `public/demo-media/suppliers-s78/`) or `'s70'` (the original marks, unchanged).
- `s70Overrides` reverts a single company to its S70 mark.
- The mapping is still keyed by the eight verified demo organisation slugs and applies only to `isDemo` records outside production. "Local Demo · Riverbank Tea Works" is not flagged as demo, so it keeps its initials. A real supplier's uploaded logo always wins.

## 3. What changed, by route

| Route                     | Change                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/`                       | **Hero:** the generated trade-floor scene, with separate desktop and phone crops (phone crop 13 KB, preloaded at high priority). A visible "Illustrative image" tag says it shows "an imagined tasting room. Not a listed supplier's premises or tea." The licensed pluckers photograph stays in the repo.<br>**Explorer:** Green and White now use generated Assam-style images instead of the non-Assam Longjing and Silver Needle photographs. CTC and Orthodox keep their licensed photos.<br>**New section "From garden to grade":** six process illustrations with one line each. On phones it is a horizontal snap row with a "swipe for all six steps" hint, and the row can be scrolled from the keyboard. On desktop it is a staggered six-column strip. The images settle in only where scroll-driven animation is supported, so nothing is hidden without JavaScript.<br>**Lead supplier:** "Largest catalog on the register" now shows only when one supplier really has the most teas. Today every demo supplier has 3, so it reads "From the register". |
| `/companies`, `/teas`     | **Demo marks:** S78 marks via the mark switch.<br>**Image labels:** generated images get an ivory "Illustrative image" tag; licensed photos keep the dark "Category photo" tag.<br>**Grade index:** spells out trade names (Broken Pekoe, Broken Orange Pekoe, Dust, Whole leaf) beside the BP, BOP, DUST and WL marks.<br>**Empty states:** an illustration in each. The catalog note now explains both image labels.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `/companies/[slug]`       | **Rebuilt as a register entry.**<br>**Header:** a large identity mark (the approved logo, or the S78 demo mark) beside the name, roles and place. A status ledger sits on the right: Publication, Business verification, Teas published, Profile updated. Below it: "works with" facts and the demo notice.<br>**Grade sheet:** the procedural plates are replaced by labelled category or illustrative images with grade marks. Phones show compact rows.<br>**Unchanged sections:** the supplier record and the separately labelled general guide.<br>**"No photos or documents" state:** has an illustration, and for demo companies says generated images are never shown as a supplier's premises.<br>**Contact:** the panel and its privacy behaviour are unchanged.                                                                                                                                                                                                                                                                                             |
| Tea detail                | **Product first.**<br>**First screen:** the main image (the supplier's photo, else a category or illustrative image tagged "not a photo of this tea"), then tea type and processing, the name, the supplier with verification status, and a facts ledger (grade mark with its full trade name, processing, type, origin, publication), then the demo notice or the contact jump.<br>**Below:** specifications (supplier record), the grade scale (general guide), and a new **"How this style is made and tasted"** section: the orthodox rolling or grading illustration plus the matching cup-and-infusion image, both labelled.<br>**Other grades from the supplier:** labelled thumbnails. The supplier panel shows on wide screens only, so phones do not repeat the supplier.                                                                                                                                                                                                                                                                                    |
| `/learn`                  | **CMS behaviour unchanged.**<br>**Empty state:** the "No articles published yet" message now has the book illustration.<br>**Band photograph:** the non-Assam Longjing photo is replaced by the licensed historic Assam withering-room photo.<br>**New field guide:** on the unfiltered first page only, a **Platform guide · not a published article** in code, with no database records. It has four parts: how black tea is made (six illustrations); CTC and orthodox (two labelled generated images, using the existing general guide text); what a grade tells you (the grades ladder, labelled "the heaps are not labelled samples", plus BP, BOP, Dust and whole-leaf definitions taken from the reviewed diagram); and how tasters compare teas, which says the platform does not taste, test or rate teas.                                                                                                                                                                                                                                                   |
| `/rates`                  | The empty state now has an illustration. Everything else is unchanged (0 approved rates).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 404 and error             | The estate photograph is replaced by state illustrations: a map for not found, an unplugged headset for errors.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `/regions`, `/categories` | Unchanged (not covered by the part of the brief received).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |

All copy states general practice only. No tasting notes, quality claims, certifications, stock, prices or statistics were added.

## 4. Codex critique

Codex (`gpt-6-luna`, read-only) reviewed nine M2 screenshots and returned eight ranked issues (`tmp/s78/codex-critique-m2.txt`, not committed).

**Acted on:**

- (1, part) "Largest catalog on the register" was false: every demo supplier lists 3 teas. It now appears only when one supplier strictly leads; otherwise the label reads "From the register".
- (2) The tea-detail image tag now reads "Category photo · not a photo of this tea" or "Illustrative image · not a photo of this tea". Cards and sibling thumbnails carry their own labels.
- (4) The phone process row shows a "Swipe for all six steps" hint, and the row is keyboard-scrollable with a focus ring.
- (6) The catalog grade index spells out the trade names next to the codes.

**Open for the owner (not changed):**

- (1, rest) The homepage counters (suppliers, teas, districts, grades) are live counts from the demo database. Whether demo builds should label or hide them is a product call.
- (3) "Approved and public" next to "Business not verified" could be read as an endorsement. Codex suggests "Profile reviewed for publication" and "Business identity not verified". This changes approved status wording that tests and other routes share, so it needs an owner decision.
- (5) On phones, the district diagram (the shared S65 `DistrictRiver`) scrolls sideways and clips a marker without a scroll cue. It is shared with the regions pages.
- (7) The catalog filter rail is dense. Grouping filters under "More filters" is an M1 directory change.
- (8) The protected-contact flow cannot be shown with demo suppliers, which are rightly non-contactable. A labelled preview for an eligible supplier needs a non-demo fixture and owner approval.

## 5. Own audit and known limits

- **Repetition:** category images repeat within a class (four BP teas, six green teas). They are honest, labelled category references, but visibly repetitive. The fix is more supplier photos, or more category variants generated by the owner.
- **Phone homepage height:** 9,694 CSS px at 320 wide, up from about 8,900 before the process section. The iPhone WebKit fit test captures full pages at DPR 3 and fails above about 10,900 px, so there is roughly 1,200 px of headroom left.
- **Shared footer band:** the light band between page content and the footer is unchanged (noted in M1).
- **Diagram SVGs:** not used directly (font and reflow reasons above).
- **Generated images:** the hero and the liquor, BOP, Dust, green and white images are generated. Each use is tagged, and the manifests record the tool (`image_gen.imagegen`), prompt and date. The tool did not report a model identifier.
- **Not redesigned in M2:** `/regions/[slug]`, `/categories/[slug]`, `/rates/[id]` and article detail `/learn/[slug]`. Article detail has no published articles to design against, and its not-found and error states use the shared status page.

## 6. Brief received only in part

The M2 brief ended mid-sentence in §9 ("use reviewed and…"). Assumed for the rest:

- Rates and error states: illustrated, behaviour unchanged.
- Performance: measured as in M1.
- Deliverables: as in M1.
- Stop point: stop for owner review after M2.

Nothing beyond the public Marketplace was changed.

## 7. Owner decisions requested

1. Approve, or give direction on, the M2 pages: homepage hero and process story, supplier profile, tea detail, Knowledge Hub field guide, and the state illustrations.
2. Approve the S78 demo marks, or set `DEMO_MARK_SET = 's70'` (or list slugs in `s70Overrides`).
3. Codex items 1, 3, 5, 7 and 8 above.
4. Whether the PNG masters (about 70 MB under `design/assets/s78/originals/`, `illustrations/originals/` and `demo-logos/originals/`) should be committed. They are preserved locally but left untracked because of repository size. Manifests, contact sheets, SVGs and every WebP derivative are committed.
5. The remainder of the M2 brief, if it contained further requirements.

## 8. Verification

**Automated checks, final code:**

| Check                                                                                                                                         | Result                                                                                                                                                                                              |
| --------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm test:web`, API mode                                                                                                                     | 86 passed                                                                                                                                                                                           |
| `pnpm test:web`, fixture mode                                                                                                                 | 17 passed, 3 skipped (as before)                                                                                                                                                                    |
| `pnpm typecheck`                                                                                                                              | Pass                                                                                                                                                                                                |
| ESLint on `apps/` and `packages/` (`--max-warnings 0`)                                                                                        | Pass                                                                                                                                                                                                |
| M2 checks: labels on every generated image, demo mark scope, touch targets, focus rings, reduced motion, no-JavaScript rendering, page errors | 38 of 38 pass                                                                                                                                                                                       |
| Interaction recording: filters, compare, grade index by keyboard, process row                                                                 | 34 of 34 pass                                                                                                                                                                                       |
| Captures: 320, 360, 375, 390 and 430 px plus 1024 and 1440 px                                                                                 | 59 captures, no overflow or clipped text found. Taken before the last Codex fixes and the verification fixes below; key pages were rechecked by the M2 checks. Not committed (`tmp/s78/shots/m2/`). |
| Secret scan of the files to be committed                                                                                                      | Clean                                                                                                                                                                                               |

Root `pnpm lint` fails with 772 errors, all in files M2 did not change: the vendored `.agents/skills/impeccable/scripts` bundle (tracked since the S70 baseline) and the image preparation script `design/assets/s78/prep-images.cjs` (committed in M1). Both are Node scripts outside the app, and neither is in the ESLint ignore list. Fixing this means either ignoring them or adding Node globals; left for the owner.

**Fixed during verification:**

- The grade index's trade code (BOP, BP) was decorative only after the names were spelled out, so screen readers heard "Broken Orange Pekoe" with no code. The code is now repeated for assistive technology.
- The shared status page's new illustration was an eager image. Next includes the root not-found boundary in every page's payload, so every Marketplace page preloaded the 404 illustration. It is now lazy, as the photograph it replaced was.
- `/learn`: the new band photograph (145 KB, a CSS background found late) slowed LCP. It now uses a 37 KB softened copy behind the scrim, and the band preloads its background on every page that uses it.

**Performance:** phone 390 × 844, 4× CPU throttle, throttled network, median of 3 runs.

| Page             | LCP    | CLS   | Transfer | LCP element |
| ---------------- | ------ | ----- | -------- | ----------- |
| `/`              | 2.52 s | 0.039 | 921 KB   | Hero image  |
| Supplier profile | 1.98 s | 0     | 879 KB   | Demo notice |
| Tea detail       | 2.78 s | 0     | 917 KB   | Main image  |
| `/companies`     | 1.94 s | 0     | 617 KB   | Lede        |
| `/teas`          | 2.10 s | 0     | 1,049 KB | Lede        |
| `/learn`         | 3.45 s | 0     | 1,181 KB | Header band |

- Home: about 3.0 s in M1, now 2.5 s.
- Tea detail and `/learn` miss the 2.5 s target.
- `/learn` was not measured in M1. It loads the band and the field guide's lazy images, which fall inside Chrome's lazy-load distance on a slow connection.
- On the homepage, the first explorer photograph is eager-loaded (an M1 choice) and competes with the hero.
- These are lab figures from a local production build, not field data.
