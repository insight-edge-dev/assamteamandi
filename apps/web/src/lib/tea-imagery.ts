import { photoCredits as photos } from './photo-credits';

/**
 * S78 category imagery for the tea catalog.
 *
 * One mapping from a tea's class (type, processing, grade) to a category
 * image. Order of preference, applied by the caller and here:
 *
 * 1. The supplier's own published image (always first, outside this file).
 * 2. A licensed category photograph, when it accurately shows the class.
 *    Caption: "Category photo".
 * 3. A generated concept image (S78 owner-run pack, design/assets/s78/
 *    manifest.json). Label: "Concept visual". Never presented as a
 *    supplier's product, premises or evidence.
 * 4. null: the caller renders a typographic grade panel.
 *
 * The M1 BOP crop was a close-up of the BP photograph, so it did not show a
 * different grade, and the M1 Dust photograph showed leaf in a drying drum
 * that reads as liquid at card size; both now use generated images. Green and white had
 * no honest Assam photograph and use generated images only.
 */
export type ClassImage = {
  /** 960 px and 560 px wide 4:3 crops. */
  src: { large: string; small: string };
  alt: string;
  caption: string;
  credit: string;
  generated: boolean;
};

type Key = keyof typeof photos;

function photo(file: string, key: Key, caption: string): ClassImage {
  const p = photos[key];
  return {
    src: {
      large: `/images/s78/${file}-960.webp`,
      small: `/images/s78/${file}-560.webp`,
    },
    alt: p.alt,
    caption,
    credit: `${p.title} · ${p.author} · ${p.license}`,
    generated: false,
  };
}

function concept(file: string, alt: string, caption: string): ClassImage {
  return {
    src: {
      large: `/images/s78/gen/${file}-960.webp`,
      small: `/images/s78/gen/${file}-560.webp`,
    },
    alt,
    caption,
    credit:
      'Concept visual created for Assam Tea Mandi. Not a supplier photograph.',
    generated: true,
  };
}

/** Generated tea images, also used by detail pages and the homepage. */
export const conceptImages = {
  ctcBp: concept(
    'ctc-bp-dry',
    'A loose heap of dark, round CTC tea granules on a pale ceramic tray',
    'CTC granules',
  ),
  ctcBop: concept(
    'ctc-bop-dry',
    'Small, even CTC tea granules spread in a flat heap on linen',
    'Smaller CTC granules',
  ),
  ctcDust: concept(
    'ctc-dust-dry',
    'A small cone of very fine dark tea dust on slate',
    'Fine CTC dust',
  ),
  orthodoxBlack: concept(
    'orthodox-black-dry',
    'Long, twisted black tea leaves with golden tips on a wooden board',
    'Twisted whole leaf with tips',
  ),
  orthodoxGreen: concept(
    'orthodox-green-dry',
    'Dark olive-green twisted green tea leaves spread on a pale tray',
    'Rolled green leaf',
  ),
  white: concept(
    'white-assam-dry',
    'Downy silver-grey tea buds with a few pale leaves on cream paper',
    'Downy buds',
  ),
  ctcLiquor: concept(
    'ctc-liquor',
    'A white tasting bowl of deep red-brown tea beside a dish of wet, coppery CTC leaf',
    'A strong CTC cup and its infused leaf',
  ),
  orthodoxLiquor: concept(
    'orthodox-liquor',
    'A white tasting bowl of clear amber tea beside a dish of wet whole leaf',
    'An orthodox cup and its infused leaf',
  ),
  greenLiquor: concept(
    'green-liquor',
    'A white bowl of pale yellow-green tea beside a dish of bright green wet leaf',
    'A green tea cup and its infused leaf',
  ),
} as const;

const classes: Record<string, ClassImage[]> = {
  'ctc/bp': [
    photo('tea-ctc-bp', 'granules', 'Category photograph: CTC granules'),
  ],
  'ctc/bop': [conceptImages.ctcBop],
  // The licensed drum photograph (tea-ctc-dust) reads as brown liquid at
  // card size, so it does not accurately show Dust; the generated image does.
  'ctc/dust': [conceptImages.ctcDust],
  'orthodox/whole-leaf/black': [
    photo(
      'tea-orthodox-a',
      'orthodox',
      'Category photograph: orthodox Assam leaf with tips',
    ),
    photo(
      'tea-orthodox-b',
      'black',
      'Category photograph: twisted Assam black leaf',
    ),
  ],
  'orthodox/whole-leaf/green': [conceptImages.orthodoxGreen],
  white: [conceptImages.white],
};

/** Stable small hash so a tea keeps the same alternate crop between renders. */
function pickIndex(seed: string, n: number) {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % n;
}

export function classImageFor(tea: {
  id: string;
  teaType: { slug: string };
  processingMethod?: { slug: string } | null;
  grade?: { slug: string } | null;
}): ClassImage | null {
  const process = tea.processingMethod?.slug;
  const grade = tea.grade?.slug;
  if (tea.teaType.slug !== 'white' && (!process || !grade)) return null;
  const type = tea.teaType.slug;
  const list =
    type === 'white'
      ? classes.white
      : type === 'black'
        ? (classes[`${process}/${grade}`] ??
          classes[`${process}/${grade}/black`])
        : classes[`${process}/${grade}/${type}`];
  if (!list?.length) return null;
  return list[pickIndex(tea.id, list.length)] ?? null;
}

/** Short trade label for a grade, used by the grade mark. */
export function gradeCode(
  grade: { slug: string; name: string } | null | undefined,
) {
  if (!grade) return null;
  return grade.slug === 'whole-leaf' ? 'WL' : grade.name.toUpperCase();
}

/**
 * Discreet label shown on an image that is not the supplier's own: a licensed
 * photograph of the kind of leaf, or a generated concept visual. Provenance
 * stays in design/assets/s78/manifest.json and the footer credits.
 */
export function imageLabel(image: ClassImage) {
  return image.generated ? 'Concept visual' : 'Representative image';
}

/** Short description after the label, e.g. "CTC granules". */
export function imageDetail(image: ClassImage) {
  return image.caption.replace('Category photograph: ', '');
}

/** The cup-and-infusion image matching a tea's style, if any. */
export function liquorImageFor(tea: {
  teaType: { slug: string };
  processingMethod?: { slug: string } | null;
}): ClassImage | null {
  if (tea.teaType.slug === 'green') return conceptImages.greenLiquor;
  if (tea.teaType.slug !== 'black') return null;
  if (tea.processingMethod?.slug === 'ctc') return conceptImages.ctcLiquor;
  if (tea.processingMethod?.slug === 'orthodox')
    return conceptImages.orthodoxLiquor;
  return null;
}

/** Expanded trade name for common grade codes, when it is standard. */
export function gradeLongName(grade: { slug: string; name: string } | null) {
  if (!grade) return null;
  const names: Record<string, string> = {
    bp: 'Broken Pekoe',
    bop: 'Broken Orange Pekoe',
    dust: 'Dust',
    'whole-leaf': 'Whole leaf',
  };
  return names[grade.slug] ?? grade.name;
}
