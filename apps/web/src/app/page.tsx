import Image from 'next/image';
import Link from 'next/link';
import { Suspense } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  ChatsCircle,
  Compass,
  ShieldCheck,
} from '@phosphor-icons/react/ssr';
import {
  DemoTag,
  placeOf,
  ProductCard,
  SupplierMark,
} from '../components/ds/cards';
import ds from '../components/ds/ds.module.css';
import { HeroSearch } from '../components/ds/hero-search';
import { RiverRegions } from '../components/marketplace/illustrations';
import home from '../components/marketplace/editorial-home.module.css';
import { Unavailable } from '../components/ui';
import { teaPath } from '../lib/api';
import { demoCover, demoMark } from '../lib/demo-identities';
import { getHomeShowcase } from '../lib/home-showcase';
import { photoCredits as photos } from '../lib/photo-credits';

export const dynamic = 'force-dynamic';

type Showcase = Awaited<ReturnType<typeof getHomeShowcase>>;

export default function HomePage() {
  return (
    <div className={ds.root}>
      <Suspense fallback={<HomeSkeleton />}>
        <Home />
      </Suspense>
    </div>
  );
}

async function Home() {
  let data: Showcase;
  try {
    data = await getHomeShowcase();
  } catch {
    return <Unavailable />;
  }
  return (
    <>
      <Hero data={data} />
      <TeaIndex data={data} />
      <Suppliers data={data} />
      <Catalog data={data} />
      <Regions data={data} />
      <HowTradeWorks />
      <ManufacturerInvite />
    </>
  );
}

/* ---------- Hero: full-bleed estate photograph, search first ---------- */

function Hero({ data }: { data: Showcase }) {
  const { taxonomy, featured } = data;
  const popular = [
    ...taxonomy.processingMethods.map((t) => ({
      label: t.name,
      href: `/teas?processing=${t.slug}`,
    })),
    ...taxonomy.grades
      .filter((t) => ['bop', 'whole-leaf'].includes(t.slug))
      .map((t) => ({ label: t.name, href: `/teas?grade=${t.slug}` })),
    ...taxonomy.teaTypes
      .filter((t) => t.slug === 'green')
      .map((t) => ({ label: t.name, href: `/categories/${t.slug}` })),
  ];
  const districts = taxonomy.regions.filter((r) => r.countryCode === 'IN');
  return (
    <section className={home.hero} aria-labelledby="hero-title">
      <picture className={home.heroPhoto}>
        <source media="(min-width: 64rem)" srcSet={photos.pluckers.src} />
        <img
          src={photos.pluckers.srcTall}
          alt={photos.pluckers.alt}
          fetchPriority="high"
          decoding="async"
        />
      </picture>
      <div className={`${ds.container} ${home.heroInner}`}>
        <div className={home.heroCopy}>
          <p className={home.kicker}>Assam tea trade directory</p>
          <h1 id="hero-title" className={home.heroTitle}>
            Assam tea, direct from its makers.
          </h1>
          <p className={home.heroLede}>
            Compare manufacturers, catalog grades and published rates. Contact
            suppliers directly once your account is verified.
          </p>
          <HeroSearch />
          {popular.length > 0 && (
            <nav aria-label="Popular searches" className={home.popular}>
              <span>Popular</span>
              {popular.map((item) => (
                <Link key={item.href} href={item.href}>
                  {item.label}
                </Link>
              ))}
            </nav>
          )}
        </div>
        {featured && (
          <Link
            href={`/companies/${encodeURIComponent(featured.slug)}`}
            className={home.featured}
          >
            <SupplierMark
              name={featured.publicName}
              family={featured.teaTypes[0]?.slug}
              process={featured.processingMethods[0]?.slug}
              logo={demoMark(featured)}
              size="sm"
            />
            <span className={home.featuredText}>
              <span className={home.featuredLabel}>
                Featured supplier {featured.isDemo && <DemoTag />}
              </span>
              <strong>{featured.publicName}</strong>
              <span>
                {placeOf(featured.city, featured.region.name)} ·{' '}
                <span className={ds.num}>{featured.productCount}</span> teas
              </span>
            </span>
            <ArrowUpRight size={18} aria-hidden="true" />
          </Link>
        )}
      </div>
      <div className={home.ledger}>
        <dl className={`${ds.container} ${home.ledgerRow}`}>
          <div>
            <dt>Supplier profiles</dt>
            <dd className={ds.num}>{data.companyTotal}</dd>
          </div>
          <div>
            <dt>Teas in the catalog</dt>
            <dd className={ds.num}>{data.teaTotal}</dd>
          </div>
          <div>
            <dt>Tea districts</dt>
            <dd className={ds.num}>{districts.length}</dd>
          </div>
          <div>
            <dt>How you trade</dt>
            <dd className={home.ledgerText}>Direct, no checkout</dd>
          </div>
        </dl>
      </div>
    </section>
  );
}

/* ---------- Tea index: numbered editorial rows, not a tile bento ---------- */

const categoryCopy: Record<
  string,
  { text: string; photo: 'black' | 'green' | 'ctc' | 'orthodox' | 'white' }
> = {
  'type:black': {
    text: 'Fully oxidised teas, in orthodox and CTC grades.',
    photo: 'black',
  },
  'processing:ctc': {
    text: 'Leaf crushed, torn and curled into even granules.',
    photo: 'ctc',
  },
  'processing:orthodox': {
    text: 'Whole or broken leaf, rolled to keep its shape.',
    photo: 'orthodox',
  },
  'type:green': {
    text: 'Heated soon after plucking to prevent oxidation.',
    photo: 'green',
  },
  'type:white': {
    text: 'Minimally processed: withered and dried.',
    photo: 'white',
  },
};
const categoryOrder = Object.keys(categoryCopy);

function TeaIndex({ data }: { data: Showcase }) {
  const rows = categoryOrder
    .map((id) => data.counts.find((c) => `${c.key}:${c.term.slug}` === id))
    .filter((c): c is Showcase['counts'][number] => Boolean(c));
  if (!rows.length) return null;
  return (
    <section
      className={`${ds.container} ${home.section}`}
      aria-labelledby="categories-title"
    >
      <div className={home.indexLayout}>
        <header className={home.sectionIntro}>
          <p className={home.kickerDark}>01 · Browse</p>
          <h2 id="categories-title" className={home.sectionTitle}>
            Browse by tea and method
          </h2>
          <p className={home.sectionLede}>
            Start from what you buy. Each line opens the matching catalog, with
            every listing naming its grade, origin and maker.
          </p>
          <Link href="/teas" className={home.textLink}>
            All {data.teaTotal} teas <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </header>
        <ol className={home.index}>
          {rows.map(({ key, term, total }, index) => {
            const copy = categoryCopy[`${key}:${term.slug}`]!;
            const photo = photos[copy.photo];
            const href =
              key === 'type'
                ? `/categories/${term.slug}`
                : `/teas?processing=${term.slug}`;
            return (
              <li key={`${key}:${term.slug}`}>
                <Link href={href} className={home.indexRow}>
                  <span className={home.indexNumber} aria-hidden="true">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <span className={home.indexText}>
                    <span className={home.indexName}>{term.name}</span>
                    <span className={home.indexCopy}>{copy.text}</span>
                  </span>
                  <span className={home.indexCount}>
                    {total ? (
                      <>
                        <strong className={ds.num}>{total}</strong>{' '}
                        {total === 1 ? 'tea' : 'teas'}
                      </>
                    ) : (
                      'No listings yet'
                    )}
                  </span>
                  <span className={home.indexThumb} aria-hidden="true">
                    <Image
                      src={photo.src}
                      alt=""
                      fill
                      unoptimized
                      sizes="8rem"
                    />
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

/* ---------- Suppliers: one deliberate dark band ---------- */

function Suppliers({ data }: { data: Showcase }) {
  const { spotlight, more, spotlightTeas } = data;
  if (!spotlight) return null;
  const cover = demoCover(spotlight);
  return (
    <section className={home.dark} aria-labelledby="suppliers-title">
      <div className={`${ds.container} ${home.section}`}>
        <header className={home.darkHead}>
          <div>
            <p className={home.kicker}>02 · Suppliers</p>
            <h2 id="suppliers-title" className={home.sectionTitle}>
              Meet the suppliers
            </h2>
          </div>
          <p className={home.darkLede}>
            Factories, estates and trade partners with published tea catalogs.
            Each profile is approved before it appears here.
          </p>
        </header>
        <div className={home.supplierLayout}>
          <article className={home.spotlight}>
            <div className={home.spotlightCover} aria-hidden="true">
              {cover ? (
                <Image src={cover} alt="" fill unoptimized sizes="40rem" />
              ) : null}
            </div>
            <div className={home.spotlightBody}>
              <div className={home.spotlightIdentity}>
                <SupplierMark
                  name={spotlight.publicName}
                  family={spotlight.teaTypes[0]?.slug}
                  process={spotlight.processingMethods[0]?.slug}
                  logo={demoMark(spotlight)}
                  size="md"
                />
                <div className="min-w-0">
                  <p className={home.spotlightRoles}>
                    {spotlight.roles.map((role) => role.name).join(' · ')}
                    {spotlight.isDemo && <DemoTag label="Demo supplier" />}
                  </p>
                  <h3 className={home.spotlightName}>
                    <Link
                      href={`/companies/${encodeURIComponent(spotlight.slug)}`}
                    >
                      {spotlight.publicName}
                    </Link>
                  </h3>
                  <p className={home.spotlightPlace}>
                    {placeOf(spotlight.city, spotlight.region.name)}
                  </p>
                </div>
              </div>
              {spotlight.excerpt && (
                <p className={home.spotlightExcerpt}>{spotlight.excerpt}</p>
              )}
              {spotlightTeas.length > 0 && (
                <ul
                  className={home.spotlightTeas}
                  aria-label="From the catalog"
                >
                  {spotlightTeas.map((tea) => (
                    <li key={tea.id}>
                      <Link href={teaPath(tea)}>
                        <span className={home.gradeTag}>
                          {tea.grade?.name ?? tea.teaType.name}
                        </span>
                        <span className={home.spotlightTea}>{tea.title}</span>
                        <span className={home.spotlightMeta}>
                          {tea.processingMethod?.name ?? tea.teaType.name}
                        </span>
                        <ArrowRight size={14} aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </article>
          {more.length > 0 && (
            <div className={home.directory}>
              <p className={home.directoryLabel}>More suppliers</p>
              <ul className={home.directoryList}>
                {more.map((company) => (
                  <li key={company.id}>
                    <Link
                      href={`/companies/${encodeURIComponent(company.slug)}`}
                      className={home.directoryRow}
                    >
                      <SupplierMark
                        name={company.publicName}
                        family={company.teaTypes[0]?.slug}
                        process={company.processingMethods[0]?.slug}
                        logo={demoMark(company)}
                        size="sm"
                      />
                      <span className={home.directoryText}>
                        <strong>{company.publicName}</strong>
                        <span>
                          {company.roles[0]?.name ?? 'Supplier'} ·{' '}
                          {company.city}
                        </span>
                      </span>
                      <span className={home.directoryCount}>
                        <span className={ds.num}>{company.productCount}</span>{' '}
                        teas
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
              <Link href="/companies" className={home.darkLink}>
                All {data.companyTotal} companies{' '}
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

/* ---------- Catalog ---------- */

function Catalog({ data }: { data: Showcase }) {
  if (!data.featuredTeas.length) return null;
  return (
    <section
      className={`${ds.container} ${home.section}`}
      aria-labelledby="catalog-title"
    >
      <header className={home.rowHead}>
        <div>
          <p className={home.kickerDark}>03 · Catalog</p>
          <h2 id="catalog-title" className={home.sectionTitle}>
            From the tea catalog
          </h2>
        </div>
        <Link href="/teas" className={home.textLink}>
          Explore the catalog <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </header>
      <div className={home.rail}>
        {data.featuredTeas.map((tea) => (
          <ProductCard key={tea.id} tea={tea} />
        ))}
      </div>
      <p className={home.footnote}>
        Grade images are illustrations of each processing style, not product
        photographs, unless a supplier has published approved photos.
      </p>
    </section>
  );
}

/* ---------- Regions: full-bleed split ---------- */

function Regions({ data }: { data: Showcase }) {
  return (
    <section className={home.regions} aria-labelledby="regions-title">
      <div className={home.regionPhoto}>
        <Image
          src={photos.river.src}
          alt={photos.river.alt}
          fill
          unoptimized
          sizes="(min-width: 64rem) 50vw, 100vw"
        />
      </div>
      <div className={home.regionBody}>
        <p className={home.kickerDark}>04 · Origin</p>
        <h2 id="regions-title" className={home.sectionTitle}>
          Start with a place
        </h2>
        <p className={home.sectionLede}>
          Tea districts along the Brahmaputra, west to east. Find businesses and
          catalogs by where the tea is grown and made.
        </p>
        <RiverRegions regions={data.taxonomy.regions} />
        <Link href="/regions/assam" className={home.textLink}>
          All of Assam <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}

/* ---------- How trade works: the platform's real rules ---------- */

function HowTradeWorks() {
  const points = [
    {
      Icon: Compass,
      title: 'Browse openly',
      text: 'Supplier profiles, catalogs, rates and guides are public. No account needed to compare.',
    },
    {
      Icon: ShieldCheck,
      title: 'Contact after verification',
      text: 'Buyers confirm email and phone first. Your details are never sent to a supplier just because you looked.',
    },
    {
      Icon: ChatsCircle,
      title: 'Trade directly',
      text: 'Listed prices are informational. There is no cart, checkout or payment here: terms are agreed with the supplier.',
    },
  ];
  return (
    <section
      className={`${ds.container} ${home.section}`}
      aria-labelledby="trust-title"
    >
      <header className={home.rowHead}>
        <div>
          <p className={home.kickerDark}>05 · How it works</p>
          <h2 id="trust-title" className={home.sectionTitle}>
            How trade works here
          </h2>
        </div>
      </header>
      <ul className={home.trust}>
        {points.map(({ Icon, title, text }) => (
          <li key={title}>
            <Icon size={26} weight="duotone" aria-hidden="true" />
            <h3>{title}</h3>
            <p>{text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ManufacturerInvite() {
  return (
    <section className={home.invite} aria-labelledby="invite-title">
      <div className={home.invitePhoto}>
        <Image
          src={photos.estate.src}
          alt={photos.estate.alt}
          fill
          unoptimized
          sizes="(min-width: 64rem) 45vw, 100vw"
        />
      </div>
      <div className={home.inviteBody}>
        <p className={home.kicker}>For manufacturers and traders</p>
        <h2 id="invite-title" className={home.sectionTitle}>
          Make or trade Assam tea? List your business.
        </h2>
        <p className={home.darkLede}>
          Buyers reach you through protected contact. Your profile is published
          only after review.
        </p>
        <ol className={home.inviteSteps}>
          <li>
            <strong>Create a private business profile</strong>
            <span>Add your company details, specializations and teas.</span>
          </li>
          <li>
            <strong>Submit documents for review</strong>
            <span>
              Proof of business identity and of your authority to represent it.
            </span>
          </li>
          <li>
            <strong>Publish after approval</strong>
            <span>An administrator reviews your application first.</span>
          </li>
        </ol>
        <Link href="/studio" prefetch={false} className={home.inviteCta}>
          Open Manufacturer Studio <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}

function HomeSkeleton() {
  return (
    <div className={home.heroSkeleton} role="status" aria-busy="true">
      <span className="sr-only">Loading company and tea listings…</span>
      <div aria-hidden="true" className={`${ds.container} grid gap-4`}>
        <i className={ds.skeleton} style={{ height: '3.5rem', width: '60%' }} />
        <i
          className={ds.skeleton}
          style={{ height: '1.25rem', width: '40%' }}
        />
        <i
          className={ds.skeleton}
          style={{ height: '6rem', maxWidth: '34rem' }}
        />
      </div>
    </div>
  );
}
