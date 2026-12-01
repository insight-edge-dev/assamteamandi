import Image from 'next/image';
import Link from 'next/link';
import { Suspense } from 'react';
import { businessTypes } from '../../lib/business-types';
import { getHomepageDiscovery } from '../../lib/homepage-discovery';
import type { PreviewConcept } from '../../lib/preview-concepts';
import { CompanyCard, TeaCard } from '../cards';
import { ManufacturerSearch } from '../manufacturer-search';
import {
  focusDark,
  focusLight,
  marketplaceContainer,
  MarketplaceIcon,
} from '../marketplace-ui';
import { Unavailable } from '../ui';
import estatePhoto from './assets/dibrugarh.jpg';
import styles from './concept-preview.module.css';

const textLink = `inline-flex min-h-target items-center gap-2 text-sm font-semibold underline decoration-forest/50 underline-offset-4 hover:decoration-forest ${focusLight}`;

function EditorialHero() {
  return (
    <>
      <section
        aria-labelledby="concept-title"
        className={`${marketplaceContainer} grid items-center gap-7 pt-8 pb-6 sm:pt-11 md:grid-cols-[minmax(0,0.98fr)_minmax(0,1fr)] md:gap-6 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.1fr)] lg:gap-10 lg:pt-12 lg:pb-11 xl:gap-15`}
      >
        <div className="min-w-0">
          <h1 id="concept-title" className={styles.editorialTitle}>
            <span className="block">Find the makers</span>{' '}
            <span className="block font-[420]">of Assam tea.</span>
          </h1>
          <p className="mt-5 max-w-[38ch] text-pretty leading-relaxed text-muted-ink sm:text-lg">
            Discover estates, manufacturers and their tea catalogs. Sign in to
            contact eligible suppliers directly.
          </p>
          <div className="mt-6 border-t border-forest/25 pt-4 sm:mt-8">
            <ManufacturerSearch className={styles.editorialSearch} />
            <Link href="/teas" className={`${textLink} mt-2`}>
              Browse the tea catalog <MarketplaceIcon name="arrow" />
            </Link>
          </div>
        </div>
        <figure className="min-w-0">
          <div className="relative aspect-[1.62] overflow-hidden bg-sage md:aspect-[1.1] lg:aspect-[1.43]">
            <Image
              src={estatePhoto}
              alt="Rows of tea bushes beneath shade trees in Dibrugarh, Assam"
              fill
              preload
              sizes="(min-width: 1280px) 640px, (min-width: 768px) 51vw, 93vw"
              className="object-cover object-[center_64%]"
            />
          </div>
          <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t-2 border-b border-forest/25 border-t-honey py-2.5 text-xs leading-relaxed text-muted-ink">
            <span className="font-semibold text-ink">
              Tea estate, Dibrugarh, Assam
            </span>
            <span>
              <a
                href="https://commons.wikimedia.org/wiki/File:A_tea_estate_in_Dibrugarh_district,_Assam.jpg"
                className={`underline underline-offset-2 ${focusLight}`}
              >
                Joli
              </a>
              {' · '}
              <a
                href="https://creativecommons.org/licenses/by-sa/4.0/"
                className={`underline underline-offset-2 ${focusLight}`}
              >
                CC BY-SA 4.0
              </a>
              {' · Cropped in display'}
            </span>
          </figcaption>
        </figure>
      </section>
      <BusinessIndex concept="assam-editorial" />
    </>
  );
}

function TradeHero() {
  return (
    <>
      <section className={styles.tradeMasthead} aria-labelledby="concept-title">
        <div
          className={`${marketplaceContainer} pt-9 pb-8 sm:pt-12 sm:pb-10 lg:pt-16 lg:pb-12`}
        >
          <div className="mx-auto max-w-[58rem]">
            <h1 id="concept-title" className={styles.tradeTitle}>
              Find Assam tea suppliers.
            </h1>
            <p className="mt-4 max-w-[61ch] text-pretty leading-relaxed text-paper/85 sm:text-lg">
              Search manufacturers, estates and trade partners. Explore their
              catalogs and sign in to contact eligible suppliers.
            </p>
            <ManufacturerSearch className={styles.tradeSearch} />
            <nav
              aria-label="Other sourcing tools"
              className="mt-2 flex flex-wrap gap-x-6"
            >
              {[
                { href: '/teas', label: 'Tea catalog' },
                { href: '/rates', label: 'Wholesale rates' },
              ].map(({ href, label }) => (
                <Link
                  key={href}
                  href={href}
                  className={`inline-flex min-h-target items-center gap-2 text-sm font-semibold text-paper underline-offset-4 hover:text-honey hover:underline ${focusDark}`}
                >
                  {label}{' '}
                  <MarketplaceIcon name="arrow" className="text-honey" />
                </Link>
              ))}
            </nav>
          </div>
        </div>
      </section>
      <BusinessIndex concept="tea-trade" />
    </>
  );
}

const roleDescriptions = {
  manufacturer: 'Tea makers and processors',
  estate: 'Growers and tea gardens',
  wholesaler: 'Wholesale supply partners',
  exporter: 'Export-oriented businesses',
};

function BusinessIndex({ concept }: { concept: PreviewConcept }) {
  const trade = concept === 'tea-trade';
  return (
    <section
      aria-labelledby="concept-business-types"
      className={trade ? 'border-b border-forest/20 bg-sage' : 'bg-surface'}
    >
      <div
        className={`${marketplaceContainer} ${trade ? 'pt-6 pb-7 sm:pt-7 sm:pb-8' : 'pt-2 pb-9 sm:pb-12'}`}
      >
        <div
          className={`flex flex-wrap items-baseline justify-between gap-1 ${trade ? '' : 'border-t border-forest/25 pt-5'}`}
        >
          <h2
            id="concept-business-types"
            className="font-display text-[1.625rem] leading-tight font-medium tracking-[-0.025em] sm:text-3xl"
          >
            {trade ? 'Browse by business type' : 'Explore the Assam tea trade'}
          </h2>
          <Link
            href={trade ? '/companies' : '/regions/assam'}
            className={textLink}
          >
            {trade ? 'All companies' : 'Explore Assam by region'}
            <MarketplaceIcon name="arrow" />
          </Link>
        </div>
        <ul
          className={`grid border-t border-forest/30 sm:grid-cols-2 lg:grid-cols-4 ${trade ? 'mt-2 bg-surface' : 'mt-2'}`}
        >
          {businessTypes.map(({ slug, label }) => (
            <li
              key={slug}
              className="min-w-0 border-b border-forest/25 sm:even:border-s lg:border-s lg:first:border-s-0"
            >
              <Link
                href={`/companies?role=${slug}`}
                className={`flex items-center justify-between gap-3 px-4 py-4 font-semibold hover:underline ${trade ? 'hover:bg-sage/55' : 'lg:px-5'} ${focusLight}`}
              >
                <span>
                  <span
                    className={
                      trade
                        ? 'block text-sm leading-tight'
                        : 'block font-display text-lg leading-tight font-medium'
                    }
                  >
                    {label}
                  </span>
                  {trade && (
                    <span className="mt-1 block text-xs font-normal text-muted-ink">
                      {roleDescriptions[slug]}
                    </span>
                  )}
                </span>
                <MarketplaceIcon name="arrow" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

async function ConceptListings({ trade }: { trade: boolean }) {
  let data;
  try {
    data = await getHomepageDiscovery();
  } catch {
    return <Unavailable headingLevel="h2" />;
  }
  const { companies, featuredTeas } = data;
  return (
    <div
      className={`${marketplaceContainer} ${trade ? 'grid gap-9 py-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] lg:gap-12' : 'space-y-10 pb-7'}`}
    >
      <section
        aria-labelledby="concept-companies"
        className="min-w-0 border-t border-forest/25 pt-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-x-4">
          <h2
            id="concept-companies"
            className="font-display text-[1.75rem] leading-tight font-medium text-balance sm:text-3xl"
          >
            {trade ? 'Company directory' : 'Meet Assam’s tea businesses'}
          </h2>
          <Link href="/companies" className={textLink}>
            Browse companies <MarketplaceIcon name="arrow" />
          </Link>
        </div>
        {companies.items.length ? (
          <div
            className={
              trade ? '' : 'grid gap-x-7 sm:grid-cols-2 lg:grid-cols-3'
            }
          >
            {companies.items.map((company) => (
              <CompanyCard key={company.id} company={company} />
            ))}
          </div>
        ) : (
          <p className="py-5">
            Approved company profiles will appear here when available.
          </p>
        )}
      </section>
      <section
        aria-labelledby="concept-catalogs"
        className="min-w-0 border-t border-forest/25 pt-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-x-4">
          <h2
            id="concept-catalogs"
            className="font-display text-[1.75rem] leading-tight font-medium sm:text-3xl"
          >
            Published tea catalogs
          </h2>
          <Link href="/teas" className={textLink}>
            Browse teas <MarketplaceIcon name="arrow" />
          </Link>
        </div>
        {featuredTeas.length ? (
          <div
            className={`${styles.catalogCards} ${trade ? 'grid gap-x-6 sm:grid-cols-2' : 'grid gap-x-7 sm:grid-cols-2 lg:grid-cols-4'}`}
          >
            {featuredTeas.map((tea) => (
              <TeaCard key={tea.id} tea={tea} />
            ))}
          </div>
        ) : (
          <p className="py-5">
            Published tea catalogs will appear here when available.
          </p>
        )}
      </section>
    </div>
  );
}

export function ConceptPreview({ concept }: { concept: PreviewConcept }) {
  const trade = concept === 'tea-trade';
  return (
    <div data-s61a-concept={concept}>
      {trade ? <TradeHero /> : <EditorialHero />}
      <Suspense
        fallback={
          <p role="status" className={`${marketplaceContainer} py-5`}>
            Loading company and tea listings…
          </p>
        }
      >
        <ConceptListings trade={trade} />
      </Suspense>
    </div>
  );
}
