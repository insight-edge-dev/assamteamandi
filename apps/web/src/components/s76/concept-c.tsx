import Image from 'next/image';
import Link from 'next/link';
import type { Tea } from '../../lib/api';
import type { S76Data } from './data';
import { ConceptNav } from './concept-nav';
import { GradeMatrix } from './concept-c-client';
import {
  creditLine,
  DemoDisclosure,
  DIMS,
  photos,
  type PhotoKey,
} from './shared';
import c from './concept-c.module.css';

type Style = {
  id: string;
  label: string;
  photo: PhotoKey;
  href: string;
  match: (t: Tea) => boolean;
  note: string;
};

/** Leaf styles for the hero explorer. Filters map to real catalog queries. */
const STYLES: Style[] = [
  {
    id: 'ctc',
    label: 'CTC',
    photo: 'granules',
    href: '/teas?processing=ctc',
    match: (t) => t.processingMethod?.slug === 'ctc',
    note: 'Crush, tear, curl: leaf cut into even granules for strong, quick-brewing cups.',
  },
  {
    id: 'orthodox',
    label: 'Orthodox',
    photo: 'orthodox',
    href: '/teas?processing=orthodox',
    match: (t) =>
      t.processingMethod?.slug === 'orthodox' && t.teaType.slug === 'black',
    note: 'Rolled whole or broken leaf, graded by leaf size and tip.',
  },
  {
    id: 'green',
    label: 'Green',
    photo: 'green',
    href: '/teas?type=green',
    match: (t) => t.teaType.slug === 'green',
    note: 'Heated soon after plucking to stop oxidation; the leaf stays green.',
  },
  {
    id: 'white',
    label: 'White',
    photo: 'white',
    href: '/teas?type=white',
    match: (t) => t.teaType.slug === 'white',
    note: 'Minimal handling: withered and dried, often from buds.',
  },
];

/** Steps in a factory, each with a licensed photograph and its true place. */
const PROCESS: {
  id: string;
  step: string;
  title: string;
  photo: PhotoKey;
  text: string;
}[] = [
  {
    id: 'wither',
    step: '01',
    title: 'Withering',
    photo: 'withering',
    text: 'Fresh leaf is spread on racks or troughs so it loses moisture and turns supple enough to roll without breaking apart.',
  },
  {
    id: 'cut',
    step: '02',
    title: 'Rolling or CTC',
    photo: 'ctc',
    text: 'Orthodox rollers twist the leaf; CTC machines cut it into granules. Either way, cells open and oxidation begins.',
  },
  {
    id: 'grade',
    step: '03',
    title: 'Grading',
    photo: 'grading',
    text: 'Dried tea is separated by particle size. Each size becomes a grade, such as BP, BOP or Dust for CTC.',
  },
  {
    id: 'sort',
    step: '04',
    title: 'Sorting',
    photo: 'sifter',
    text: 'Sifting machines remove fibre and settle each grade into lots that a buyer can compare and order directly from the maker.',
  },
];

/**
 * Concept C — Interactive Tea Industry. Direction C typography: Bricolage
 * Grotesque at a compressed width for display; DM Sans for interface text.
 * The page works like a tool: pick a style, see the floor, read the matrix.
 * Both the explorer and the process stepper are native radio groups, so they
 * work before (or without) JavaScript.
 */
export function ConceptC({ data }: { data: S76Data }) {
  const styles = STYLES.map((s) => {
    const teas = data.teas.filter(s.match);
    return {
      ...s,
      count: teas.length,
      suppliers: new Set(teas.map((t) => t.supplier.id)).size,
      grades: [
        ...new Set(
          teas.map((t) =>
            t.grade
              ? t.grade.slug === 'whole-leaf'
                ? 'Whole leaf'
                : t.grade.name
              : null,
          ),
        ),
      ].filter(Boolean) as string[],
    };
  });

  // Supplier × grade matrix, from the listed catalog only.
  const gradeOrder = new Map<string, { slug: string; name: string }>();
  for (const t of data.teas) {
    if (t.grade && !gradeOrder.has(t.grade.slug))
      gradeOrder.set(t.grade.slug, {
        slug: t.grade.slug,
        name: t.grade.slug === 'whole-leaf' ? 'Whole leaf' : t.grade.name,
      });
  }
  const grades = [...gradeOrder.values()];
  const rows = data.companies.map((co) => {
    const mine = data.teas.filter((t) => t.supplier.id === co.id);
    return {
      id: co.id,
      slug: co.slug,
      name: co.publicName,
      place: co.city ? `${co.city}, ${co.region.name}` : co.region.name,
      roles: co.roles.map((r) => r.name).join(', '),
      methods: co.processingMethods.map((p) => p.name).join(', '),
      demo: co.isDemo,
      teas: co.productCount,
      cells: grades.map(
        (g) => mine.filter((t) => t.grade?.slug === g.slug).length,
      ),
    };
  });

  return (
    <div className={c.root}>
      <ConceptNav
        concept="C"
        tone="dark"
        className={c.nav}
        links={[
          ['Teas', '/teas'],
          ['Suppliers', '/companies'],
          ['Process', '/learn'],
          ['Rates', '/rates'],
        ]}
        cta={['List your factory', '/studio']}
      />

      <section className={c.hero} aria-labelledby="c-title">
        <div className={c.heroCopy}>
          <p className={c.kicker}>
            <span className={c.signal} aria-hidden="true" />
            Assam tea · trade floor · {data.companyTotal} suppliers ·{' '}
            {data.teaTotal} teas
          </p>
          <h1 id="c-title" className={c.title}>
            Pick a grade.
            <br />
            Find who makes it.
          </h1>
          <form className={c.search} action="/teas" role="search">
            <label htmlFor="c-q" className={c.srOnly}>
              Search teas or suppliers
            </label>
            <input
              id="c-q"
              name="q"
              type="search"
              placeholder="BOP, orthodox, Dibrugarh…"
              autoComplete="off"
            />
            <button type="submit">Search teas</button>
            <button type="submit" formAction="/companies" data-alt="">
              Suppliers
            </button>
          </form>
        </div>

        <fieldset className={c.explorer}>
          <legend className={c.explorerLegend}>Leaf style</legend>
          <div className={c.segments}>
            {styles.map((s, i) => (
              <label key={s.id} className={c.segment}>
                <input
                  type="radio"
                  name="c-style"
                  value={s.id}
                  defaultChecked={i === 0}
                />
                <span>{s.label}</span>
                <span className={c.segCount}>{s.count}</span>
              </label>
            ))}
          </div>
          <div className={c.panels}>
            {styles.map((s, i) => (
              <div key={s.id} className={c.panel} data-style={s.id}>
                <Image
                  src={photos[s.photo].src}
                  alt={photos[s.photo].alt}
                  width={DIMS[s.photo][0]}
                  height={DIMS[s.photo][1]}
                  sizes="(min-width: 64rem) 52vw, (min-width: 48rem) 52vw, 100vw"
                  quality={70}
                  priority={i === 0}
                />
                <div className={c.panelBody}>
                  <p className={c.panelNote}>{s.note}</p>
                  <dl className={c.readout}>
                    <div>
                      <dt>Listed teas</dt>
                      <dd>{s.count}</dd>
                    </div>
                    <div>
                      <dt>Suppliers</dt>
                      <dd>{s.suppliers}</dd>
                    </div>
                    <div className={c.readWide}>
                      <dt>Grades listed</dt>
                      <dd>{s.grades.length ? s.grades.join(' · ') : '—'}</dd>
                    </div>
                  </dl>
                  <Link href={s.href} className={c.panelLink}>
                    {s.count
                      ? `See ${s.count} ${s.label} ${s.count === 1 ? 'tea' : 'teas'}`
                      : `Browse ${s.label} in the catalog`}
                  </Link>
                  <p className={c.credit}>
                    Category photograph, not a listed supplier’s tea.{' '}
                    {creditLine(s.photo)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </fieldset>
      </section>

      <section className={c.floor} aria-labelledby="c-floor">
        <header className={c.head}>
          <p className={c.label}>From leaf to lot</p>
          <h2 id="c-floor" className={c.h2}>
            How a grade is made
          </h2>
        </header>
        <fieldset className={c.process}>
          <legend className={c.srOnly}>Factory step</legend>
          <div className={c.steps}>
            {PROCESS.map((p, i) => (
              <label key={p.id} className={c.step}>
                <input
                  type="radio"
                  name="c-step"
                  value={p.id}
                  defaultChecked={i === 0}
                />
                <span className={c.stepNum}>{p.step}</span>
                <span className={c.stepTitle}>{p.title}</span>
              </label>
            ))}
          </div>
          <div className={c.stage}>
            {PROCESS.map((p) => (
              <figure key={p.id} className={c.frame} data-step={p.id}>
                <Image
                  src={photos[p.photo].src}
                  alt={photos[p.photo].alt}
                  width={DIMS[p.photo][0]}
                  height={DIMS[p.photo][1]}
                  sizes="(min-width: 48rem) 55vw, 100vw"
                  quality={70}
                />
                <figcaption>
                  <span className={c.frameStep}>
                    {p.step} · {p.title}
                  </span>
                  <span className={c.frameText}>{p.text}</span>
                  <span className={c.credit}>{creditLine(p.photo)}</span>
                </figcaption>
              </figure>
            ))}
          </div>
        </fieldset>
        <p className={c.floorNote}>
          Photographs show general tea processing, not any listed supplier’s
          factory. Steps 03–04 were photographed in Kerala.
        </p>
      </section>

      <section className={c.matrix} aria-labelledby="c-matrix">
        <header className={c.head}>
          <p className={c.label}>Supplier × grade</p>
          <h2 id="c-matrix" className={c.h2}>
            Who lists what
          </h2>
          <p className={c.headNote}>
            Counts of teas each supplier currently lists, by grade. Select a
            supplier to see the profile and contact options.
          </p>
        </header>
        <GradeMatrix grades={grades} rows={rows} />
      </section>

      <section className={c.join} aria-labelledby="c-join">
        <div>
          <p className={c.label}>For factories and traders</p>
          <h2 id="c-join" className={c.joinTitle}>
            Put your grades on the floor.
          </h2>
          <p className={c.joinText}>
            Build your profile and catalog in Manufacturer Studio. Nothing goes
            public until an administrator approves it, and verification is a
            separate check.
          </p>
          <Link href="/studio" prefetch={false} className={c.joinCta}>
            Open Manufacturer Studio
          </Link>
        </div>
        <ol className={c.pipeline} aria-label="Listing states">
          <li>
            <span>Draft</span>
            Private to your team
          </li>
          <li>
            <span>In review</span>
            An administrator checks it
          </li>
          <li>
            <span>Public</span>
            Buyers can find and contact you
          </li>
        </ol>
      </section>

      <footer className={c.footer}>
        <DemoDisclosure allDemo={data.allDemo} />
        <p>
          No cart, checkout or payments: a listed price is informational and
          leads to direct supplier contact. Concept C prototype · internal
          review.
        </p>
      </footer>
    </div>
  );
}
