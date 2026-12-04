# S77 pilot screens: Marketplace home, Studio overview, Admin product review

Date: 4 December 2026. Branch `s74/full-platform-ui-ux`. Status: **implemented locally, stopped for owner review. Not owner-approved.** The rest of the platform was not redesigned.

## 1. What changed

S77 combines the S76 concepts into one identity:

- **Concept B:** editorial serif accents (Fraunces) over a contemporary sans (Instrument Sans), with Bricolage Grotesque kept for the homepage title.
- **Concept A:** large, credited photography.
- **Concept C:** working discovery tools.
- **Compact operational styling** for Studio and Admin.

The palette is parchment `#F4EFE3`, dark tea green `#0F241D`/forest `#183F35`, controlled brass `#A8782C`/`#D9B46A`, and clay `#A85F2C` for "needs you" states. The logo is unchanged.

All three screens are real routes on the existing Next.js, NestJS, Prisma, PostgreSQL and Better Auth stack. No API, schema, auth, contact, privacy, approval, verification or tenant rule changed. Nothing was seeded, reset, migrated, deployed or pushed.

### 1.1 Marketplace homepage (`/`)

Files:

- `apps/web/src/components/marketplace/pilot-home.tsx` (server)
- `apps/web/src/components/marketplace/pilot-home-register.tsx` (client)
- `apps/web/src/components/marketplace/pilot-home.module.css`
- `apps/web/src/app/page.tsx`

The old exchange components stay in the repo for the design lab.

| Section                      | Content                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Opening                      | Full-bleed licensed photograph (CC0 tea pluckers). It uses an art-directed `<picture>`, with a tall crop below 48rem and the wide crop above. The title is "Rooted in Assam." in Bricolage, then "Built for trade." in Fraunces. The existing supplier/tea search sits on the photograph.                                                                                                                                              |
| Who it serves                | Three plain lines: buyers, manufacturers and traders, and direct contact. A live ledger shows suppliers, teas, districts and grades, all counted from the public API.                                                                                                                                                                                                                                                                  |
| Start from the leaf          | A discovery tool. CTC / Orthodox / Green / White are native radio buttons that switch panels with CSS `:has()`, so it works without JavaScript and with arrow keys. Each panel shows one licensed category photograph labelled "Category photograph, not a listed supplier's tea", the grades listed with live counts (linking to filtered `/teas`), the suppliers that list them, and a catalog link. An empty style says so plainly. |
| Who makes and trades it      | The supplier with the largest catalog (by real product count) gets a dark profile card with three of its teas. Next to it is a register of every other supplier, with a district filter whose count is announced to screen readers. The full list is server-rendered.                                                                                                                                                                  |
| Recently listed teas         | A ruled table of grade, tea, supplier, style and origin. It collapses to rows on phones. No product images, so no photograph pretends to be a product.                                                                                                                                                                                                                                                                                 |
| From listing to conversation | Three steps: compare in the open, sign in and verify, talk to the supplier directly. The copy states that a quote is informational and that a buyer's phone and email are never sent because they clicked.                                                                                                                                                                                                                             |
| For manufacturers            | The Draft, Review, Public pipeline and a link into Studio.                                                                                                                                                                                                                                                                                                                                                                             |

Motion is limited to:

- the hero photograph settling;
- the title and search rising once;
- a crossfade when the explorer changes;
- staggered register rows when the filter changes;
- arrow nudges on hover (fine pointers only).

All motion is transform and opacity only, and disabled under `prefers-reduced-motion`.

### 1.2 Manufacturer Studio overview (`/studio/[id]/overview`)

Files: `apps/web/src/components/studio/studio-overview.tsx` and `overview.module.css`. The same seven owner-scoped API calls as before; the data logic is unchanged.

- **Identity band (dark tea green):**
  - logo or initials, company name in Fraunces, legal name and city;
  - Public profile / Edit profile buttons;
  - a three-part state strip: publication, business verification (always a separate badge), and buyer contact;
  - the publication rail.
  - If the profile is approved but has no live tea or no approved contact method, a sentence says exactly what buyers cannot yet see. This came from the Codex critique.
- **Next steps:** the existing task logic, unchanged.
- **Your teas:**
  - a proportion bar and legend from real status counts;
  - up to six actual tea rows with status badges, owner-actionable rows first;
  - a composed empty state whose wording depends on whether the business is approved.
- **Media:** Logo, Cover, Gallery and Brochure slots, each with its real file count and latest review status, or "Not added". It shows no scan results and makes no claim about scanning.
- **Workspace:** the S73 table, kept intact (the tests depend on its cell order).
- **Rail:**
  - review feedback with a count;
  - quick actions;
  - a note that publication and verification are separate and that contact analytics count clicks, not messages or sales.
- **Loading:** a skeleton shaped like the page. **Errors:** the existing sign-in / unavailable alerts.

No commercial metric is shown or invented.

### 1.3 Admin product review (`/product-reviews`, `/product-reviews/[id]`)

Files: `apps/admin/src/app/product-reviews/[[...review]]/page.tsx` and the new `product-review.module.css`. It uses the same API endpoints, server action and `DecisionForm`.

**Queue:**

- status tabs (In review, Changes requested, Approved, Rejected) showing **real totals** from the API with the same search applied; a failed count stays blank and is never shown as zero;
- Company / Product search, with "Apply filters" and Clear;
- a result line;
- a dense table of listing and supplier, request and version, status, submitted date, and waiting time;
- a composed empty state; the pager.

**Case:**

- a queue rail of submissions in review, shown at 90rem and wider;
- a case header with supplier, submitted date, waiting time or decision date, and "Fields changed N of M";
- an amber summary of the changed field names;
- the full field and specification comparison, where changed rows get a brass edge, the current value struck through and the proposed value bold;
- a **Changed fields only** checkbox, CSS-only;
- product media statuses exactly as the API reports them;
- a sticky decision panel, with the reason required for corrections or rejection, an explicit confirmation, and the existing modal confirmation for rejection;
- a version history timeline.

Two notes on the case page:

- **Reviewer audit line.** The history shows "Reviewer <id>" in small monospace text on admin-only pages. I briefly removed it as an internal ID. The S60 acceptance journey asserts this audit trail on purpose, so it was restored and the test left unchanged. Whether admins should see a reviewer name instead of an ID is an owner/API decision.
- **Decided cases.** A decided case shows "This version is approved / changes requested / rejected. No further decision is open." It is driven only by the API status, never by an assumed success.

Waiting time is shown as plain days. The dot turns clay at 7+ days as a visual cue only; no service-level target is implied.

## 2. Evidence (local only, not committed)

| Item                                                                                                                       | Path                                             |
| -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| Before screenshots: home, Studio, admin queue at 1440/1024/768/390/320 Chromium plus 390 WebKit                            | `tmp/s77/shots/before/`                          |
| After screenshots, same matrix (demo data)                                                                                 | `tmp/s77/shots/after/`                           |
| Populated admin queue and case at 1440/1024/768/390/320, changed-only, reject confirmation (synthetic fixture)             | `tmp/s77/shots/after-fixture/`                   |
| Admin recording (queue, case, changed-only, keyboard to decision, reject confirmation dialog then Escape; nothing decided) | `tmp/s77/admin-review-recording.webm`            |
| Homepage and Studio walkthrough recording                                                                                  | `tmp/s77/recording/home-studio-walkthrough.webm` |
| Codex design critique (raw)                                                                                                | `tmp/s77/codex-critique.txt`                     |

Note on the after screenshots: the homepage captures in `after/` were taken before the 390px fixes in §4. The fixed homepage was re-captured as `tmp/s77/shots/final/`.

### Before and after

| Screen       | Before (S75/S76 state)                                                                                                                                                            | After (S77)                                                                                                                                                                                                                          |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Home         | Split hero with a small framed photo and a procedural "plate" illustration. Long narrative sections (bush to bag, methods, grades, terms). Generated SVG plates repeated per tea. | One full-bleed photograph and search. An audience line and live ledger. A working leaf-style explorer. Lead supplier plus a filterable register. A ruled catalog table with no repeated tea imagery. Three-step contact explanation. |
| Studio       | One white bordered surface: header, tasks, workspace table, light rail. Large empty white areas when there was no data.                                                           | Dark identity band with separate state badges and readiness note. Tea list with status bar, media slots, quick actions. A composed empty state instead of blank space.                                                               |
| Admin review | Generic queue table, and a case with a plain comparison, a media list and a basic history.                                                                                        | Status tabs with real totals, compact table with waiting age, queue rail, changed-field summary and filter, struck-through diffs, sticky decision, version timeline with the reviewer audit line.                                    |

## 3. Asset manifest

| Asset                                               | Where used                                                     | Type                                                                                                                        | Source / licence                        |
| --------------------------------------------------- | -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| `images/marketplace/pluckers-wide.webp` / tall crop | Home hero                                                      | **Real photograph**, not of a listed supplier (caption says so)                                                             | Nayan j Nath, CC0                       |
| `ctc-granules-macro.webp`                           | Explorer, CTC                                                  | Real photograph, category illustration                                                                                      | USAGI-WRP, CC BY 3.0                    |
| `orthodox-leaf.webp`                                | Explorer, Orthodox                                             | Real photograph, category illustration (an Assam SFTGFOP1)                                                                  | soultea.de / André Helbig, CC BY-SA 3.0 |
| `green-leaf.webp`                                   | Explorer, Green                                                | Real photograph, category illustration. **Not Assam tea (Longjing).**                                                       | Romain Guy, CC BY-SA 2.0                |
| `white-tea.webp`                                    | Explorer, White                                                | Real photograph, category illustration. **Not Assam tea (Silver Needle).**                                                  | LDFrancis, public domain                |
| `estate-river.webp`                                 | Contact section                                                | Real photograph, generic estate                                                                                             | TR3268, CC0                             |
| `estate-lakhimpur-shade.webp`                       | Manufacturers band                                             | Real photograph, generic estate                                                                                             | Joli, CC BY-SA 4.0                      |
| `/demo-media/suppliers/*.svg`                       | Lead card and register marks                                   | **Illustrative** marks for fictional demo suppliers (S70), shown outside production only; every demo row is labelled "Demo" | Original, in repo                       |
| Initials marks                                      | Suppliers without a demo mark; Studio without an approved logo | Typographic placeholder                                                                                                     | Generated in code                       |
| Studio logo                                         | Studio identity band when an approved logo exists              | **Real owner upload** (private route)                                                                                       | Owner                                   |
| Generated images                                    | None                                                           | **No generated images are used anywhere.** No image-generation tool was available.                                          | —                                       |

Every photograph is credited on the page. None is presented as a supplier's product or factory. The two non-Assam category photographs are the weakest assets and the first candidates for replacement.

## 4. Fixes made during QA

- 390px homepage:
  - style tabs collided ("OrthodoxGreen"), so they are now 2 by 2 below 30rem;
  - wrapped supplier links started with a stray "·", so the separators are removed;
  - the API excerpt was cut mid-word ("demonstration ca"), so it now ends on a whole word with an ellipsis;
  - "Dibrugarh, Dibrugarh" appeared where city equals district, so the city is omitted when it matches.
- Studio: the reviewer's reason appeared twice (tea row and feedback rail), which also broke the S73 test's strict text lookup. It is kept in the feedback rail only.
- Performance: stopped the S76 status-page photograph being preloaded on every route, and capped the tall hero request (§8).
- Admin, from the Codex critique: at 1440 the case felt cramped, so the queue rail is narrower (13.5rem) and the decision column 18.5rem. The phone status tabs get an edge fade to signal that they scroll.

## 5. Codex delegation (honest record)

- **Image generation:** the connected Codex CLI (0.172.0, model `gpt-6-luna`; the default `gpt-5.5` was refused) exposes no image-generation tool. This was confirmed once and not retried. No images were generated, and no SVG illustrations were substituted.
- **Design critique:** Codex reviewed four after screenshots (home 1440, Studio 1440, admin case 1440, admin queue 390) in a read-only sandbox. Its eight points, and what was done:
  1. Demo banner versus contact copy: **not changed**. The banner is site chrome outside the pilot, and the copy is accurate for production. Left for owner decision.
  2. Homepage too long: **not changed**. The section order was kept for review. Owner decision.
  3. Small labels: partly addressed. Body and table text sit at 0.8125–0.9375rem; caption text stays at 0.6875rem.
  4. Too many rounded Studio cards: **not changed**. Noted as a valid open point (see §7).
  5. A "Published" business could look buyer-ready: **fixed** with the readiness sentence.
  6. Admin case cramped: **fixed** with narrower rails.
  7. Admin has no serif: **intentional**. Admin has no Fraunces dependency, and adding one was out of scope.
  8. Mobile tabs clipped: **fixed** with the edge fade. Waiting age is also stated in text, not by colour alone.

## 6. Owner-run image prompts (Codex chat with image generation)

None of these have been generated. They are for the owner to run, review and approve. **Every output must be labelled "Illustrative image, not a supplier photograph" wherever it is used, and must never stand in for a real supplier's product, garden or factory.** Save originals to `design/assets/s77/originals/`, and keep the prompt text next to each file as `<name>.prompt.txt`.

Shared direction for all prompts: Assam tea trade, documentary still-life realism, natural window or overcast light, warm parchment and deep tea-green palette with restrained brass. No text, logos, people's faces, brand packaging or watermarks. No exaggerated steam, no props suggesting retail packets. Reference for palette and restraint: `references/Brand_Direction_Modern_Tea_Market.png`.

| #   | Filename                                    | Size (px)                                         | Replaces                                           | Prompt                                                                                                                                                                                                                                                                                                                                                                   |
| --- | ------------------------------------------- | ------------------------------------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | `leaf-green-assam-2400x1800.png`            | 2400 × 1800 (4:3)                                 | Explorer "Green" (currently a Longjing photo)      | "Top-down documentary photograph of loose Assam green tea leaves, dark olive-green twisted leaf with a few lighter buds, spread thinly on an unglazed pale ceramic tray. Soft overcast daylight from the left, shallow shadows, faint linen texture beneath. Warm neutral grade, no props, no text."                                                                     |
| 2   | `leaf-white-assam-2400x1800.png`            | 2400 × 1800 (4:3)                                 | Explorer "White" (currently a Silver Needle photo) | "Close documentary photograph of withered and dried Assam white tea: downy silver-grey buds with a few small leaves, loosely heaped on handmade cream paper. Gentle side light that shows the fine hairs, muted parchment background, no props, no text."                                                                                                                |
| 3   | `hero-trade-floor-3200x2000.png` (optional) | 3200 × 2000 (16:10), plus a 1560 × 1800 tall crop | Alternative homepage opening, owner choice only    | "Wide, quiet documentary scene of a tea sampling table in an Assam factory office: rows of white tasting cups and small heaps of graded black leaf (whole leaf to dust) on a long wooden table, morning light from tall windows, deep green walls, no people visible, no text or labels, calm and businesslike." The left 40% must stay visually quiet for the headline. |
| 4   | `grades-ladder-2400x1200.png`               | 2400 × 1200 (2:1)                                 | Future grade guide (not used in S77)               | "Studio photograph of six small heaps of Assam black tea arranged left to right from large whole leaf to fine dust, on a dark slate surface, even soft light, top-down, generous spacing, no labels, no text."                                                                                                                                                           |

After generating: crop and export WebP at 1600, 960 and 640 px widths into `apps/web/public/images/marketplace/generated/`. Add each to a new `generatedImages` list (separate from `photoCredits`) with an `illustrative: true` flag, so captions always say "Illustrative image".

## 7. Verification

See §8 for the commands and counts.

- **Widths:** 1440, 1024, 768, 390 and 320 in Chromium, plus 390 in WebKit for all three screens. No horizontal overflow, broken images or console errors (`shots.cjs`). The admin fixture also covered 360, 375 and 430 through the product-review spec.
- **Keyboard:** the homepage test contract still passes (skip link, main, search scope, field; 3px focus). Explorer radios respond to arrow keys. The Studio workspace table keeps row focus. The admin decision controls are in tab order (reason, then the confirmation checkbox), and the reject dialog opens and closes with Escape. Focus return comes from the native `<dialog>` and was not separately asserted.
- **No JavaScript:** the homepage renders fully; the explorer switches with CSS; the register lists every supplier.
- **Reduced motion:** no running animations on the homepage.

## 8. Test results

No test was edited or loosened.

| Check                                                                                                 | Result                                                                     |
| ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Web and admin typecheck (`tsc --noEmit`), scoped ESLint `--max-warnings 0`, Prettier on changed files | Pass                                                                       |
| `pnpm --filter @assam/web build`, `pnpm --filter @assam/admin build`                                  | Pass                                                                       |
| `pnpm --filter @assam/api test:web`, API mode                                                         | 86 passed                                                                  |
| `pnpm --filter @assam/api test:web`, fixture mode                                                     | 17 passed, 3 skipped (both engines; final build)                           |
| `apps/admin`: `pnpm exec playwright test` (Chromium and iPhone WebKit)                                | 16 passed, 2 skipped (trusted-ingress, already skipped before this change) |
| `pnpm --filter @assam/api test:acceptance` (disposable database)                                      | 2 + 2 passed, cleanup verified (on the second run; see failures below)     |
| Interaction checks on the demo (`tmp/s77/record.cjs`)                                                 | 14 of 14                                                                   |
| Screenshot sweep (`tmp/s77/shots.cjs`, 18 captures per run)                                           | No overflow, broken images or console errors                               |

**Failures seen and resolved during S77**

1. `s73-studio-visual.spec.ts` failed in both engines: a strict-mode match on the reviewer's reason, which I was showing twice. Fixed in the UI (§4).
2. The acceptance journey failed because I had removed the reviewer ID from admin history. Restored (§1.3).
3. Acceptance Gate 3 failed once: after a password reset, sign-in went to `/account/verify-phone` instead of `/account`. S77 changed no auth or account code, and Gate 3 passed on the immediate re-run. It is recorded as intermittent and unexplained.
4. The first walkthrough run reported "lead card opens profile" as failed. The check read the URL before client-side navigation finished. The link was verified separately and the check now waits for the URL.

### Performance

Measured with `tmp/s76/perf.cjs`: 390 × 844 at 3x, 4x CPU throttle, 1.6 Mbps and 150 ms latency, cache off, median of 3 runs.

| Homepage               | LCP                       | CLS     | TBT        | Transfer   | DOM nodes |
| ---------------------- | ------------------------- | ------- | ---------- | ---------- | --------- |
| S76 optimised (before) | 4048 ms (text)            | 0       | 589 ms     | 1447 KB    | 3006      |
| S77, first measurement | 5752 ms (hero image)      | 0       | 721 ms     | 1311 KB    | 637       |
| S77 final              | 5304–5368 ms (hero image) | 0–0.038 | 687–702 ms | 969–990 KB | 637       |

Between the first and final S77 measurements:

- The S76 error/not-found status page's `<img>` was being hoisted by React into a `<link rel="preload">` for a 342 KB raw photograph on **every** route. It is now `loading="lazy"`. This was a pre-existing S76 regression.
- The tall hero crop no longer requests an upscaled 1200 px file on 3x phones.

**The S77 homepage LCP is still about 1.3 s slower than S76** under this throttle, because the LCP is now a 206 KB photograph rather than text. Options for the owner:

- re-encode a lighter 640 px tall crop;
- accept the trade-off for the photographic opening;
- or return to a text-first opening.

CLS varied between runs (0 and 0.038).

## 9. Limitations and failed or unverified checks

- **Not owner-approved.** Automated checks are not visual approval.
- The demo product-review queue is empty, so populated admin views come only from synthetic fixtures. No submission was created in the demo database.
- The approved owner's first demo business has no teas, so the populated Studio tea list was verified with the S73 synthetic fixture (5 teas), not the demo database.
- 1024 and 768 were not captured in WebKit; only 390 was.
- No real-device testing (iOS Safari or Android Chrome hardware).
- The Studio overview still uses rounded panels (Codex point 4). Flattening it into one ruled surface is a reasonable next iteration if the owner prefers it.
- The global preview banner, header and footer CTA band are unchanged and sit outside the pilot. The footer CTA band repeats the homepage's manufacturer call to action.
- Two explorer photographs are non-Assam category images (see §3).
- Admin tab totals cost four extra API calls per queue load. This is acceptable locally but untested at production volume.
- The existing admin spec's queue screenshot (`capture(page,'product-review-queue')`) can catch the route's loading boundary because the queue page now makes five requests. The test still passes; the populated queue was captured separately.
