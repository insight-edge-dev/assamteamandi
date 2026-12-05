# S78 owner image pack (run in native VS Code Codex)

Image generation could not be reached from this Claude session. `codex exec`
on the ChatGPT-account login reported the built-in image tool unavailable for
every listed model and offered only an API-key fallback, which is paid and
not approved. Native VS Code Codex may expose the tool. Run this pack there.

## How to run

1. Open this repository in VS Code with the Codex extension and start a new
   Codex chat.
2. Paste everything in the "Prompt to paste" section below.
3. When it finishes, check that `design/assets/s78/generated/` holds the
   ten PNG files and `manifest.json`.
4. Tell Claude "S78 images are ready". Claude will then:
   - review each image for accuracy (correct leaf style, no text or logos,
     no people),
   - crop it to 960/560 px WebP in `apps/web/public/images/s78/`,
   - add entries in `apps/web/src/lib/tea-imagery.ts` with
     `generated: true`.

## How generated images are labelled

- Every use carries the caption "Illustrative image". They are never shown
  as a supplier's product or as a photograph of a real place.
- They replace only the typographic grade panels (green, white) and add a
  second crop per CTC grade. Licensed photographs stay where they are.
- `manifest.json` (written by Codex) and `design/assets/s78/manifest.json`
  record the prompt, tool, model and date for each file.

## Prompt to paste

Generate the following images with your image generation tool. Generate each image separately, one call per image. After each one, save the PNG into this repository at `design/assets/s78/generated/<filename>`. Do not edit any other file except `design/assets/s78/generated/manifest.json`.

Shared art direction for every image:

- Documentary still-life realism for a B2B Assam tea trade platform.
- Natural soft daylight, gentle shadows.
- Warm parchment and deep tea-green palette; restrained brass accents only where natural.
- No text, letters, numbers, labels, logos, brand packaging, watermarks, people or faces.
- No steam clouds, flowers, decorative props or retail packets.
- Photographic, high detail, believable materials.
- Landscape 3:2 (1536x1024).

Images:

1. `ctc-bp-dry.png`: Macro top-down photograph of Assam black CTC tea, Broken Pekoe (BP) grade: hard, round, dark brown-black granules about 1.5 to 2 mm, uniform, a few slightly larger pellets, heaped loosely on a matte off-white ceramic tasting tray. Shallow depth of field at the edges.
2. `ctc-bop-dry.png`: Macro photograph of Assam black CTC tea, Broken Orange Pekoe (BOP) grade: smaller, even, tightly curled dark granules about 1 mm with a faint brown-reddish sheen, spread in a wide flat heap with a clean diagonal edge on a pale linen-textured surface, low side light from the left.
3. `ctc-dust-dry.png`: Close photograph of Assam CTC tea Dust grade: very fine, almost powder-like dark brown particles, small conical heap on a dark slate surface with a few loose particles scattered at the base.
4. `orthodox-black-dry.png`: Macro photograph of Assam orthodox black tea, whole leaf FTGFOP style: long, wiry, twisted dark leaves with abundant golden-orange tips, loosely arranged on a warm wooden tasting board, raking morning light that makes the golden tips glow.
5. `orthodox-green-dry.png`: Top-down photograph of loose Assam green tea leaves made by the orthodox method: dark olive-green twisted leaf with a few lighter buds, spread thinly on an unglazed pale ceramic tray, overcast daylight.
6. `white-assam-dry.png`: Close photograph of Assam white tea: downy silver-grey buds with a few small pale green-grey leaves, loosely heaped on handmade cream paper, gentle side light showing fine hairs.
7. `ctc-liquor.png`: Tea tasting photograph: a white porcelain professional tasting bowl filled with strong, deep red-brown CTC tea liquor, a brewed leaf infusion (dark coppery wet leaf) on the inverted lid beside it, on a white tasting bench. Viewed at 45 degrees.
8. `orthodox-liquor.png`: Tea tasting photograph: a white professional tasting bowl with bright, clear amber-golden orthodox Assam tea liquor, wet coppery whole-leaf infusion on the lid beside it, on a wooden tasting bench, window light.
9. `green-liquor.png`: Tea tasting photograph: a white tasting bowl with pale yellow-green tea liquor and bright green wet leaf infusion on the lid beside it, on a pale bench, soft daylight.
10. `tasting-room.png`: Wide, quiet photograph of a tea tasting room in an Assam tea factory office: a long tasting bench with neat rows of white tasting cups and small heaps of graded dry leaf in front of each, morning light from tall windows, deep green walls, no people visible. Keep the left 40% of the frame calm and uncluttered.

After all images are saved, write `design/assets/s78/generated/manifest.json` as a JSON array with one object per image: {"file": "...", "prompt": "<the exact prompt you used>", "width": <px>, "height": <px>, "tool": "<your image tool name>", "model": "<model name>", "date": "<YYYY-MM-DD>"}.

Finally, list the saved files and their pixel dimensions. If any image fails, say which and why. Do not claim an image was saved unless the file exists.

## Where each image will be used

| File                                      | Target                                   | Replaces                               |
| ----------------------------------------- | ---------------------------------------- | -------------------------------------- |
| ctc-bp-dry, ctc-bop-dry, ctc-dust-dry     | Tea catalog cards, second crop per grade | Adds variety; the licensed photos stay |
| orthodox-black-dry                        | Orthodox black cards, third crop         | Adds variety                           |
| orthodox-green-dry                        | Green tea cards                          | Typographic grade panel                |
| white-assam-dry                           | White tea cards (none listed today)      | Typographic grade panel                |
| ctc-liquor, orthodox-liquor, green-liquor | Tea detail pages (Stage M2)              | —                                      |
| tasting-room                              | Catalog or Knowledge Hub band (Stage M2) | —                                      |
