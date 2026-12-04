import Image from 'next/image';
import Link from 'next/link';
import { teaPath } from '../../lib/api';
import { identityFor } from '../exchange/identity';
import { initialsOf } from '../ds/cards';
import { countBy, type S76Data } from './data';
import { ConceptNav } from './concept-nav';
import { CatalogTabs, MakerFilter } from './concept-b-client';
import {
  CATEGORY_NOTE,
  categoryPhoto,
  creditLine,
  DemoDisclosure,
  DIMS,
  gradeCode,
  photos,
} from './shared';
import b from './concept-b.module.css';

/**
 * Concept B — The Modern Tea Exchange. Direction B typography: Fraunces
 * (roman, optical size) for display moments; Instrument Sans for text and
 * interface. Editorial structure, information-rich, every figure live.
 */
export function ConceptB({ data }: { data: S76Data }) {
  const byMethod = countBy(data.teas, (t) => t.processingMethod?.name);
  const byType = countBy(data.teas, (t) => t.teaType.name);
  const grades = new Map<
    string,
    {
      name: string;
      slug: string;
      method: string;
      teas: { title: string; href: string; supplier: string }[];
      suppliers: Set<string>;
    }
  >();
  for (const t of data.teas) {
    if (!t.grade) continue;
    const g = grades.get(t.grade.slug) ?? {
      name: t.grade.slug === 'whole-leaf' ? 'Whole leaf' : t.grade.name,
      slug: t.grade.slug,
      method: t.processingMethod?.name ?? '—',
      teas: [],
      suppliers: new Set<string>(),
    };
    g.teas.push({
      title: t.title,
      href: teaPath(t),
      supplier: t.supplier.publicName,
    });
    g.suppliers.add(t.supplier.id);
    grades.set(t.grade.slug, g);
  }
  const roles = [
    ...new Set(data.companies.flatMap((c) => c.roles.map((r) => r.name))),
  ];
  const makers = data.companies.map((c) => {
    const id = identityFor(c);
    return {
      id: c.id,
      slug: c.slug,
      name: c.publicName,
      initials: initialsOf(c.publicName),
      place: c.city ? `${c.city}, ${c.region.name}` : c.region.name,
      roles: c.roles.map((r) => r.name),
      excerpt: c.excerpt,
      teas: c.productCount,
      demo: c.isDemo,
      ground: id.ground,
      ink: id.ink,
      accent: id.accent,
    };
  });
  // A varied shelf: one tea per grade and type first, then fill to eight.
  const seen = new Set<string>();
  const varied = data.teas.filter((t) => {
    const key = `${t.grade?.slug}-${t.teaType.slug}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const shelf = [
    ...varied,
    ...data.teas.filter((t) => !varied.includes(t)),
  ].slice(0, 8);
  const catalog = shelf.map((t) => ({
    id: t.id,
    href: teaPath(t),
    title: t.title,
    type: t.teaType.name,
    grade: gradeCode(t),
    method: t.processingMethod?.name ?? '',
    supplier: t.supplier.publicName,
    place: t.supplier.region?.name ?? '',
    photo: photos[categoryPhoto(t)].src,
    w: DIMS[categoryPhoto(t)][0],
    h: DIMS[categoryPhoto(t)][1],
  }));
  const today = new Intl.DateTimeFormat('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());

  return (
    <div className={b.root}>
      <p className={b.strip}>
        <span>The Assam Tea Exchange</span>
        <span>{today}</span>
        <span>Local demo edition</span>
      </p>
      <ConceptNav
        concept="B"
        tone="light"
        className={b.nav}
        links={[
          ['Catalog', '/teas'],
          ['Suppliers', '/companies'],
          ['Grade guide', '/learn'],
          ['Rates', '/rates'],
        ]}
        cta={['List your business', '/studio']}
      />

      <section className={b.hero} aria-labelledby="b-title">
        <div className={b.heroCopy}>
          <h1 id="b-title" className={b.title}>
            The register of <em>Assam</em> tea.
          </h1>
          <p className={b.lede}>
            Reviewed suppliers, their published grades and a direct line to
            each. Browse freely; contact opens after you sign in and verify.
          </p>
          <form className={b.search} action="/teas" role="search">
            <label htmlFor="b-q">Search the register</label>
            <div className={b.searchRow}>
              <input
                id="b-q"
                name="q"
                type="search"
                placeholder="Grade, tea or supplier"
                autoComplete="off"
              />
              <button type="submit">Teas</button>
              <button type="submit" formAction="/companies" data-alt="">
                Suppliers
              </button>
            </div>
          </form>
        </div>

        <div className={b.heroSide}>
          <figure className={b.collage}>
            <div className={b.plates}>
              <Image
                className={b.c1}
                src={photos.orthodox.src}
                alt={photos.orthodox.alt}
                width={900}
                height={900}
                sizes="(min-width: 64rem) 30vw, 78vw"
                quality={70}
                priority
              />
              <Image
                className={b.c2}
                src={photos.granules.src}
                alt={photos.granules.alt}
                width={1600}
                height={1200}
                sizes="(min-width: 64rem) 19vw, 48vw"
                quality={70}
              />
              <Image
                className={b.c3}
                src={photos.green.src}
                alt={photos.green.alt}
                width={900}
                height={900}
                sizes="(min-width: 64rem) 11vw, 26vw"
                quality={70}
              />
            </div>
            <figcaption>
              Orthodox, CTC and green leaf. Category photographs, not listed
              suppliers’ stock. {creditLine('orthodox')};{' '}
              {creditLine('granules')}; {creditLine('green')}.
            </figcaption>
          </figure>
          <dl className={b.index} aria-label="Register index, live">
            <div className={b.indexLead}>
              <dt>Suppliers</dt>
              <dd>{data.companyTotal}</dd>
            </div>
            <div className={b.indexLead}>
              <dt>Teas</dt>
              <dd>{data.teaTotal}</dd>
            </div>
            {[...byMethod, ...byType].slice(0, 6).map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className={b.sheet} aria-labelledby="b-grades">
        <header className={b.sheetHead}>
          <p className={b.folio}>No. 01 — Grades</p>
          <h2 id="b-grades" className={b.h2}>
            The grade sheet
          </h2>
          <p>
            Every grade currently listed, with the suppliers who list it. Open a
            row to see the teas.
          </p>
        </header>
        <div className={b.sheetTable}>
          {[...grades.values()].map((g) => (
            <details key={g.slug} className={b.grade}>
              <summary>
                <span className={b.gradeName}>{g.name}</span>
                <span className={b.gradeMethod}>{g.method}</span>
                <span className={b.gradeNum}>
                  {g.teas.length} {g.teas.length === 1 ? 'tea' : 'teas'}
                </span>
                <span className={b.gradeNum}>
                  {g.suppliers.size}{' '}
                  {g.suppliers.size === 1 ? 'supplier' : 'suppliers'}
                </span>
              </summary>
              <ul>
                {g.teas.map((t) => (
                  <li key={t.href}>
                    <Link href={t.href}>{t.title}</Link>
                    <span>{t.supplier}</span>
                  </li>
                ))}
                <li>
                  <Link href={`/teas?grade=${g.slug}`} className={b.gradeAll}>
                    All {g.name} teas in the catalog
                  </Link>
                </li>
              </ul>
            </details>
          ))}
        </div>
      </section>

      <section className={b.makers} aria-labelledby="b-makers">
        <header className={b.sectionHead}>
          <p className={b.folio}>No. 02 — Suppliers</p>
          <h2 id="b-makers" className={b.h2}>
            The makers
          </h2>
        </header>
        <MakerFilter makers={makers} roles={roles} />
      </section>

      <section className={b.catalog} aria-labelledby="b-catalog">
        <header className={b.sectionHead}>
          <p className={b.folio}>No. 03 — Catalog</p>
          <h2 id="b-catalog" className={b.h2}>
            On the shelf
          </h2>
          <Link href="/teas" className={b.more}>
            Full catalog · {data.teaTotal} teas
          </Link>
        </header>
        <CatalogTabs
          teas={catalog}
          types={byType.map(([k]) => k)}
          note={CATEGORY_NOTE}
        />
      </section>

      <section className={b.terms} aria-labelledby="b-terms">
        <p className={b.folio}>No. 04 — Terms of trade</p>
        <h2 id="b-terms" className={b.h2}>
          How business is done here
        </h2>
        <ol>
          <li>
            <span>i.</span>
            <h3>Read the listing</h3>
            <p>
              Grade, processing and origin come from the supplier’s own record.
              Approval and business verification are shown separately.
            </p>
          </li>
          <li>
            <span>ii.</span>
            <h3>Check the terms</h3>
            <p>
              Where a supplier publishes an INR/kg quote, it shows the minimum
              quantity and validity. A price is informational.
            </p>
          </li>
          <li>
            <span>iii.</span>
            <h3>Talk directly</h3>
            <p>
              Sign in, verify and state your purpose, then use the supplier’s
              channel. No cart, checkout or payment happens here.
            </p>
          </li>
        </ol>
      </section>

      <section className={b.join} aria-labelledby="b-join">
        <div className={b.joinPhoto}>
          <Image
            src={photos.plucker.src}
            alt={photos.plucker.alt}
            width={1024}
            height={719}
            sizes="(min-width: 64rem) 50vw, 100vw"
            quality={70}
          />
          <p>{creditLine('plucker')}. Not a listed supplier.</p>
        </div>
        <div className={b.joinCopy}>
          <p className={b.folio}>For producers and traders</p>
          <h2 id="b-join" className={b.joinTitle}>
            Put your teas <em>on the register.</em>
          </h2>
          <p>
            Prepare your profile and catalog privately in Manufacturer Studio.
            An administrator reviews it before anything is public.
          </p>
          <Link href="/studio" prefetch={false} className={b.joinCta}>
            Start in Manufacturer Studio
          </Link>
        </div>
      </section>

      <footer className={b.footer}>
        <DemoDisclosure allDemo={data.allDemo} />
        <p>Concept B prototype · internal review.</p>
      </footer>
    </div>
  );
}
