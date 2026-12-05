import { photoCredits as photos } from './photo-credits';

/**
 * S78 category imagery for the tea catalog.
 *
 * One mapping from a tea's class (type, processing, grade) to a licensed
 * category photograph, cropped by design/assets/s78/prep-images.cjs into
 * public/images/s78/. These photographs show the kind of leaf, never a listed
 * supplier's own product: every use carries a "Category photograph" caption.
 * A supplier's published product image always takes priority.
 *
 * Classes without an honest Assam photograph (green and white tea) return
 * null and render a typographic grade panel instead. When the owner-run
 * image pack (design/assets/s78/OWNER_IMAGE_PROMPTS.md) is generated and
 * reviewed, add those entries here with `generated: true` so the caption
 * says "Illustrative image" instead of crediting a photographer.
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

const classes: Record<string, ClassImage[]> = {
  'ctc/bp': [
    photo('tea-ctc-bp', 'granules', 'Category photograph: CTC granules'),
  ],
  'ctc/bop': [
    photo(
      'tea-ctc-bop',
      'granules',
      'Category photograph: CTC granules, close view',
    ),
  ],
  'ctc/dust': [
    photo(
      'tea-ctc-dust',
      'ctc',
      'Category photograph: fine CTC leaf in a drying drum',
    ),
  ],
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
  if (!process || !grade) return null;
  const list =
    tea.teaType.slug === 'black'
      ? (classes[`${process}/${grade}`] ?? classes[`${process}/${grade}/black`])
      : undefined;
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
