import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import {
  ApiError,
  getCompanies,
  getTaxonomy,
  getTeas,
  queryString,
  teaPath,
  type Company,
  type SearchParams,
  type Taxonomy,
  type Tea,
} from '../../lib/api';
import { sourcePreviewPaths as paths } from '../../lib/preview-concepts';
import { Pagination } from '../discovery-controls';
import { Breadcrumbs } from '../ui';
import { MarketplaceIcon } from '../marketplace-ui';
import { FilterControls, type Filter } from './source-controls';
import base from './source-exploration.module.css';
import styles from './source-listings.module.css';
import { SourceNavigation } from './source-navigation';

export function Badge({
  children,
  kind,
}: {
  children: ReactNode;
  kind?: 'demo' | 'verified' | 'category';
}) {
  return (
    <span className={styles.badge} data-kind={kind}>
      {children}
    </span>
  );
}

/** Visual affordance only: the card title is the link and covers the card. */
function RecordAction({ children }: { children: ReactNode }) {
  return (
    <span aria-hidden="true" className={styles.recordAction}>
      {children}
      <MarketplaceIcon name="arrow" />
    </span>
  );
}

export function Specs({ entries }: { entries: [string, string][] }) {
  const present = entries.filter(([, value]) => value);
  if (!present.length) return null;
  return (
    <dl className={styles.specs}>
      {present.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Place({ children }: { children: ReactNode }) {
  return <p className={styles.place}>{children}</p>;
}

type Level = { heading?: 'h2' | 'h3' };

export function SupplierCard({
  company,
  heading: Heading = 'h2',
}: { company: Company } & Level) {
  const mark = company.media.find(
    (item) => item.purpose === 'LOGO' && item.mimeType.startsWith('image/'),
  );
  const initials = company.publicName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join('');
  const place = [...new Set([company.city, company.region.name])]
    .filter(Boolean)
    .join(', ');
  const roleNames = company.roles.map((item) => item.name).join(' · ');
  const companyPath = '/companies/' + encodeURIComponent(company.slug);

  return (
    <article
      className={styles.supplier}
      data-r5-supplier
      data-family={company.teaTypes[0]?.slug}
    >
      <div className={styles.supplierTop}>
        <div className={styles.mark}>
          {mark ? (
            <Image src={mark.url} alt="" width={54} height={54} unoptimized />
          ) : (
            <span aria-hidden="true">{initials}</span>
          )}
        </div>
        <div className={styles.states}>
          {company.isDemo && <Badge kind="demo">Demo</Badge>}
          <Badge {...(company.verified ? { kind: 'verified' } : {})}>
            {company.verified ? 'Business verified' : 'Unverified'}
          </Badge>
        </div>
      </div>
      <div className={styles.identity}>
        <p className={styles.roles}>{roleNames}</p>
        <Heading>
          <Link href={companyPath} className={styles.titleLink}>
            {company.publicName}
          </Link>
        </Heading>
        <Place>{place}</Place>
      </div>
      <Specs
        entries={[
          [
            'Tea specializations',
            company.teaTypes.map((item) => item.name).join(' · '),
          ],
          [
            'Processing',
            company.processingMethods.map((item) => item.name).join(' · '),
          ],
        ]}
      />
      <div className={styles.cardFooter}>
        <span>
          {company.productCount}{' '}
          {company.productCount === 1 ? 'tea listing' : 'tea listings'}
        </span>
        <RecordAction>View profile</RecordAction>
      </div>
    </article>
  );
}

export function TeaCard({
  tea,
  heading: Heading = 'h2',
}: { tea: Tea } & Level) {
  const photo = tea.media.find((item) => item.mimeType.startsWith('image/'));
  return (
    <article
      className={styles.tea}
      data-r5-tea
      data-family={tea.teaType.slug}
      data-process={tea.processingMethod?.slug}
    >
      <div className={styles.teaMedia}>
        {photo ? (
          <Image src={photo.url} alt={photo.altText} fill unoptimized />
        ) : (
          <div className={styles.specimen} aria-hidden="true">
            <MarketplaceIcon name="leaf" />
          </div>
        )}
        <div className={styles.teaLabels}>
          <Badge kind="category">{tea.teaType.name}</Badge>
          {tea.supplier.isDemo && <Badge kind="demo">Demo tea</Badge>}
        </div>
      </div>
      <div className={styles.teaBody}>
        <Heading>
          <Link href={teaPath(tea)} className={styles.titleLink}>
            {tea.title}
          </Link>
        </Heading>
        <Link
          className={styles.supplierLink}
          href={'/companies/' + encodeURIComponent(tea.supplier.slug)}
        >
          {tea.supplier.publicName}
        </Link>
        {tea.origin.name && <Place>{tea.origin.name}</Place>}
        <Specs
          entries={[
            ['Grade', tea.grade?.name ?? ''],
            ['Processing', tea.processingMethod?.name ?? ''],
          ]}
        />
        <div className={styles.teaFoot}>
          <RecordAction>View tea details</RecordAction>
        </div>
      </div>
    </article>
  );
}

export function ListingState({
  title,
  description,
  href,
  label,
}: {
  title: string;
  description: string;
  href: string;
  label: string;
}) {
  return (
    <div className={styles.empty} role="status">
      <span className={styles.emptyIcon}>
        <MarketplaceIcon name="search" />
      </span>
      <h2>{title}</h2>
      <p>{description}</p>
      <Link href={href} className={styles.secondary}>
        {label}
      </Link>
    </div>
  );
}

function ResultChips({
  query,
  filters,
  path,
  names = {},
}: {
  query: URLSearchParams;
  filters: Filter[];
  path: string;
  names?: Record<string, string>;
}) {
  const active = [...query].filter(([key]) => key !== 'page');
  if (!active.length) return null;
  return (
    <ul className={styles.chips} aria-label="Applied filters">
      {active.map(([key, value]) => {
        const filter = filters.find((item) => item.name === key);
        const display =
          filter?.options.find((item) => item.slug === value)?.name ??
          names[key] ??
          value;
        const next = new URLSearchParams(query);
        next.delete(key);
        next.delete('page');
        const label =
          key === 'q'
            ? 'Search'
            : key === 'company'
              ? 'Supplier'
              : key === 'location'
                ? 'Location'
                : filter?.label;
        return (
          <li key={key}>
            <Link
              href={next.size ? path + '?' + next : path}
              aria-label={`Remove ${label ?? key}: ${display}`}
            >
              <span>{display}</span>
              <MarketplaceIcon name="close" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

const sort: Filter = {
  label: 'Sort by',
  name: 'sort',
  emptyLabel: 'Default order',
  options: [
    { slug: 'name', name: 'Name (A–Z)' },
    { slug: 'recent', name: 'Recently updated' },
  ],
};

const verification: Filter = {
  label: 'Verification',
  name: 'verified',
  emptyLabel: 'All suppliers',
  options: [
    { slug: 'true', name: 'Business verified' },
    { slug: 'false', name: 'Not verified' },
  ],
};

/**
 * The previews keep the R5.1 filter set. The published routes keep every
 * filter the earlier directory supported, so existing URLs stay meaningful.
 */
function filtersFor(
  catalog: boolean,
  taxonomy: Taxonomy,
  published: boolean,
): Filter[] {
  const processing: Filter = {
    label: 'Processing',
    name: 'processing',
    options: taxonomy.processingMethods,
  };
  if (catalog)
    return [
      { label: 'Tea type', name: 'type', options: taxonomy.teaTypes },
      { label: 'Grade', name: 'grade', options: taxonomy.grades },
      processing,
      { label: 'Origin', name: 'origin', options: taxonomy.regions },
      ...(published
        ? [
            { label: 'Supplier type', name: 'role', options: taxonomy.roles },
            verification,
          ]
        : []),
      sort,
    ];
  return [
    { label: 'Business type', name: 'role', options: taxonomy.roles },
    { label: 'Region', name: 'region', options: taxonomy.regions },
    {
      label: 'Tea specialization',
      name: 'specialization',
      options: taxonomy.teaTypes,
    },
    ...(published ? [processing, verification] : []),
    sort,
  ];
}

const keysFor = (catalog: boolean, published: boolean) =>
  catalog
    ? ['type', 'grade', 'processing', 'origin'].concat(
        published ? ['role', 'verified', 'company'] : [],
      )
    : ['role', 'region', 'specialization'].concat(
        published ? ['processing', 'verified', 'location'] : [],
      );

async function Listings({
  params,
  catalog,
  published = false,
}: {
  params: SearchParams;
  catalog: boolean;
  published?: boolean;
}) {
  const path = published
    ? catalog
      ? '/teas'
      : '/companies'
    : catalog
      ? paths.catalog
      : paths.discovery;
  const query = queryString(
    Object.fromEntries(
      ['q', 'sort', 'page', ...keysFor(catalog, published)].map((key) => [
        key,
        params[key],
      ]),
    ),
  );
  let data;
  try {
    data = await Promise.all([
      getTaxonomy(),
      catalog ? getTeas(query.toString()) : getCompanies(query.toString()),
    ]);
  } catch (error) {
    const invalid = error instanceof ApiError && error.status === 422;
    return (
      <ListingState
        title={
          invalid
            ? 'Some search values need attention.'
            : 'Listings are temporarily unavailable'
        }
        description={
          invalid
            ? 'Use the available filter choices and a valid page number, then try again.'
            : 'Please try again shortly. Your search stays in the address bar.'
        }
        href={invalid || !query.size ? path : path + '?' + query}
        label={invalid ? 'Clear filters' : 'Reload listings'}
      />
    );
  }
  const [taxonomy, result] = data;
  const filters = filtersFor(catalog, taxonomy, published);
  const noun = catalog
    ? ['tea', 'teas']
    : published
      ? ['company', 'companies']
      : ['supplier', 'suppliers'];
  const company = query.get('company');
  const supplierName = company
    ? result.items.find(
        (item): item is Tea =>
          'supplier' in item && item.supplier.slug === company,
      )?.supplier.publicName
    : undefined;
  return (
    <div className={styles.layout}>
      <FilterControls
        key={query.toString()}
        path={path}
        filters={filters}
        values={Object.fromEntries(query)}
        hidden={company ? { company } : {}}
        textFields={
          published && !catalog
            ? [
                {
                  name: 'location',
                  label: 'City or location',
                  placeholder: 'e.g. Jorhat',
                },
              ]
            : []
        }
        queryField={
          catalog
            ? { label: 'Tea or supplier name', placeholder: 'Search teas' }
            : { label: 'Company name', placeholder: 'Company name' }
        }
      />
      <section
        className={styles.results}
        aria-label={catalog ? 'Tea results' : 'Company results'}
      >
        <div className={styles.resultBar}>
          <p role="status">
            <strong>{result.total}</strong>{' '}
            {result.total === 1 ? noun[0] : noun[1]}
            {published && ' found'}
          </p>
          {[...query.keys()].some((key) => key !== 'page') && (
            <Link href={path}>Clear all</Link>
          )}
        </div>
        <ResultChips
          query={query}
          filters={filters}
          path={path}
          names={supplierName ? { company: supplierName } : {}}
        />
        <div className={styles.resultContent}>
          <div
            className={styles.skeletons}
            data-result-skeleton
            aria-hidden="true"
          >
            <i />
            <i />
            <i />
          </div>
          <div className={styles.records}>
            {result.items.length ? (
              <div className={styles.grid}>
                {result.items.map((item) =>
                  'publicName' in item ? (
                    <SupplierCard key={item.id} company={item} />
                  ) : (
                    <TeaCard key={item.id} tea={item} />
                  ),
                )}
              </div>
            ) : (
              <ListingState
                title={
                  result.total
                    ? 'No results on this page'
                    : 'No matches this time.'
                }
                description="Try a different search or remove a filter to broaden the results."
                href={path}
                label="Clear filters"
              />
            )}
            {(result.pages > 1 ||
              (result.pages > 0 && result.page > result.pages)) && (
              <Pagination
                page={result.page}
                pages={result.pages}
                query={query}
                path={path}
              />
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

function SectionHeading({
  catalog,
  published,
}: {
  catalog: boolean;
  published: boolean;
}) {
  const other = published
    ? catalog
      ? '/companies?role=manufacturer'
      : '/teas'
    : catalog
      ? paths.discovery + '?role=manufacturer'
      : paths.catalog;
  return (
    <div className={styles.intro}>
      <div>
        <h1 id="source-listings-title">
          {catalog ? 'Explore Assam teas.' : 'Find a supplier.'}
        </h1>
        <p>
          {catalog
            ? 'Compare tea grades and processing methods, then see who makes each tea.'
            : 'Explore the factories, estates and trade partners behind Assam tea.'}
        </p>
      </div>
      <Link href={other} className={styles.secondary}>
        {catalog ? 'Browse manufacturers' : 'Explore the tea catalog'}{' '}
        <MarketplaceIcon name="arrow" />
      </Link>
    </div>
  );
}

export function SourceListings({
  params,
  kind,
}: {
  params: SearchParams;
  kind: 'catalog' | 'discovery';
}) {
  const catalog = kind === 'catalog';
  return (
    <div data-r5={kind} className={base.preview}>
      <SourceNavigation current={catalog ? 'Tea catalog' : 'Manufacturers'} />
      <section className={base.frame} aria-labelledby="source-listings-title">
        <SectionHeading catalog={catalog} published={false} />
        <Listings params={params} catalog={catalog} />
        <p className={base.previewNote}>
          Design preview · Demo listings are fictional.
        </p>
      </section>
    </div>
  );
}

/** The production company directory and tea catalog. */
export function MarketplaceDirectory({
  params,
  kind,
}: {
  params: SearchParams;
  kind: 'companies' | 'teas';
}) {
  const catalog = kind === 'teas';
  return (
    <section
      className={`${base.frame} ${styles.directory}`}
      aria-labelledby="source-listings-title"
    >
      <Breadcrumbs
        items={[
          { label: 'Home', href: '/' },
          { label: catalog ? 'Teas' : 'Companies' },
        ]}
      />
      <SectionHeading catalog={catalog} published />
      <Listings params={params} catalog={catalog} published />
    </section>
  );
}
