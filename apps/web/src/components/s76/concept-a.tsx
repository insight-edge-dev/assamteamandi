import Image, { getImageProps } from 'next/image';
import Link from 'next/link';
import { teaPath } from '../../lib/api';
import type { S76Data } from './data';
import { ConceptNav } from './concept-nav';
import { SupplierCredits, TeaRail } from './concept-a-client';
import {
  CATEGORY_NOTE,
  categoryPhoto,
  creditLine,
  DemoDisclosure,
  DIMS,
  gradeCode,
  photos,
} from './shared';
import a from './concept-a.module.css';

/**
 * Concept A — Cinematic Assam. Direction A typography: Outfit at display
 * weights with a restrained Fraunces italic accent; DM Sans for text.
 * Photography carries the page; search stays the first action.
 */
export function ConceptA({ data }: { data: S76Data }) {
  const districts = [
    ...new Set(data.companies.map((c) => c.region.name)),
  ].sort();
  const teas = data.teas.slice(0, 14).map((t) => ({
    id: t.id,
    href: teaPath(t),
    title: t.title,
    supplier: t.supplier.publicName,
    place: t.supplier.region?.name ?? t.origin.name,
    grade: gradeCode(t),
    style: [t.processingMethod?.name, t.teaType.name]
      .filter(Boolean)
      .join(' · '),
    photo: photos[categoryPhoto(t)].src,
    w: DIMS[categoryPhoto(t)][0],
    h: DIMS[categoryPhoto(t)][1],
  }));
  const suppliers = data.companies.map((c) => ({
    id: c.id,
    slug: c.slug,
    name: c.publicName,
    district: c.region.name,
    city: c.city,
    roles: c.roles.map((r) => r.name).join(', '),
    processing: c.processingMethods.map((p) => p.name).join(', '),
    teas: c.productCount,
    demo: c.isDemo,
  }));
  const common = { alt: '', sizes: '100vw', quality: 70, priority: true };
  const { props: heroWide } = getImageProps({
    ...common,
    src: photos.pluckers.src,
    width: 1600,
    height: 1040,
  });
  const { props: heroTall } = getImageProps({
    ...common,
    src: photos.pluckers.srcTall,
    width: 780,
    height: 900,
  });
  return (
    <div className={a.root}>
      <ConceptNav
        concept="A"
        tone="dark"
        className={a.nav}
        links={[
          ['Teas', '/teas'],
          ['Suppliers', '/companies'],
          ['Learn', '/learn'],
          ['Rates', '/rates'],
        ]}
        cta={['For manufacturers', '/studio']}
      />

      <section className={a.hero} aria-labelledby="a-title">
        <picture className={a.heroPhoto}>
          <source
            media="(max-width: 47.99rem)"
            srcSet={heroTall.srcSet}
            sizes="100vw"
          />
          <img {...heroWide} alt={photos.pluckers.alt} />
        </picture>
        <div className={a.heroInner}>
          <p className={a.kicker}>Assam tea · direct from makers</p>
          <h1 id="a-title" className={a.title}>
            <span>Find Assam tea</span>
            <span>
              at its <em>source.</em>
            </span>
          </h1>
          <form className={a.search} action="/teas" role="search">
            <label htmlFor="a-q" className={a.searchLabel}>
              Search grades, teas or suppliers
            </label>
            <div className={a.searchRow}>
              <input
                id="a-q"
                name="q"
                type="search"
                placeholder="CTC BOP, orthodox, Dibrugarh…"
                autoComplete="off"
              />
              <button type="submit">Search teas</button>
              <button type="submit" formAction="/companies" data-alt="">
                Suppliers
              </button>
            </div>
          </form>
        </div>
        <p className={a.heroCredit}>
          Photograph: {creditLine('pluckers')}. Not a listed supplier.
        </p>
      </section>

      <section className={a.statement} aria-labelledby="a-count">
        <div className={a.statementPhoto} aria-hidden="true">
          <Image
            src={photos.river.src}
            alt=""
            width={1200}
            height={780}
            sizes="(min-width: 64rem) 80vw, 100vw"
            quality={70}
          />
        </div>
        <div className={a.statementInner}>
          <h2 id="a-count" className={a.statementTitle}>
            <span className={a.big}>{data.companyTotal}</span> suppliers.
            <br />
            <span className={a.big}>{data.teaTotal}</span> teas.
            <br />
            <em>One direct line</em> to each.
          </h2>
          <p className={a.statementText}>
            Every profile is reviewed before it goes public. Business
            verification is a separate check, shown on each profile. You talk to
            the supplier yourself: there is no cart and no middleman.
          </p>
          <p className={a.statementCredit}>Photograph: {creditLine('river')}</p>
        </div>
      </section>

      <section className={a.makers} aria-labelledby="a-makers">
        <div className={a.sectionHead}>
          <p className={a.kickerDark}>01 · Find suppliers</p>
          <h2 id="a-makers" className={a.h2}>
            Who is making it.
          </h2>
        </div>
        <SupplierCredits suppliers={suppliers} districts={districts} />
      </section>

      <section className={a.cups} aria-labelledby="a-teas">
        <div className={a.sectionHead}>
          <p className={a.kickerDark}>02 · Explore teas</p>
          <h2 id="a-teas" className={a.h2}>
            What is in the <em>cup.</em>
          </h2>
          <Link href="/teas" className={a.more}>
            All {data.teaTotal} teas
          </Link>
        </div>
        <TeaRail teas={teas} note={CATEGORY_NOTE} />
      </section>

      <section className={a.trade} aria-labelledby="a-trade">
        <h2 id="a-trade" className={a.tradeTitle}>
          From grade to <em>conversation.</em>
        </h2>
        <ol className={a.tradeSteps}>
          <li>
            <span>03</span>
            <strong>Understand the grade</strong>
            <p>CTC granule sizes, orthodox leaf and what each brews like.</p>
            <Link href="/learn">Knowledge Hub</Link>
          </li>
          <li>
            <span>04</span>
            <strong>Read the terms</strong>
            <p>
              Published INR/kg quotes show quantity and validity; expired quotes
              never show as current.
            </p>
            <Link href="/rates">Wholesale rates</Link>
          </li>
          <li>
            <span>05</span>
            <strong>Start a conversation</strong>
            <p>
              Sign in and verify once, add your purpose, then choose a
              supplier’s channel.
            </p>
            <Link href="/register">Create a buyer account</Link>
          </li>
        </ol>
      </section>

      <section className={a.join} aria-labelledby="a-join">
        <div>
          <p className={a.kicker}>For estates, factories and traders</p>
          <h2 id="a-join" className={a.joinTitle}>
            Make tea? <em>Be found.</em>
          </h2>
        </div>
        <div className={a.joinBody}>
          <p>
            Build a private profile and catalog in Manufacturer Studio. It goes
            public only after an administrator approves it.
          </p>
          <Link href="/studio" prefetch={false} className={a.joinCta}>
            Open Manufacturer Studio
          </Link>
        </div>
      </section>

      <footer className={a.footer}>
        <DemoDisclosure allDemo={data.allDemo} />
        <p>
          Concept A prototype · internal review · photographs are licensed from
          Wikimedia Commons and show no listed supplier.
        </p>
      </footer>
    </div>
  );
}
