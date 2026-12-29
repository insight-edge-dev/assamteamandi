import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight } from '@phosphor-icons/react/ssr';
import { getCompanies, getTaxonomy, getTeas } from '../lib/api';
import { ProductCard, SupplierList, SupplierRow } from './ds/cards';
import { dt, EmptyBlock } from './ds/detail';
import ds from './ds/ds.module.css';
import { EditorialBand } from './marketplace/editorial-band';
import styles from './discovery-landing.module.css';
import { Unavailable } from './ui';

/** Licensed category photographs, used only as a dimmed band texture. */
const categoryPhoto = {
  black: 'black',
  green: 'green',
  white: 'white',
} as const;

/**
 * Tea-type and district landing: editorial band with real counts and sibling
 * navigation, then the matching companies and teas.
 */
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
  const terms = kind === 'category' ? taxonomy.teaTypes : taxonomy.regions;
  const term = terms.find((term) => term.slug === slug);
  if (!term) notFound();
  const companyKey = kind === 'category' ? 'specialization' : 'region';
  const teaKey = kind === 'category' ? 'type' : 'origin';
  let data;
  try {
    data = await Promise.all([
      getCompanies(`${companyKey}=${encodeURIComponent(slug)}&limit=6`),
      getTeas(`${teaKey}=${encodeURIComponent(slug)}&limit=8`),
    ]);
  } catch {
    return <Unavailable />;
  }
  const [companies, teas] = data;
  const base = kind === 'category' ? '/categories' : '/regions';
  const lede =
    term.description ||
    (kind === 'category'
      ? `Suppliers and catalog entries for ${term.name.toLowerCase()}.`
      : `Tea businesses and catalog entries from ${term.name}.`);
  const photo =
    kind === 'category'
      ? (categoryPhoto[slug as keyof typeof categoryPhoto] ?? 'estate')
      : 'river';
  return (
    <div className={ds.root}>
      <EditorialBand
        crumbs={[
          { label: 'Home', href: '/' },
          kind === 'category'
            ? { label: 'Tea catalog', href: '/teas' }
            : { label: 'Companies', href: '/companies' },
          { label: term.name },
        ]}
        kicker={kind === 'category' ? 'Tea type' : 'Region'}
        title={term.name}
        lede={lede}
        photo={photo}
      >
        <div className={styles.ledger}>
          <Link href={`/companies?${companyKey}=${slug}`}>
            <strong>{companies.total}</strong>
            <span>
              {companies.total === 1 ? 'company' : 'companies'}{' '}
              <ArrowRight size={14} aria-hidden="true" />
            </span>
          </Link>
          <Link href={`/teas?${teaKey}=${slug}`}>
            <strong>{teas.total}</strong>
            <span>
              {teas.total === 1 ? 'tea' : 'teas'}{' '}
              <ArrowRight size={14} aria-hidden="true" />
            </span>
          </Link>
        </div>
        {terms.length > 1 && (
          <nav
            className={styles.siblings}
            aria-label={kind === 'category' ? 'Tea types' : 'Districts'}
          >
            {terms.map((item) => (
              <Link
                key={item.slug}
                href={`${base}/${item.slug}`}
                aria-current={item.slug === slug ? 'page' : undefined}
              >
                {item.name}
              </Link>
            ))}
          </nav>
        )}
      </EditorialBand>

      <div className={`${ds.container} ${styles.page}`}>
        <section className={dt.block} aria-labelledby="companies">
          <div className={dt.blockHead}>
            <h2 id="companies">Companies</h2>
            {companies.total > 0 && (
              <Link
                href={`/companies?${companyKey}=${slug}`}
                className={ds.textLink}
              >
                All {companies.total} companies{' '}
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            )}
          </div>
          {companies.items.length ? (
            <SupplierList label={`Companies in ${term.name}`}>
              {companies.items.map((company) => (
                <SupplierRow key={company.id} company={company} heading="h3" />
              ))}
            </SupplierList>
          ) : (
            <EmptyBlock
              title="No companies listed here yet."
              actions={
                <Link href="/companies" className={`${ds.btn} ${ds.secondary}`}>
                  Browse all companies
                </Link>
              }
            >
              Businesses appear here once they have been reviewed.
            </EmptyBlock>
          )}
        </section>

        <section className={dt.block} aria-labelledby="teas">
          <div className={dt.blockHead}>
            <h2 id="teas">Teas</h2>
            {teas.total > 0 && (
              <Link href={`/teas?${teaKey}=${slug}`} className={ds.textLink}>
                All {teas.total} teas{' '}
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            )}
          </div>
          {teas.items.length ? (
            <div className={styles.teas}>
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
              Teas appear here once a reviewed supplier publishes them.
            </EmptyBlock>
          )}
        </section>
      </div>
    </div>
  );
}
