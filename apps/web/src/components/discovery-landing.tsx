import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight } from '@phosphor-icons/react/ssr';
import { getCompanies, getTaxonomy, getTeas } from '../lib/api';
import { photoCredits } from '../lib/photo-credits';
import { ProductCard, SupplierList, SupplierRow } from './ds/cards';
import { Crumbs, dt, EmptyBlock } from './ds/detail';
import ds from './ds/ds.module.css';
import { RiverRegions } from './marketplace/illustrations';
import { Unavailable } from './ui';

/** Real licensed category photographs; districts get no photo, so no place is implied. */
const categoryPhoto = {
  black: photoCredits.black,
  green: photoCredits.green,
  white: photoCredits.white,
} as const;

export async function DiscoveryLanding({
  kind,
  slug,
}: {
  kind: 'category' | 'region';
  slug: string;
}) {
  let taxonomy;
  try {
    taxonomy = await getTaxonomy();
  } catch {
    return <Unavailable />;
  }
  const term = (
    kind === 'category' ? taxonomy.teaTypes : taxonomy.regions
  ).find((term) => term.slug === slug);
  if (!term) notFound();
  const companyKey = kind === 'category' ? 'specialization' : 'region';
  const teaKey = kind === 'category' ? 'type' : 'origin';
  let data;
  try {
    data = await Promise.all([
      getCompanies(`${companyKey}=${encodeURIComponent(slug)}&limit=6`),
      getTeas(`${teaKey}=${encodeURIComponent(slug)}&limit=6`),
    ]);
  } catch {
    return <Unavailable />;
  }
  const [companies, teas] = data;
  const photo =
    kind === 'category'
      ? categoryPhoto[slug as keyof typeof categoryPhoto]
      : undefined;
  const lede =
    term.description ||
    (kind === 'category'
      ? `Suppliers and catalog entries for ${term.name.toLowerCase()}.`
      : `Tea businesses and catalog entries from ${term.name}.`);
  return (
    <div className={ds.root}>
      <div className={`${ds.container} ${dt.page}`}>
        <Crumbs
          items={[
            { label: 'Home', href: '/' },
            {
              label: kind === 'category' ? 'Tea catalog' : 'Regions',
              href: kind === 'category' ? '/teas' : '/regions/assam',
            },
            { label: term.name },
          ]}
        />
        <header
          className={dt.banner}
          data-photo={photo ? '' : undefined}
          style={{ marginTop: '0.25rem' }}
        >
          <div className={dt.bannerBody}>
            <h1 className={ds.displayL}>{term.name}</h1>
            <p className={ds.lede}>{lede}</p>
            <div className={dt.counts}>
              <Link href={`/companies?${companyKey}=${slug}`}>
                <strong>{companies.total}</strong>
                {companies.total === 1 ? 'company' : 'companies'}
              </Link>
              <Link href={`/teas?${teaKey}=${slug}`}>
                <strong>{teas.total}</strong>
                {teas.total === 1 ? 'tea' : 'teas'}
              </Link>
            </div>
            {kind === 'region' && (
              <div className="mt-4">
                <RiverRegions regions={taxonomy.regions} current={slug} />
              </div>
            )}
          </div>
          {photo && (
            <div className={dt.bannerPhoto}>
              <Image
                src={photo.src}
                alt={photo.alt}
                fill
                unoptimized
                sizes="(min-width: 52rem) 45vw, 100vw"
              />
            </div>
          )}
        </header>

        <div className={dt.main} style={{ marginTop: '2.5rem' }}>
          <section className={dt.block} aria-labelledby="companies">
            <div className={dt.blockHead}>
              <h2 id="companies">Companies</h2>
              {companies.total > 0 && (
                <Link
                  href={`/companies?${companyKey}=${slug}`}
                  className={ds.textLink}
                >
                  All matching companies{' '}
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
              )}
            </div>
            {companies.items.length ? (
              <SupplierList label={`Companies in ${term.name}`}>
                {companies.items.map((company) => (
                  <SupplierRow
                    key={company.id}
                    company={company}
                    heading="h3"
                  />
                ))}
              </SupplierList>
            ) : (
              <EmptyBlock
                title="No companies listed here yet."
                actions={
                  <Link
                    href="/companies"
                    className={`${ds.btn} ${ds.secondary}`}
                  >
                    Browse all companies
                  </Link>
                }
              >
                Try another category or region.
              </EmptyBlock>
            )}
          </section>

          <section className={dt.block} aria-labelledby="teas">
            <div className={dt.blockHead}>
              <h2 id="teas">Teas</h2>
              {teas.total > 0 && (
                <Link href={`/teas?${teaKey}=${slug}`} className={ds.textLink}>
                  All matching teas <ArrowRight size={16} aria-hidden="true" />
                </Link>
              )}
            </div>
            {teas.items.length ? (
              <div className={dt.grid}>
                {teas.items.map((tea) => (
                  <ProductCard key={tea.id} tea={tea} />
                ))}
              </div>
            ) : (
              <EmptyBlock
                title="No teas listed here yet."
                actions={
                  <Link href="/teas" className={`${ds.btn} ${ds.secondary}`}>
                    Explore the tea catalog
                  </Link>
                }
              >
                Try another tea type or origin.
              </EmptyBlock>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
