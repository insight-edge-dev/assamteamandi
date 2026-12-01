import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';
import styles from './illustrations.module.css';

/*
 * Original S61B illustrations. Each is precise vector geometry drawn for
 * Assam Tea Mandi and tied to real marketplace vocabulary: the plucking
 * standard, processing methods, grades and the tea districts.
 */

/** "Two leaves and a bud", the plucking standard, as a geometric mark. */
export function LeafBud({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 120 120"
      fill="none"
      aria-hidden="true"
      className={className}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M60 114V44" stroke="currentColor" strokeWidth="2.25" />
      <path
        d="M60 74C45 76 22 64 15 42c19-3 40 9 45 32Z"
        fill="#dce8d6"
        stroke="currentColor"
        strokeWidth="2.25"
      />
      <path d="M58 72 22 46" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M60 60c16 2 38-10 45-32-19-3-40 9-45 32Z"
        fill="#e8f0df"
        stroke="currentColor"
        strokeWidth="2.25"
      />
      <path d="M62 58 98 32" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M60 6c8 10 8 27 0 38-8-11-8-28 0-38Z"
        fill="var(--gold-soft)"
        stroke="var(--gold)"
        strokeWidth="2.25"
      />
    </svg>
  );
}

function Glyph({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      className={styles.glyph}
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

const glyphs = {
  pluck: (
    <Glyph>
      <path d="M24 44V20" />
      <path d="M24 32c-6 1-13-3-15-10 7-1 14 3 15 10Z" fill="#dce8d6" />
      <path d="M24 27c6 1 13-3 15-10-7-1-14 3-15 10Z" fill="#e8f0df" />
      <path
        d="M24 4c3 4 3 10 0 15-3-5-3-11 0-15Z"
        fill="var(--gold-soft)"
        stroke="var(--gold)"
      />
    </Glyph>
  ),
  wither: (
    <Glyph>
      <path d="M6 36c10-8 26-8 36 0-10 4-26 4-36 0Z" fill="#e8f0df" />
      <path d="M6 36h36" />
      <path d="M14 22c2-3 4-3 6 0s4 3 6 0 4-3 6 0" />
      <path d="M18 14c2-3 4-3 6 0s4 3 6 0" stroke="var(--gold)" />
    </Glyph>
  ),
  roll: (
    <Glyph>
      <path d="M24 24c0-2 2-3 3-2 2 2 0 6-3 6-4 0-6-4-4-8 3-5 10-5 13 0 3 6-1 13-8 14-8 1-14-6-12-14 2-9 12-14 21-10" />
      <circle
        cx="38"
        cy="10"
        r="2"
        fill="var(--gold-soft)"
        stroke="var(--gold)"
      />
    </Glyph>
  ),
  oxidise: (
    <Glyph>
      <circle cx="24" cy="24" r="16" />
      <path d="M24 8a16 16 0 0 0 0 32Z" fill="currentColor" stroke="none" />
      <path d="M24 8a16 16 0 0 1 0 32" stroke="var(--gold)" />
    </Glyph>
  ),
  dry: (
    <Glyph>
      <path d="M6 40h36" />
      <path d="M10 34h28" stroke="var(--gold)" />
      <path d="M16 28c-3-4 3-6 0-10s3-6 0-10" />
      <path d="M24 28c-3-4 3-6 0-10s3-6 0-10" />
      <path d="M32 28c-3-4 3-6 0-10s3-6 0-10" />
    </Glyph>
  ),
  grade: (
    <Glyph>
      <path d="M8 10h32M10 22h28M12 34h24" />
      <circle cx="18" cy="15" r="2.4" fill="currentColor" stroke="none" />
      <circle cx="28" cy="15" r="2.4" fill="currentColor" stroke="none" />
      <circle cx="17" cy="27" r="1.6" fill="currentColor" stroke="none" />
      <circle cx="24" cy="27" r="1.6" fill="currentColor" stroke="none" />
      <circle cx="31" cy="27" r="1.6" fill="currentColor" stroke="none" />
      <circle cx="20" cy="39" r="0.9" fill="var(--gold)" stroke="none" />
      <circle cx="24" cy="40" r="0.9" fill="var(--gold)" stroke="none" />
      <circle cx="28" cy="39" r="0.9" fill="var(--gold)" stroke="none" />
    </Glyph>
  ),
};

type Term = { slug: string; name: string };

/**
 * How Assam leaf becomes a graded tea. The steps explain the processing and
 * grade terms buyers meet in the catalog, and link into those filters.
 */
export function ProcessPath({
  processing,
  grades,
}: {
  processing: Term[];
  grades: Term[];
}) {
  const filterLinks = (key: string, terms: Term[]) =>
    terms.length > 0 && (
      <span className={styles.stepLinks}>
        {terms.map((term) => (
          <Link key={term.slug} href={`/teas?${key}=${term.slug}`}>
            {term.name}
          </Link>
        ))}
      </span>
    );
  const steps = [
    {
      glyph: glyphs.pluck,
      title: 'Plucking',
      text: 'Fresh shoots are picked, usually two leaves and a bud.',
    },
    {
      glyph: glyphs.wither,
      title: 'Withering',
      text: 'Leaf is spread out to lose moisture and become pliable.',
    },
    {
      glyph: glyphs.roll,
      title: 'Rolling or CTC',
      text: 'Orthodox rolling twists whole leaves. CTC machines crush, tear and curl leaf into granules.',
      links: filterLinks('processing', processing),
    },
    {
      glyph: glyphs.oxidise,
      title: 'Oxidation',
      text: 'Air develops the colour and flavour of black tea. Green tea is heated early to prevent it.',
    },
    {
      glyph: glyphs.dry,
      title: 'Drying',
      text: 'Heat stops oxidation and lowers moisture so the tea keeps.',
    },
    {
      glyph: glyphs.grade,
      title: 'Sorting and grading',
      text: 'Sieves separate particle sizes into grades, from whole leaf to dust.',
      links: filterLinks('grade', grades),
    },
  ];
  return (
    <ol className={styles.process}>
      {steps.map((step) => (
        <li key={step.title} className={styles.step}>
          <span className={styles.glyphWrap}>{step.glyph}</span>
          <div>
            <h3>{step.title}</h3>
            <p>{step.text}</p>
            {step.links}
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Districts in schematic west-to-east order along the Brahmaputra. */
const riverOrder = [
  'guwahati',
  'tezpur',
  'jorhat',
  'sivasagar',
  'dibrugarh',
  'tinsukia',
];

function riverPath(count: number) {
  const step = 1000 / count;
  let d = `M0 60 C${step * 0.25} 60 ${step * 0.25} 60 ${step * 0.5} 60`;
  for (let i = 0; i < count - 1; i += 1) {
    const from = step * (i + 0.5);
    const to = from + step;
    const bend = i % 2 ? 26 : -26;
    d += ` C${from + step * 0.4} ${60 + bend} ${to - step * 0.4} ${60 + bend} ${to} 60`;
  }
  return `${d} C${1000 - step * 0.25} 60 ${1000 - step * 0.25} 60 1000 60`;
}

export function RiverRegions({
  regions,
  current,
}: {
  regions: Term[];
  current?: string;
}) {
  const stations = riverOrder
    .map((slug) => regions.find((region) => region.slug === slug))
    .filter((region): region is Term => Boolean(region));
  if (!stations.length) return null;
  return (
    <figure className={styles.river}>
      <div
        className={styles.riverTrack}
        style={{ '--stations': stations.length } as CSSProperties}
      >
        <svg
          className={styles.riverLine}
          viewBox="0 0 1000 120"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            d={riverPath(stations.length)}
            stroke="#c7dccb"
            strokeWidth="14"
            fill="none"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
          <path
            d={riverPath(stations.length)}
            stroke="var(--heritage)"
            strokeWidth="1.25"
            strokeDasharray="2 6"
            fill="none"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <ol className={styles.stations}>
          {stations.map((region) => (
            <li key={region.slug}>
              <Link
                href={`/regions/${region.slug}`}
                aria-current={current === region.slug ? 'page' : undefined}
              >
                <span className={styles.dot} aria-hidden="true" />
                <span>{region.name}</span>
              </Link>
            </li>
          ))}
        </ol>
      </div>
      <figcaption>
        Tea districts along the Brahmaputra, west to east. Schematic, not to
        scale.
      </figcaption>
    </figure>
  );
}
