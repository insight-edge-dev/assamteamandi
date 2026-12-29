import '@fontsource-variable/fraunces/opsz.css';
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
import { hrefFor, type DiscoveryConfig } from '../ds/discovery';
import m from './market.module.css';

// S78 Marketplace discovery shell for /companies and /teas.
//
// Same URL contract as the S65 Discovery shell (ds/discovery.tsx), which
// stays in place for the routes still waiting on Stage M2 (learn, rates).
// Every filter, sort and page is a plain link or GET form: the page works
// fully without JavaScript, and links use prefetch={false} (S74.1 profile).

export type IndexEntry = { slug: string; name: string; count: number | null };

export type MarketConfig = DiscoveryConfig & {
  kicker: string;
  /** A counted index under the masthead: districts or grades. */
  index?: {
    title: string;
    name: string;
    entries: IndexEntry[];
    mark?: (slug: string, name: string) => ReactNode;
  };
  /** Short context line under the result count. */
  note?: ReactNode;
};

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

function Facets({
  config,
  query,
  idPrefix,
}: {
  config: MarketConfig;
  query: URLSearchParams;
  idPrefix: string;
}) {
  const text = config.textFacet;
  return (
    <>
      {config.facets.map((facet) => {
        const current = query.get(facet.name);
        return (
          <div
            key={facet.name}
            className={m.facetGroup}
            role="group"
            aria-label={facet.title}
          >
            <h3>{facet.title}</h3>
            <div className={m.facetOptions}>
              <Link
                prefetch={false}
                href={hrefFor(config.path, query, facet.name)}
                className={m.facet}
                aria-current={!current ? 'true' : undefined}
              >
                {facet.allLabel ?? 'Any'}
              </Link>
              {facet.options.map((option) => (
                <Link
                  prefetch={false}
                  key={option.slug}
                  href={hrefFor(config.path, query, facet.name, option.slug)}
                  className={m.facet}
                  aria-current={current === option.slug ? 'true' : undefined}
                >
                  {option.name}
                </Link>
              ))}
            </div>
          </div>
        );
      })}
      {text && (
        <form action={config.path} className={m.facetGroup}>
          <h3>
            <label htmlFor={`${idPrefix}-${text.name}`}>{text.title}</label>
          </h3>
          <Hidden query={query} except={[text.name, 'page']} />
          <div className={m.location}>
            <input
              id={`${idPrefix}-${text.name}`}
              name={text.name}
              maxLength={120}
              defaultValue={query.get(text.name) ?? ''}
              placeholder={text.placeholder}
              className={m.input}
            />
            <button type="submit" className={m.btnQuiet}>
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

export function MarketDiscovery({
  config,
  query,
  total,
  page,
  pages,
  children,
  after,
}: {
  config: MarketConfig;
  query: URLSearchParams;
  total: number;
  page: number;
  pages: number;
  children: ReactNode;
  /** Rendered after the results, e.g. the compare tray. */
  after?: ReactNode;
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
  const quickCurrent = query.get(config.quick.name);
  const index = config.index;
  const indexCurrent = index ? query.get(index.name) : null;

  return (
    <div className={m.root}>
      <header className={m.mast}>
        <div className={`${m.wrap} ${m.mastInner}`}>
          <nav aria-label="Breadcrumb">
            <ol className={m.crumbs}>
              <li>
                <Link href="/">Home</Link>
              </li>
              <li aria-hidden="true">/</li>
              <li aria-current="page">{config.crumb}</li>
            </ol>
          </nav>
          <div className={m.mastHead}>
            <span className={m.kicker}>{config.kicker}</span>
            <h1 id="discovery-title" className={m.title}>
              {config.title}
            </h1>
            <p className={m.lede}>{config.lede}</p>
          </div>
          <form action={path} method="get" role="search" className={m.search}>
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
            <button type="submit" className={m.btnPrimary}>
              Search
            </button>
          </form>
          <nav aria-label={config.quick.title} className={m.tabs}>
            <Link
              prefetch={false}
              href={hrefFor(path, query, config.quick.name)}
              className={m.tab}
              aria-current={!quickCurrent ? 'true' : undefined}
            >
              {config.quick.allLabel ?? 'All'}
            </Link>
            {config.quick.options.map((option) => (
              <Link
                prefetch={false}
                key={option.slug}
                href={hrefFor(path, query, config.quick.name, option.slug)}
                className={m.tab}
                aria-current={quickCurrent === option.slug ? 'true' : undefined}
              >
                {option.name}
              </Link>
            ))}
          </nav>
        </div>
      </header>

      {index && index.entries.length > 0 && (
        <nav aria-label={index.title} className={m.index}>
          <div className={`${m.wrap} ${m.indexInner}`}>
            <h2 className={m.indexTitle}>{index.title}</h2>
            <ul className={m.indexList}>
              {index.entries.map((entry) => {
                const current = indexCurrent === entry.slug;
                return (
                  <li key={entry.slug}>
                    <Link
                      prefetch={false}
                      href={hrefFor(
                        path,
                        query,
                        index.name,
                        current ? undefined : entry.slug,
                      )}
                      className={m.indexLink}
                      aria-current={current ? 'true' : undefined}
                      data-empty={entry.count === 0 ? '' : undefined}
                    >
                      {index.mark?.(entry.slug, entry.name)}
                      <span className={m.indexName}>{entry.name}</span>
                      {entry.count !== null && (
                        <span className={m.indexCount}>
                          {entry.count}
                          <span className="sr-only">
                            {' '}
                            {entry.count === 1
                              ? config.noun[0]
                              : config.noun[1]}
                          </span>
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </nav>
      )}

      <section
        className={`${m.wrap} ${m.body}`}
        aria-labelledby="discovery-title"
      >
        <div className={m.layout}>
          <aside className={m.rail} aria-label={`Filter ${config.noun[1]}`}>
            <Facets config={config} query={query} idPrefix="rail" />
          </aside>
          <details className={m.drawer}>
            <summary>
              <span className={m.drawerLabel}>
                <FunnelSimple size={18} aria-hidden="true" />
                Filters
                {facetCount > 0 && (
                  <span className={m.drawerCount}>{facetCount}</span>
                )}
              </span>
              <CaretDown size={18} aria-hidden="true" className={m.caret} />
            </summary>
            <div className={m.drawerPanel}>
              <Facets config={config} query={query} idPrefix="sheet" />
            </div>
          </details>

          <section aria-label={config.resultsLabel} className={m.results}>
            {active.length > 0 && (
              <ul className={m.active} aria-label="Applied filters">
                {active.map(({ key, label }) => (
                  <li key={key}>
                    <Link
                      prefetch={false}
                      href={hrefFor(path, query, key)}
                      aria-label={`Remove filter: ${label}`}
                    >
                      {label}
                      <X size={13} aria-hidden="true" />
                    </Link>
                  </li>
                ))}
                <li>
                  <Link prefetch={false} href={path} className={m.clearAll}>
                    Clear all
                  </Link>
                </li>
              </ul>
            )}
            <div className={m.toolbar}>
              <div>
                <p role="status" className={m.count}>
                  <strong>{total}</strong>{' '}
                  {total === 1 ? config.noun[0] : config.noun[1]}
                  <span> found</span>
                </p>
                {config.note && <p className={m.note}>{config.note}</p>}
              </div>
              <nav aria-label="Sort results" className={m.sort}>
                <span className={m.sortLabel} aria-hidden="true">
                  Sort
                </span>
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
            {children ?? (
              <div className={m.empty}>
                {/* eslint-disable-next-line @next/next/no-img-element -- static 320 px illustration */}
                <img
                  className={m.emptyArt}
                  src={
                    path === '/teas'
                      ? '/images/s78/state/state-no-matching-teas-320.webp'
                      : '/images/s78/state/state-no-matching-suppliers-320.webp'
                  }
                  alt=""
                  width={320}
                  height={320}
                  loading="lazy"
                />
                <p className={m.emptyKicker} aria-hidden="true">
                  0 / {config.noun[1]}
                </p>
                <h2 className={m.emptyTitle}>
                  {total || active.length
                    ? 'No matches this time.'
                    : config.unpublished.title}
                </h2>
                <p className={m.emptyText}>
                  {total
                    ? 'There are no results on this page.'
                    : active.length
                      ? `No published ${config.noun[0]} matches every filter. Remove one filter above, or start again.`
                      : config.unpublished.body}
                </p>
                <div className={m.emptyActions}>
                  {total || active.length ? (
                    <Link prefetch={false} href={path} className={m.btnPrimary}>
                      Clear filters
                    </Link>
                  ) : (
                    <Link
                      prefetch={false}
                      href="/regions/assam"
                      className={m.btnPrimary}
                    >
                      Explore Assam’s tea districts
                    </Link>
                  )}
                  <Link
                    prefetch={false}
                    href={config.emptyAction.href}
                    className={m.btnQuiet}
                  >
                    {config.emptyAction.label}
                  </Link>
                </div>
              </div>
            )}
            {pages > 1 && (
              <nav aria-label="Pagination" className={m.pager}>
                {page > 1 ? (
                  <Link
                    prefetch={false}
                    href={hrefFor(path, query, 'page', String(page - 1))}
                    className={m.btnQuiet}
                  >
                    <ArrowLeft size={16} aria-hidden="true" /> Previous
                  </Link>
                ) : (
                  <span />
                )}
                <span className={m.pageOf}>
                  Page {page} of {pages}
                </span>
                {page < pages ? (
                  <Link
                    prefetch={false}
                    href={hrefFor(path, query, 'page', String(page + 1))}
                    className={m.btnQuiet}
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
      {after}
    </div>
  );
}
