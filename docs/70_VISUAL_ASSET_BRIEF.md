# S70 visual asset brief and manifest

**Manifest:** `apps/web/public/demo-media/manifest.json` (version `s70-1`). It maps verified organisation IDs and slugs to files that exist; nothing in it is guessed.

## Delivered in session 1 (hand-authored SVG, no generator)

| Organisation ID                      | Slug                   | Roles (from API)           | Direction                                      | File                                            |
| ------------------------------------ | ---------------------- | -------------------------- | ---------------------------------------------- | ----------------------------------------------- |
| 5f83d1b0-14a7-4d1c-96cd-119405b4d40f | borpathar-leaf-works   | factory, manufacturer      | Industrial: gear ring around a leaf            | `demo-media/suppliers/borpathar-leaf-works.svg` |
| 9f64b21e-3b62-41cb-b5a0-8d5ec2ad8ddd | brahmaputra-tea-house  | brand, wholesaler          | Editorial: cup over river waves                | `…/brahmaputra-tea-house.svg`                   |
| d7a9f236-8766-430c-878c-9a98f8290a5d | jorhat-tea-traders     | distributor, wholesaler    | Structured trade: stacked crates               | `…/jorhat-tea-traders.svg`                      |
| dd27c888-01df-4919-be07-68f85311dbdb | namrup-tea-collective  | bulk supplier, estate      | Agricultural: tea-hill rows and sun            | `…/namrup-tea-collective.svg`                   |
| dc1cbb07-4967-4795-a90f-20e13b9f1211 | sivasagar-leaf-company | estate, manufacturer       | Botanical: two leaves and a bud                | `…/sivasagar-leaf-company.svg`                  |
| c017f923-7477-43bb-9ff4-d5d57778058b | tezpur-tea-supply      | bulk supplier, distributor | Logistics: forward chevrons                    | `…/tezpur-tea-supply.svg`                       |
| 88e64649-0992-4adb-99a9-d442feade568 | tinsukia-tea-exchange  | bulk supplier, exporter    | International: meridian globe and leaf         | `…/tinsukia-tea-exchange.svg`                   |
| f5324789-7657-46f0-a700-00f2a49b8179 | upper-assam-tea-studio | brand, manufacturer        | Editorial product: leaf cut-out in a gold disc | `…/upper-assam-tea-studio.svg`                  |

- No text, seals, certifications or real-company branding appear in any mark.
- Each mark is about 1 KB, uses a 96 × 96 view box and is legible from 24 px.

**Studio and Admin illustrations (inline SVG components):** onboarding, empty catalog, media, pending review, changes requested, submitted, rates, and the Admin clear queue.

## Pending (for Codex when available, or a later Claude session)

| Task               | Deliverable                                                               | Constraints                                                                                                        | Output path                                       |
| ------------------ | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------- |
| Supplier covers    | One 1600 × 600 SVG or WebP cover per demo supplier, in its mark's palette | Abstract or botanical only. Not presented as photographs of the company                                            | `apps/web/public/demo-media/covers/<slug>.svg`    |
| Tea visuals        | 24 product artworks matching the record                                   | CTC must look granular; orthodox must show whole leaf; dust must look fine; green tea must not look like black tea | `apps/web/public/demo-media/teas/<productId>.svg` |
| Admin empty states | SVGs for each review queue                                                | Brand palette, no people                                                                                           | `apps/web/public/illustrations/s70/admin/`        |
| Optimisation       | `svgo` pass and size budget of 8 KB per mark                              | No visual change                                                                                                   | in place                                          |
| Independent review | Codex design and code review of Studio and Admin diffs                    | Read-only                                                                                                          | report only                                       |

**Rules for delegated work:**

- Write only to the listed folders and update `manifest.json`.
- Never modify application code.
- Use real IDs from the manifest.
- Claude validates, integrates and tests each result.

**Photorealistic assets:** none were produced, because no generator is available. They stay pending until an authorised tool exists.

## Session 2 additions (manifest s70-2)

- **Generator:** `apps/web/scripts/generate-demo-art.mjs` draws procedural, original SVG and writes `src/lib/demo-art.generated.ts`, so the app only references files that exist. Each product ID seeds its own random layout, so every tea is distinct.
- **24 tea illustrations** (`demo-media/teas/<productId>.svg`), drawn from each record's processing and grade:
  - CTC BP: medium granules;
  - CTC BOP: small granules;
  - CTC dust: fine particles;
  - orthodox black: long twisted leaf with occasional golden tips;
  - orthodox green: flat green leaf.
- **File size:** 412 KB in total; the largest (dust) is 44 KB uncompressed.
- **Labelling:** shown as "Illustrative artwork · not a product photo", with alt text describing what is depicted.
- **8 cover banners** (`demo-media/covers/<slug>.svg`) use each supplier's palette and role motif: factory grid, estate rows, crates, meridians or editorial disc.
- **Not produced:** gallery photographs, photorealistic images, and dedicated Admin queue illustrations beyond the existing clear-queue art. No image generator is available, and Codex was not called because its quota resets on 3 December 2026 at 22:28.
