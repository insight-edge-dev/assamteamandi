import Image from 'next/image';
import Link from 'next/link';
import { demoMark } from '../lib/demo-identities';
import { Suspense } from 'react';
import { ArrowRight, ArrowUpRight } from '@phosphor-icons/react/ssr';
import {
  DemoTag,
  placeOf,
  ProductCard,
  SupplierListItem,
  SupplierMark,
  SupplierSpotlight,
} from '../components/ds/cards';
import cards from '../components/ds/cards.module.css';
import ds from '../components/ds/ds.module.css';
import { HeroSearch } from '../components/ds/hero-search';
import home from '../components/ds/home.module.css';
import { RiverRegions } from '../components/marketplace/illustrations';
import { Unavailable } from '../components/ui';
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
      <Categories data={data} />
      <Suppliers data={data} />
      <Catalog data={data} />
      <Regions data={data} />
      <ManufacturerInvite />
    </>
  );
}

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
  return (
    <section
      className={`${ds.container} ${home.hero}`}
      aria-labelledby="hero-title"
    >
      <div className={home.heroPanel}>
        <div className={home.heroCopy}>
          <h1 id="hero-title" className={ds.displayXl}>
            Assam tea, direct from its makers.
          </h1>
          <p>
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
        <div className={home.heroMedia}>
          <picture>
            <source
              media="(min-width: 64rem)"
              srcSet={photos.pluckers.srcTall}
            />
            <img
              src={photos.pluckers.src}
              alt={photos.pluckers.alt}
              fetchPriority="high"
              decoding="async"
            />
          </picture>
          {featured ? (
            <article className={home.featured}>
              <SupplierMark
                name={featured.publicName}
                family={featured.teaTypes[0]?.slug}
                process={featured.processingMethods[0]?.slug}
                logo={demoMark(featured)}
                size="sm"
              />
              <div className="min-w-0">
                <p className={home.featuredLabel}>
                  Featured supplier
                  {featured.isDemo && <DemoTag />}
                </p>
                <h2 className={home.featuredName}>
                  <Link
                    href={`/companies/${encodeURIComponent(featured.slug)}`}
                    className={cards.stretch}
                  >
                    {featured.publicName}
                  </Link>
                </h2>
                <p className={home.featuredMeta}>
                  {placeOf(featured.city, featured.region.name)} ·{' '}
                  <span className={ds.num}>{featured.productCount}</span> teas
                  in catalog
                </p>
              </div>
              <ArrowUpRight size={18} aria-hidden="true" />
            </article>
          ) : (
            <Link href="/companies" className={home.featured}>
              <div className="min-w-0">
                <p className={home.featuredLabel}>Suppliers</p>
                <p className={home.featuredName}>
                  Browse every published profile
                </p>
              </div>
              <ArrowUpRight size={18} aria-hidden="true" />
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}

const categoryCopy: Record<
  string,
  { text: string; photo: 'black' | 'green' | 'ctc' | 'orthodox' | 'white' }
> = {
  'type:black': {
    text: 'Fully oxidised teas, in orthodox and CTC grades.',
    photo: 'black',
  },
  'type:green': {
    text: 'Heated soon after plucking to prevent oxidation.',
    photo: 'green',
  },
  'processing:ctc': {
    text: 'Leaf crushed, torn and curled into even granules.',
    photo: 'ctc',
  },
  'processing:orthodox': {
    text: 'Whole or broken leaf, rolled to keep its shape.',
    photo: 'orthodox',
  },
  'type:white': {
    text: 'Minimally processed: withered and dried.',
    photo: 'white',
  },
};
const categoryOrder = Object.keys(categoryCopy);

function Categories({ data }: { data: Showcase }) {
  const tiles = categoryOrder
    .map((id) => data.counts.find((c) => `${c.key}:${c.term.slug}` === id))
    .filter((c): c is Showcase['counts'][number] => Boolean(c));
  if (!tiles.length) return null;
  return (
    <section
      className={`${ds.container} ${home.first}`}
      aria-labelledby="browse-title"
    >
      <div className={ds.sectionHead}>
        <div>
          <h2 id="browse-title" className={ds.displayM}>
            Browse by tea and method
          </h2>
          <p className={ds.lede}>
            Start from what you buy. Each tile opens the matching catalog.
          </p>
        </div>
        <Link href="/teas" className={ds.textLink}>
          All {data.teaTotal} teas <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
      <div className={home.bento}>
        {tiles.map(({ key, term, total }) => {
          const copy = categoryCopy[`${key}:${term.slug}`]!;
          const photo = photos[copy.photo];
          const href =
            key === 'type'
              ? `/categories/${term.slug}`
              : `/teas?processing=${term.slug}`;
          return (
            <Link key={`${key}:${term.slug}`} href={href} className={home.tile}>
              <Image
                src={photo.src}
                alt=""
                fill
                unoptimized
                sizes="(min-width: 52rem) 50vw, 100vw"
              />
              <span className={home.tileCount}>
                {total
                  ? `${total} ${total === 1 ? 'tea' : 'teas'}`
                  : 'No listings yet'}
              </span>
              <h3>{term.name}</h3>
              <p>{copy.text}</p>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

function Suppliers({ data }: { data: Showcase }) {
  const { spotlight, more } = data;
  if (!spotlight) return null;
  return (
    <section className={home.band} aria-labelledby="suppliers-title">
      <div className={ds.container}>
        <div className={ds.sectionHead}>
          <div>
            <h2 id="suppliers-title" className={ds.displayM}>
              Meet the suppliers
            </h2>
            <p className={ds.lede}>
              Factories, estates and trade partners with published tea catalogs.
            </p>
          </div>
          <Link href="/companies" className={ds.textLink}>
            All {data.companyTotal} companies{' '}
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
        <div className={home.suppliers}>
          <SupplierSpotlight company={spotlight} teas={data.spotlightTeas} />
          {more.length > 0 && (
            <div className={home.moreSuppliers}>
              <p className={ds.label}>More suppliers with catalogs</p>
              <div className={cards.items}>
                {more.map((company) => (
                  <SupplierListItem key={company.id} company={company} />
                ))}
              </div>
              <Link
                href="/companies?sort=recent"
                className={`${ds.btn} ${ds.secondary}`}
              >
                Browse all suppliers
              </Link>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function Catalog({ data }: { data: Showcase }) {
  if (!data.featuredTeas.length) return null;
  return (
    <section
      className={`${ds.container} ${ds.section}`}
      aria-labelledby="catalog-title"
    >
      <div className={ds.sectionHead}>
        <div>
          <h2 id="catalog-title" className={ds.displayM}>
            From the tea catalog
          </h2>
          <p className={ds.lede}>
            Every listing names its grade, processing method, origin and the
            business behind it.
          </p>
        </div>
        <Link href="/teas" className={ds.textLink}>
          Explore the catalog <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
      <div className={home.rail}>
        {data.featuredTeas.map((tea) => (
          <ProductCard key={tea.id} tea={tea} />
        ))}
      </div>
    </section>
  );
}

function Regions({ data }: { data: Showcase }) {
  return (
    <section
      className={`${ds.container} ${ds.section}`}
      aria-labelledby="regions-title"
    >
      <div className={home.regions}>
        <div className={home.regionPhoto}>
          <Image
            src={photos.river.src}
            alt={photos.river.alt}
            fill
            unoptimized
            sizes="(min-width: 64rem) 40vw, 100vw"
          />
        </div>
        <div className={home.regionBody}>
          <div className="grid gap-2">
            <h2 id="regions-title" className={ds.displayM}>
              Start with a place
            </h2>
            <p className={ds.lede}>
              Find businesses and catalogs by tea district.
            </p>
          </div>
          <RiverRegions regions={data.taxonomy.regions} />
          <Link href="/regions/assam" className={ds.textLink}>
            All of Assam <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}

function ManufacturerInvite() {
  return (
    <section
      className={`${ds.container} ${ds.section}`}
      aria-labelledby="invite-title"
    >
      <div className={home.cta}>
        <div className={home.ctaBody}>
          <div className="grid gap-2">
            <h2 id="invite-title" className={ds.displayM}>
              Make or trade Assam tea? List your business.
            </h2>
            <p className={ds.lede}>
              Buyers reach you through protected contact. Your profile is
              published only after review.
            </p>
          </div>
          <ol className={home.steps}>
            <li>
              <div>
                <strong>Create a private business profile</strong>
                <span>Add your company details, specializations and teas.</span>
              </div>
            </li>
            <li>
              <div>
                <strong>Submit documents for review</strong>
                <span>
                  Proof of business identity and of your authority to represent
                  it.
                </span>
              </div>
            </li>
            <li>
              <div>
                <strong>Publish after approval</strong>
                <span>An administrator reviews your application first.</span>
              </div>
            </li>
          </ol>
          <div>
            <Link
              href="/studio"
              prefetch={false}
              className={`${ds.btn} ${ds.primary}`}
            >
              Open Manufacturer Studio{' '}
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </div>
        <div className={home.ctaPhoto}>
          <Image
            src={photos.estate.src}
            alt={photos.estate.alt}
            fill
            unoptimized
            sizes="(min-width: 64rem) 45vw, 100vw"
          />
        </div>
      </div>
    </section>
  );
}

function HomeSkeleton() {
  return (
    <div
      className={`${ds.container} ${home.hero}`}
      role="status"
      aria-busy="true"
    >
      <span className="sr-only">Loading company and tea listings…</span>
      <div aria-hidden="true" className="grid gap-4">
        <i
          className={ds.skeleton}
          style={{ height: 'min(36rem, 70vh)', borderRadius: '1.75rem' }}
        />
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <i className={ds.skeleton} style={{ height: '12rem' }} />
          <i className={ds.skeleton} style={{ height: '12rem' }} />
          <i className={ds.skeleton} style={{ height: '12rem' }} />
          <i className={ds.skeleton} style={{ height: '12rem' }} />
        </div>
      </div>
    </div>
  );
}
