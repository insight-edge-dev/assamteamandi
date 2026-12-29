import Link from 'next/link';
import type { ReactNode } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CaretDown,
  FunnelSimple,
  MagnifyingGlass,
  X,
} from '@phosphor-icons/react/ssr';
import { LeafBud } from '../marketplace/illustrations';
import styles from './discovery.module.css';
import ds from './ds.module.css';

// Filter, sort and pager links point at the same page with other parameters.
// They use prefetch={false}: prefetching every variant fired a dozen dynamic
// renders per view that competed with the real navigation on slow phones
// (S74.1 profile, tmp/s74-1/filter-profile-*.txt).

export type Option = { slug: string; name: string };
export type FacetConfig = {
  title: string;
  name: string;
  options: Option[];
  allLabel?: string;
};

export type DiscoveryConfig = {
  path: string;
  title: string;
  lede: string;
  crumb: string;
  search: { id: string; label: string; placeholder: string };
  quick: FacetConfig;
  facets: FacetConfig[];
  textFacet?: { name: string; title: string; placeholder: string };
  /** Display label for an active filter value. */
  labelFor: (key: string, value: string) => string | null;
  noun: [string, string];
  resultsLabel: string;
  emptyAction: { href: string; label: string };
  /** Shown instead of "no matches" while nothing at all is published. */
  unpublished: { title: string; body: string };
};

export function hrefFor(
  path: string,
  query: URLSearchParams,
  key: string,
  value?: string,
) {
  const next = new URLSearchParams(query);
  next.delete('page');
  if (value) next.set(key, value);
  else next.delete(key);
  return next.size ? `${path}?${next}` : path;
}

function Hidden({
  query,
  except,
}: {
  query: URLSearchParams;
  except: string[];
}) {
  return [...query]
    .filter(([key]) => !except.includes(key))
    .map(([key, value]) => (
      <input key={key} type="hidden" name={key} value={value} />
    ));
}

function Facet({
  facet,
  query,
  path,
}: {
  facet: FacetConfig;
  query: URLSearchParams;
  path: string;
}) {
  const current = query.get(facet.name);
  return (
    <div className={styles.facetGroup} role="group" aria-label={facet.title}>
      <h3>{facet.title}</h3>
      <Link
        prefetch={false}
        href={hrefFor(path, query, facet.name)}
        className={styles.facet}
        aria-current={!current ? 'true' : undefined}
      >
        {facet.allLabel ?? 'Any'}
      </Link>
      {facet.options.map((option) => (
        <Link
          prefetch={false}
          key={option.slug}
          href={hrefFor(path, query, facet.name, option.slug)}
          className={styles.facet}
          aria-current={current === option.slug ? 'true' : undefined}
        >
          {option.name}
        </Link>
      ))}
    </div>
  );
}

function Facets({
  config,
  query,
  idPrefix,
}: {
  config: DiscoveryConfig;
  query: URLSearchParams;
  idPrefix: string;
}) {
  const text = config.textFacet;
  return (
    <>
      {config.facets.map((facet) => (
        <Facet
          key={facet.name}
          facet={facet}
          query={query}
          path={config.path}
        />
      ))}
      {text && (
        <form action={config.path} className={styles.facetGroup}>
          <h3>
            <label htmlFor={`${idPrefix}-${text.name}`}>{text.title}</label>
          </h3>
          <Hidden query={query} except={[text.name, 'page']} />
          <div className={styles.location}>
            <input
              id={`${idPrefix}-${text.name}`}
              name={text.name}
              maxLength={120}
              defaultValue={query.get(text.name) ?? ''}
              placeholder={text.placeholder}
              className={ds.input}
            />
            <button type="submit" className={`${ds.btn} ${ds.secondary}`}>
              Apply
            </button>
          </div>
        </form>
      )}
    </>
  );
}

const sortOptions = [
  { value: undefined, label: 'Default', name: 'Default order' },
  { value: 'name', label: 'A to Z', name: 'Name, A to Z' },
  { value: 'recent', label: 'Recent', name: 'Recently updated' },
];

/** Shared discovery layout for the supplier directory and the tea catalog. */
export function Discovery({
  config,
  query,
  total,
  page,
  pages,
  children,
}: {
  config: DiscoveryConfig;
  query: URLSearchParams;
  total: number;
  page: number;
  pages: number;
  children: ReactNode;
}) {
  const { path } = config;
  const active = [...query]
    .map(([key, value]) => ({ key, value, label: config.labelFor(key, value) }))
    .filter(
      (item): item is { key: string; value: string; label: string } =>
        item.label !== null,
    );
  const facetNames = [
    ...config.facets.map((f) => f.name),
    ...(config.textFacet ? [config.textFacet.name] : []),
  ];
  const facetCount = active.filter((a) => facetNames.includes(a.key)).length;
  return (
    <div className={ds.root}>
      <header className={styles.band}>
        <div className={`${ds.container} ${styles.bandInner}`}>
          <nav aria-label="Breadcrumb">
            <ol className={styles.crumbs}>
              <li>
                <Link href="/">Home</Link>
              </li>
              <li aria-hidden="true">/</li>
              <li aria-current="page">{config.crumb}</li>
            </ol>
          </nav>
          <div className={styles.head}>
            <span className={styles.kicker}>
              {config.crumb === 'Companies'
                ? 'Supplier directory'
                : config.crumb === 'Teas'
                  ? 'Tea catalog'
                  : config.crumb}
            </span>
            <h1 id="discovery-title" className={styles.title}>
              {config.title}
            </h1>
            <p className={styles.lede}>{config.lede}</p>
          </div>
          <form
            action={path}
            method="get"
            role="search"
            className={styles.searchBar}
          >
            <Hidden query={query} except={['q', 'page']} />
            <MagnifyingGlass size={20} aria-hidden="true" />
            <label htmlFor={config.search.id} className="sr-only">
              {config.search.label}
            </label>
            <input
              id={config.search.id}
              name="q"
              type="search"
              maxLength={120}
              defaultValue={query.get('q') ?? ''}
              placeholder={config.search.placeholder}
            />
            <button type="submit" className={`${ds.btn} ${ds.primary}`}>
              Search
            </button>
          </form>
          <nav aria-label={config.quick.title} className={styles.quick}>
            <Link
              prefetch={false}
              href={hrefFor(path, query, config.quick.name)}
              className={ds.chip}
              aria-current={!query.get(config.quick.name) ? 'true' : undefined}
            >
              {config.quick.allLabel ?? 'All'}
            </Link>
            {config.quick.options.map((option) => (
              <Link
                prefetch={false}
                key={option.slug}
                href={hrefFor(path, query, config.quick.name, option.slug)}
                className={ds.chip}
                aria-current={
                  query.get(config.quick.name) === option.slug
                    ? 'true'
                    : undefined
                }
              >
                {option.name}
              </Link>
            ))}
          </nav>
        </div>
      </header>
      <section
        className={`${ds.container} ${styles.page}`}
        aria-labelledby="discovery-title"
      >
        <div className={styles.layout}>
          <aside
            className={styles.facetsDesktop}
            aria-label={`Filter ${config.noun[1]}`}
          >
            <Facets config={config} query={query} idPrefix="rail" />
          </aside>
          <details className={styles.facetsMobile}>
            <summary>
              <span className={styles.summaryLabel}>
                <FunnelSimple size={18} aria-hidden="true" />
                Filters
                {facetCount > 0 && (
                  <span className={styles.summaryCount}>{facetCount}</span>
                )}
              </span>
              <CaretDown size={18} aria-hidden="true" />
            </summary>
            <div>
              <Facets config={config} query={query} idPrefix="sheet" />
            </div>
          </details>

          <section aria-label={config.resultsLabel}>
            <div className={styles.toolbar}>
              <p role="status" className={styles.count}>
                <strong>{total}</strong>{' '}
                {total === 1 ? config.noun[0] : config.noun[1]}
                <span className={styles.found}> found</span>
              </p>
              <nav aria-label="Sort results" className={styles.sort}>
                {sortOptions.map((option) => (
                  <Link
                    prefetch={false}
                    key={option.label}
                    aria-label={option.name}
                    href={hrefFor(path, query, 'sort', option.value)}
                    aria-current={
                      (query.get('sort') ?? undefined) === option.value
                        ? 'true'
                        : undefined
                    }
                  >
                    {option.label}
                  </Link>
                ))}
              </nav>
            </div>
            {active.length > 0 && (
              <ul className={styles.active} aria-label="Applied filters">
                {active.map(({ key, label }) => (
                  <li key={key}>
                    <Link
                      prefetch={false}
                      href={hrefFor(path, query, key)}
                      aria-label={`Remove filter: ${label}`}
                    >
                      {label}
                      <X size={14} aria-hidden="true" />
                    </Link>
                  </li>
                ))}
                <li>
                  <Link prefetch={false} href={path}>
                    <span>Clear all</span>
                  </Link>
                </li>
              </ul>
            )}
            {children ?? (
              <div className={styles.empty}>
                <LeafBud className={styles.emptyArt} />
                <div className="grid gap-2">
                  <h2 className={ds.title}>
                    {total || active.length
                      ? 'No matches this time.'
                      : config.unpublished.title}
                  </h2>
                  <p className={ds.lede}>
                    {total
                      ? 'There are no results on this page.'
                      : active.length
                        ? `No published ${config.noun[0]} matches every filter. Remove one or try a different search.`
                        : config.unpublished.body}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {total || active.length ? (
                      <Link
                        prefetch={false}
                        href={path}
                        className={`${ds.btn} ${ds.primary}`}
                      >
                        Clear filters
                      </Link>
                    ) : (
                      <Link
                        prefetch={false}
                        href="/regions/assam"
                        className={`${ds.btn} ${ds.primary}`}
                      >
                        Explore Assam’s tea districts
                      </Link>
                    )}
                    <Link
                      prefetch={false}
                      href={config.emptyAction.href}
                      className={`${ds.btn} ${ds.secondary}`}
                    >
                      {config.emptyAction.label}
                    </Link>
                  </div>
                </div>
              </div>
            )}
            {pages > 1 && (
              <nav aria-label="Pagination" className={styles.pager}>
                {page > 1 ? (
                  <Link
                    prefetch={false}
                    href={hrefFor(path, query, 'page', String(page - 1))}
                    className={`${ds.btn} ${ds.secondary}`}
                  >
                    <ArrowLeft size={16} aria-hidden="true" /> Previous
                  </Link>
                ) : (
                  <span />
                )}
                <span className={ds.num}>
                  Page {page} of {pages}
                </span>
                {page < pages ? (
                  <Link
                    prefetch={false}
                    href={hrefFor(path, query, 'page', String(page + 1))}
                    className={`${ds.btn} ${ds.secondary}`}
                  >
                    Next <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                ) : (
                  <span />
                )}
              </nav>
            )}
          </section>
        </div>
      </section>
    </div>
  );
}

export function DiscoverySkeleton() {
  return (
    <div className={ds.root}>
      <div
        className={`${ds.container} ${styles.page}`}
        role="status"
        aria-busy="true"
        // At least one viewport tall so the footer does not jump when results stream in.
        style={{ minHeight: '100dvh' }}
      >
        <span className="sr-only">Loading listings…</span>
        <div aria-hidden="true" className="grid gap-4">
          <i
            className={ds.skeleton}
            style={{ width: '14rem', height: '2.75rem' }}
          />
          <i
            className={ds.skeleton}
            style={{ height: '3.5rem', borderRadius: '0.9rem' }}
          />
          <div className="grid gap-2.5">
            <i
              className={ds.skeleton}
              style={{ height: '6rem', borderRadius: '1rem' }}
            />
            <i
              className={ds.skeleton}
              style={{ height: '6rem', borderRadius: '1rem' }}
            />
            <i
              className={ds.skeleton}
              style={{ height: '6rem', borderRadius: '1rem' }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
