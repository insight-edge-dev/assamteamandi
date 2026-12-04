import Link from 'next/link';
import type { Tea } from '../../lib/api';
import { photoCredits } from '../../lib/photo-credits';
import ix from './s76.module.css';

export type PhotoKey = keyof typeof photoCredits;
export const photos = photoCredits;

/** Intrinsic sizes of the licensed files, for next/image responsive variants. */
export const DIMS: Record<PhotoKey, [number, number]> = {
  pluckers: [1600, 1040],
  estate: [1400, 880],
  river: [1200, 780],
  ctc: [900, 900],
  black: [900, 900],
  green: [900, 900],
  orthodox: [900, 900],
  white: [900, 900],
  withering: [891, 672],
  grading: [1600, 1063],
  sifter: [1600, 1063],
  granules: [1600, 1200],
  lakhimpur: [1440, 810],
  plucker: [1024, 719],
};

/** One-line credit for a licensed photograph. */
export function creditLine(key: PhotoKey) {
  const p = photos[key] as (typeof photos)[PhotoKey] & { place?: string };
  return `${p.title} · ${p.author} · ${p.license}${p.place ? ` · ${p.place}` : ''}`;
}

/**
 * A licensed category photograph for a tea, chosen only from its tea type and
 * processing method. It shows the style of tea, never the supplier's stock,
 * and every use says so.
 */
export function categoryPhoto(
  tea: Pick<Tea, 'teaType' | 'processingMethod'>,
): PhotoKey {
  if (tea.teaType.slug === 'green') return 'green';
  if (tea.teaType.slug === 'white') return 'white';
  if (tea.processingMethod?.slug === 'ctc') return 'granules';
  if (tea.processingMethod?.slug === 'orthodox') return 'orthodox';
  return 'black';
}

export const CATEGORY_NOTE = 'Category photograph, not this supplier’s tea';

export function gradeCode(tea: Pick<Tea, 'grade' | 'teaType'>) {
  if (!tea.grade) return tea.teaType.name;
  return tea.grade.slug === 'whole-leaf' ? 'Whole leaf' : tea.grade.name;
}

export function DemoDisclosure({
  allDemo,
  className,
}: {
  allDemo: boolean;
  className?: string;
}) {
  return (
    <p className={className}>
      {allDemo
        ? 'Prototype on local demo data. Every supplier shown is fictional and cannot be contacted; no prices, stock or certifications are claimed.'
        : 'Prototype on local data. Demo suppliers are marked and cannot be contacted.'}{' '}
      Contact details stay private: buyers sign in and verify before any
      supplier channel opens, and suppliers never receive a buyer’s phone or
      email from a click.
    </p>
  );
}

/**
 * Shown when the public catalog API cannot be reached. It never falls back to
 * invented data; it names the failure and offers a real retry.
 */
export function S76Unavailable({ concept }: { concept: string }) {
  return (
    <div className={ix.fail}>
      <p className={ix.eyebrow}>Concept {concept} · prototype</p>
      <h1>The catalog didn’t load.</h1>
      <p>
        This prototype reads the same public listings as the Marketplace, and
        the API did not answer. Nothing is shown rather than placeholder
        suppliers.
      </p>
      <p className={ix.failActions}>
        <a href="">Try again</a>
        <Link href="/design-lab/s76">All concepts</Link>
      </p>
    </div>
  );
}
