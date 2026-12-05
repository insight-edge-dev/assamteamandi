import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, ArrowRight } from '@phosphor-icons/react/ssr';
import { dt, EmptyBlock } from '../../components/ds/detail';
import { hrefFor } from '../../components/ds/discovery';
import ds from '../../components/ds/ds.module.css';
import { RateQuote } from '../../components/rate-facts';
import { Unavailable } from '../../components/ui';
import { EditorialBand } from '../../components/marketplace/editorial-band';
import {
  ApiError,
  getRates,
  getTaxonomy,
  type SearchParams,
} from '../../lib/api';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Wholesale Tea Rates | Assam Tea Mandi',
  description:
    'Browse current wholesale tea rates declared by suppliers and contact the supplier directly.',
  alternates: { canonical: '/rates' },
};
const keys = [
  'q',
  'type',
  'grade',
  'region',
  'origin',
  'company',
  'priced',
  'sort',
  'page',
  'limit',
];

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const query = new URLSearchParams();
  const inputParams = await searchParams;
  for (const key of keys) {
    const value = inputParams[key];
    if (typeof value === 'string' && value.trim()) query.set(key, value.trim());
  }
  let data;
  try {
    data = await Promise.all([
      getRates(query),
      getTaxonomy().catch(() => null),
    ]);
  } catch (error) {
    return (
      <Unavailable
        invalid={error instanceof ApiError && error.status === 422}
      />
    );
  }
  const [rates, taxonomy] = data;
  const choices = [
    { key: 'type', label: 'Tea type', items: taxonomy?.teaTypes },
    { key: 'grade', label: 'Grade', items: taxonomy?.grades },
    { key: 'region', label: 'Supplier region', items: taxonomy?.regions },
    { key: 'origin', label: 'Tea origin', items: taxonomy?.regions },
  ];
  const filtered = [...query.keys()].some(
    (key) => !['page', 'limit', 'sort'].includes(key),
  );
  return (
    <div className={ds.root}>
      <EditorialBand
        crumbs={[{ label: 'Home', href: '/' }, { label: 'Wholesale rates' }]}
        kicker="Rate board"
        title="Wholesale tea rates"
        lede="Supplier-declared quotes in rupees per kilogram. Contact the supplier to confirm availability and terms. Expired quotes are not listed."
        photo="ctc"
      />
      <section className={`${ds.container} ${dt.page}`}>
        {/* With nothing published and no filters applied, a filter form only adds height. */}
        {(rates.total > 0 || filtered) && (
          <form action="/rates" className={dt.filterBar}>
            {query.has('company') && (
              <input
                name="company"
                type="hidden"
                value={query.get('company')!}
              />
            )}
            {query.has('limit') && (
              <input name="limit" type="hidden" value={query.get('limit')!} />
            )}
            <div className={dt.filterFields} data-columns="4">
              <div className={dt.field}>
                <label htmlFor="rate-q" className={ds.label}>
                  Search rates
                </label>
                <input
                  id="rate-q"
                  name="q"
                  type="search"
                  defaultValue={query.get('q') ?? ''}
                  maxLength={120}
                  placeholder="Tea, grade or supplier"
                  className={ds.input}
                />
              </div>
              {choices.map(({ key, label, items }) => (
                <div key={key} className={dt.field}>
                  <label htmlFor={`rate-${key}`} className={ds.label}>
                    {label}
                  </label>
                  <select
                    id={`rate-${key}`}
                    name={key}
                    defaultValue={query.get(key) ?? ''}
                    className={ds.input}
                  >
                    <option value="">All</option>
                    {query.has(key) &&
                      !items?.some((item) => item.slug === query.get(key)) && (
                        <option value={query.get(key)!}>
                          {query.get(key)}
                        </option>
                      )}
                    {items?.map((item) => (
                      <option key={item.id} value={item.slug}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
              <div className={dt.field}>
                <label htmlFor="rate-priced" className={ds.label}>
                  Price availability
                </label>
                <select
                  id="rate-priced"
                  name="priced"
                  defaultValue={query.get('priced') ?? ''}
                  className={ds.input}
                >
                  <option value="">All</option>
                  <option value="true">With a price</option>
                  <option value="false">Request price</option>
                </select>
              </div>
              <div className={dt.field}>
                <label htmlFor="rate-sort" className={ds.label}>
                  Sort by
                </label>
                <select
                  id="rate-sort"
                  name="sort"
                  defaultValue={query.get('sort') ?? 'recent'}
                  className={ds.input}
                >
                  <option value="recent">Last confirmed</option>
                  <option value="expiring">Expiring first</option>
                  <option value="price">Price, low to high</option>
                </select>
              </div>
            </div>
            <div className={dt.filterActions}>
              <p className={ds.meta}>
                Rates are informational. There is no checkout; agree terms
                directly with the supplier.
              </p>
              <div className="flex flex-wrap gap-2">
                {filtered && (
                  <Link href="/rates" className={`${ds.btn} ${ds.ghost}`}>
                    Clear
                  </Link>
                )}
                <button type="submit" className={`${ds.btn} ${ds.primary}`}>
                  Apply filters
                </button>
              </div>
            </div>
          </form>
        )}
        <p role="status" className={dt.statusLine}>
          <strong>{rates.total}</strong> {rates.total === 1 ? 'rate' : 'rates'}{' '}
          found
        </p>
        {rates.items.length ? (
          <div className={dt.quotes}>
            {rates.items.map((rate) => (
              <RateQuote key={rate.id} rate={rate} />
            ))}
          </div>
        ) : (
          <EmptyBlock
            art="no-current-rates"
            title="No current wholesale rates"
            actions={
              filtered ? (
                <Link href="/rates" className={`${ds.btn} ${ds.primary}`}>
                  Clear filters
                </Link>
              ) : (
                <Link href="/teas" className={`${ds.btn} ${ds.secondary}`}>
                  Explore the tea catalog
                </Link>
              )
            }
          >
            {filtered
              ? 'Try a broader search or remove a filter.'
              : 'Suppliers publish rates after review. Expired quotes are not listed, so check again later or browse the catalog.'}
          </EmptyBlock>
        )}
        {(rates.pages > 1 || rates.page > 1) && (
          <nav
            aria-label="Pagination"
            className="mt-6 flex flex-wrap items-center justify-between gap-3"
          >
            {rates.page > 1 ? (
              <Link
                href={hrefFor('/rates', query, 'page', String(rates.page - 1))}
                className={`${ds.btn} ${ds.secondary}`}
              >
                <ArrowLeft size={16} aria-hidden="true" /> Previous
              </Link>
            ) : (
              <span />
            )}
            <span className={ds.num}>
              Page {rates.page} of {rates.pages}
            </span>
            {rates.page < rates.pages ? (
              <Link
                href={hrefFor('/rates', query, 'page', String(rates.page + 1))}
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
  );
}
