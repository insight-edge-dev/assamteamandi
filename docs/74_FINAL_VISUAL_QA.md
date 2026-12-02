# S70 visual QA and test results (session 1)

All results are from real runs on 2 December 2026, against the final builds of this session.

## Automated suites

| Check                                                                                                            | Result                                                                                               |
| ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| TypeScript (web, admin)                                                                                          | Pass                                                                                                 |
| ESLint (web src, tests, acceptance; admin src, tests)                                                            | Pass, 0 warnings                                                                                     |
| Prettier (web, admin)                                                                                            | Pass                                                                                                 |
| Production builds (web, admin)                                                                                   | Pass                                                                                                 |
| S60 plus Gate 3 acceptance (disposable database, real Better Auth, offline delivery), Chromium and iPhone WebKit | 4/4                                                                                                  |
| `accounts.spec.ts` and `auth-s2.spec.ts` (api mode)                                                              | 50/50                                                                                                |
| `marketplace.spec.ts` (api mode)                                                                                 | 30/30                                                                                                |
| Admin Playwright suite                                                                                           | 14/14                                                                                                |
| Five local roles plus Marketplace (`tmp/s61b/manual-access.cjs`)                                                 | Pass, both engines; includes cross-tenant Studio denial (API 404)                                    |
| Admin coverage (`tmp/s61b/admin-coverage.cjs`)                                                                   | Pass; owner and buyer sessions rejected by Admin                                                     |
| Studio and Admin width matrix (`tmp/s70/workspace-matrix.cjs`)                                                   | 272 checks at 8 widths × 2 engines: no overflow, one h1 per page, no targets under 44 px after fixes |

**Test and harness changes**, each preserving its behaviour assertions:

- **S60:** the Studio entry step now lands on the Overview, then opens the profile.
- **`accounts.spec.ts`:** the Studio heading font is now expected to be Bricolage.
- **Admin smoke test:** waits for the contacts queue URL; this fixes a navigation race.
- **Five-role harness:** derives the business base path and matches only the account API response.

## Visual review (real screenshots, inspected)

- **Studio** (`tmp/s70/studio/`, desktop 1440 and mobile 390): approved and pending owners, Overview, profile, specialisations, contacts, revision, catalog, media, rates, evidence, plus the open mobile drawer.
- **Admin** (`tmp/s70/admin/`): sign-in, dashboard (real count 1), every queue, application detail, mobile Sections.
- **Public** (`tmp/s70/public/`): home, supplier directory with the 8 distinct demo marks, a rich profile, tea catalog, tea detail.
- **Earlier gates:** Gate 2 and 3 screenshots remain in `tmp/s67/` and `tmp/s68/`.

**Before and after:**

- Earlier screenshots of the Studio guest state are in `test-results` from previous gates.
- A signed-in Studio "before" set was not captured before the changes started. The baseline commit `5865612` can be built in a worktree to produce one if needed.

**Issues found and fixed:**

- The sidebar background ended on long pages.
- The mobile drawer opened with a focus ring on the logo.
- Legacy pages sat flat on the canvas.
- Legacy headings were too light.
- Side-stripe notices.
- Redundant back links.
- Empty top bands on the evidence, revision and specialisations panels.
- Admin queue labels collided with the sidebar labels.
- The Admin sign-in named the wrong domain.
- Demo placeholder monograms hid the new marks.

## Accessibility

- **Studio and Admin:** both have a skip link and labelled navigation landmarks.
- **Current page:** marked with `aria-current="page"`.
- **Drawer:** a native modal `<dialog>`, so focus is contained and Escape closes it.
- **Badges:** status badges carry hidden prefixes ("Publication:" and "Business verification:").
- **Icons and illustrations:** decorative icons are `aria-hidden`.
- **Keyboard:** the earlier Gate 3 keyboard and matrix checks still pass in the account and auth specs.
- **Not done:** screen-reader QA with real assistive technology.

## Performance

- **New dependencies:** none for motion; CSS transitions only.
- **Admin packages:** fonts and Phosphor were added at the versions already in the lockfile.
- **Asset sizes:** supplier marks are about 1 KB each; illustrations are inline SVG.
- **Not measured:** Lighthouse and bundle-size measurements were not run this session.

## Remaining

- **Feature components:** Studio feature components keep their original internal layouts, now restyled. Still to build:
  - a product table;
  - a media thumbnail grid;
  - a rate editor redesign.
- **Assets:** per-tea artwork and supplier covers are pending (doc 70).
- **Demo text enrichment:** needs an approved database script (doc 73).
- **Codex:** delegation is pending until the quota resets.

## Session 2 results (2 December 2026)

| Check                                                                   | Result                                                           |
| ----------------------------------------------------------------------- | ---------------------------------------------------------------- |
| TypeScript, ESLint, Prettier, web build                                 | Pass                                                             |
| S60 plus Gate 3 acceptance (with the redesigned catalog)                | 4/4                                                              |
| Account, auth and marketplace specs (api mode)                          | 80/80                                                            |
| Fixture-mode specs (Studio product review, rates, Knowledge and others) | 12/12, after fixing one Gate 3 regression                        |
| Five demo roles and cross-tenant denial; Admin coverage                 | Pass                                                             |
| Studio and Admin width matrix                                           | 272 checks: no overflow, one h1 per page, no targets under 44 px |

**Gate 3 regression found and fixed:** the "Contact unavailable" alert had replaced the API's exact message. It now shows that message again as its body.

**Performance** (Chromium, local production build; real browser measurements, not Lighthouse):

| Page                               | JS     | All transfer              | DOMContentLoaded | CLS                           |
| ---------------------------------- | ------ | ------------------------- | ---------------- | ----------------------------- |
| `/`                                | 152 KB | 1.87 MB (licensed photos) | 342 ms           | 0                             |
| `/companies`                       | 148 KB | 417 KB                    | 213 ms           | 0.184 before the fix, 0 after |
| `/companies/namrup-tea-collective` | 166 KB | 410 KB                    | 229 ms           | 0.001                         |
| `/teas`                            | 148 KB | 478 KB                    | 271 ms           | 0.247 before the fix, 0 after |
| `/rates`                           | n/a    | n/a                       | n/a              | 0.057                         |
| `/studio`                          | 220 KB | 457 KB                    | 224 ms           | 0                             |

- **CLS fix:** the footer jumped when streamed results replaced a short skeleton; the skeleton now reserves one viewport of height.
- **Lighthouse:** not installed locally, so no Lighthouse scores are claimed.

**Marketplace follow-ups fixed:**

- Tea-card values no longer break mid-word.
- The empty rate directory no longer shows a tall filter form when there is nothing to filter.

**Remaining:**

- Seeded monogram placeholders still appear under Public media; a spec asserts that image.
- Screen-reader QA with real assistive technology has not been done.
- Admin review pages have only the session 1 CSS refinements; no table or diff redesign yet.
