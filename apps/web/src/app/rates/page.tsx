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
  RateExplainer,
  ReferenceTable,
  SourceStrip,
  dayLabel,
  inr,
  validityLabel,
} from '../../components/rates/reference-board';
import r from '../../components/rates/rates.module.css';
import {
  ApiError,
  getRates,
  getReferenceRates,
  getTaxonomy,
  type ReferenceRatePage,
  type SearchParams,
} from '../../lib/api';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Assam Tea Wholesale Rates | Assam Tea Mandi',
  description:
    'Explore published Assam tea prices by grade, source and date, and wholesale rates declared by listed suppliers.',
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
/** Reference-board parameters use an r prefix so both boards keep state. */
const referenceKeys = {
  rq: 'q',
  rgrade: 'grade',
  rtype: 'type',
  rsource: 'source',
  rsort: 'sort',
  rmin: 'min',
  rmax: 'max',
  rperiod: 'period',
  rpage: 'page',
} as const;
type ReferenceResult =
  | { data: ReferenceRatePage; error: null }
  | { data: null; error: 'invalid' | 'unavailable' };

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
  const referenceQuery = new URLSearchParams({ limit: '25' });
  const referenceState = new URLSearchParams();
  for (const [key, apiKey] of Object.entries(referenceKeys)) {
    const value = inputParams[key];
    if (typeof value === 'string' && value.trim()) {
      referenceQuery.set(apiKey, value.trim().slice(0, 160));
      referenceState.set(key, value.trim().slice(0, 160));
    }
  }
  // The reference board never takes the supplier board down with it.
  const referencePromise: Promise<ReferenceResult> = getReferenceRates(
    referenceQuery,
  ).then(
    (data) => ({ data, error: null }),
    (error) => ({
      data: null,
      error:
        error instanceof ApiError && error.status === 422
          ? 'invalid'
          : 'unavailable',
    }),
  );
  let data;
  let reference: ReferenceResult;
  try {
    [data, reference] = await Promise.all([
      Promise.all([getRates(query), getTaxonomy().catch(() => null)]),
      referencePromise,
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
        title="Assam Tea Wholesale Rates"
        lede="Explore published tea prices by grade, source and date."
        photo="ctc"
      >
        {reference.data && reference.data.summary.total > 0 && (
          <Ledger data={reference.data} />
        )}
      </EditorialBand>
      <div className={`${ds.container} ${r.scope}`}>
        <ul className={r.jump} aria-label="On this page">
          <li>
            <a href="#reference">
              Reference prices
              {reference.data && <span>{reference.data.summary.total}</span>}
            </a>
          </li>
          <li>
            <a href="#suppliers">
              Supplier quotes <span>{rates.total}</span>
            </a>
          </li>
        </ul>
        <ReferenceBoard
          result={reference}
          state={referenceState}
          keep={query}
        />
        <RateExplainer />
      </div>
      <section
        id="suppliers"
        className={`${ds.container} ${dt.page}`}
        aria-labelledby="supplier-rates-title"
      >
        <header className={`${r.tokens} ${r.boardHead}`}>
          <p className={r.eyebrow}>From listed suppliers</p>
          <h2 id="supplier-rates-title" className={r.h2}>
            Wholesale tea rates from listed suppliers
          </h2>
          <p className={r.boardLede}>
            Quotes declared by approved suppliers on Assam Tea Mandi, in rupees
            per kilogram. Contact the supplier to confirm availability and
            terms. Expired quotes are not listed.
          </p>
        </header>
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
            {[...referenceState].map(([key, value]) => (
              <input key={key} name={key} type="hidden" value={value} />
            ))}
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
          <strong>{rates.total}</strong>{' '}
          {rates.total === 1 ? 'supplier rate' : 'supplier rates'} found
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
            title="No current supplier quotes"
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
              : 'Listed suppliers publish quotes after review, and expired quotes are not shown. Browse the catalog to find suppliers by grade.'}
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

/** Masthead summary for the selected period (never for a filtered subset). */
function Ledger({ data }: { data: ReferenceRatePage }) {
  const { summary } = data;
  const past = data.period === 'past';
  return (
    <dl
      className={r.ledger}
      aria-label={past ? 'Past references' : 'Current references'}
    >
      {summary.latestObservedOn && (
        <div>
          <dt>Latest observed</dt>
          <dd>{dayLabel(summary.latestObservedOn, true)}</dd>
        </div>
      )}
      {summary.validFrom && summary.validUntil && (
        <div className={r.ledgerWide}>
          <dt>{past ? 'Were valid' : 'Valid'}</dt>
          <dd>{validityLabel(summary.validFrom, summary.validUntil)}</dd>
        </div>
      )}
      <div>
        <dt>Lowest</dt>
        <dd>{inr(summary.minPrice)}/kg</dd>
      </div>
      <div>
        <dt>Highest</dt>
        <dd>{inr(summary.maxPrice)}/kg</dd>
      </div>
      <div>
        <dt>{past ? 'Past entries' : 'Entries'}</dt>
        <dd>{summary.total}</dd>
      </div>
    </dl>
  );
}

function boardHref(
  state: URLSearchParams,
  keep: URLSearchParams,
  changes: Record<string, string | null>,
) {
  const next = new URLSearchParams(keep);
  for (const [key, value] of state) next.set(key, value);
  next.delete('rpage');
  for (const [key, value] of Object.entries(changes)) {
    if (value) next.set(key, value);
    else next.delete(key);
  }
  return next.size ? `/rates?${next}#reference` : '/rates#reference';
}

/** The external wholesale reference board: controls, table and pager. */
function ReferenceBoard({
  result,
  state,
  keep,
}: {
  result: ReferenceResult;
  state: URLSearchParams;
  keep: URLSearchParams;
}) {
  const data = result.data;
  const past = state.get('rperiod') === 'past';
  const filtered = [...state.keys()].some(
    (key) => !['rpage', 'rsort', 'rperiod'].includes(key),
  );
  const extra = ['rtype', 'rsource', 'rmin', 'rmax'].some((key) =>
    state.has(key),
  );
  const resetHref = boardHref(new URLSearchParams(), keep, {});
  const pastHref = boardHref(new URLSearchParams(), keep, { rperiod: 'past' });
  return (
    <section
      id="reference"
      className={r.board}
      aria-labelledby="reference-title"
    >
      <header className={r.boardHead}>
        <p className={r.eyebrow}>External reference</p>
        <h2 id="reference-title" className={r.h2}>
          {past
            ? 'Past published reference prices'
            : 'Published reference prices'}
        </h2>
        <p className={r.boardLede}>
          Dated per-kilogram prices from a named public source, recorded by the
          Assam Tea Mandi editorial team. Each entry shows when it was observed
          and how long the source said it applies.
        </p>
      </header>
      {data && <SourceStrip data={data} />}

      {data && (data.summary.total > 0 || filtered || past) && (
        <form
          action="/rates#reference"
          className={r.controls}
          aria-label="Filter reference prices"
        >
          {[...keep].map(([key, value]) => (
            <input key={key} name={key} type="hidden" value={value} />
          ))}
          <div className={r.controlRow}>
            <div className={r.field}>
              <label htmlFor="ref-q">Search references</label>
              <input
                id="ref-q"
                name="rq"
                type="search"
                maxLength={80}
                defaultValue={state.get('rq') ?? ''}
                placeholder="Grade, lot or source"
                className={r.input}
              />
            </div>
            <div className={r.field}>
              <label htmlFor="ref-grade">Grade code</label>
              <select
                id="ref-grade"
                name="rgrade"
                defaultValue={state.get('rgrade') ?? ''}
                className={r.input}
              >
                <option value="">All grades</option>
                {state.has('rgrade') &&
                  !data.summary.grades.some(
                    (g) => g.code === state.get('rgrade'),
                  ) && (
                    <option value={state.get('rgrade')!}>
                      {state.get('rgrade')}
                    </option>
                  )}
                {data.summary.grades.map((grade) => (
                  <option key={grade.code} value={grade.code}>
                    {grade.code}
                    {grade.name ? ` · ${grade.name}` : ''} ({grade.count})
                  </option>
                ))}
              </select>
            </div>
            <div className={r.field}>
              <label htmlFor="ref-sort">Order</label>
              <select
                id="ref-sort"
                name="rsort"
                defaultValue={state.get('rsort') ?? 'recent'}
                className={r.input}
              >
                <option value="recent">Newest first</option>
                <option value="price-asc">Price, low to high</option>
                <option value="price-desc">Price, high to low</option>
                <option value="grade">Grade code</option>
              </select>
            </div>
          </div>
          <details className={r.more} open={extra || undefined}>
            <summary>More filters</summary>
            <div className={r.moreFields}>
              <div className={r.field}>
                <label htmlFor="ref-type">Type of tea</label>
                <select
                  id="ref-type"
                  name="rtype"
                  defaultValue={state.get('rtype') ?? ''}
                  className={r.input}
                >
                  <option value="">All tea types</option>
                  {data.summary.teaTypes.map((type) => (
                    <option key={type.id} value={type.slug}>
                      {type.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className={r.field}>
                <label htmlFor="ref-source">Source</label>
                <select
                  id="ref-source"
                  name="rsource"
                  defaultValue={state.get('rsource') ?? ''}
                  className={r.input}
                >
                  <option value="">All sources</option>
                  {data.summary.sources.map((source) => (
                    <option key={source.url} value={source.name}>
                      {source.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className={r.field}>
                <label htmlFor="ref-min">Lowest ₹/kg</label>
                <input
                  id="ref-min"
                  name="rmin"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={500000}
                  step={1}
                  defaultValue={state.get('rmin') ?? ''}
                  className={r.input}
                />
              </div>
              <div className={r.field}>
                <label htmlFor="ref-max">Highest ₹/kg</label>
                <input
                  id="ref-max"
                  name="rmax"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={500000}
                  step={1}
                  defaultValue={state.get('rmax') ?? ''}
                  className={r.input}
                />
              </div>
            </div>
          </details>
          <fieldset className={r.period}>
            <legend>Validity</legend>
            <label>
              <input
                type="radio"
                name="rperiod"
                value="current"
                defaultChecked={!past}
              />{' '}
              Valid today
            </label>
            <label>
              <input
                type="radio"
                name="rperiod"
                value="past"
                defaultChecked={past}
              />{' '}
              Expired
            </label>
          </fieldset>
          <div className={r.actions}>
            <button type="submit" className={r.btn}>
              Update board
            </button>
            {(filtered || past || state.has('rsort')) && (
              <Link href={resetHref} className={r.btnQuiet}>
                Reset
              </Link>
            )}
          </div>
        </form>
      )}

      {result.error === 'invalid' && (
        <div className={r.empty} role="alert">
          <h3>Check the price range</h3>
          <p>The lowest price must not be higher than the highest price.</p>
          <Link href={resetHref} className={r.btnQuiet}>
            Reset the board
          </Link>
        </div>
      )}
      {result.error === 'unavailable' && (
        <div className={r.empty} role="alert">
          <h3>Reference prices could not be loaded</h3>
          <p>Supplier quotes below are unaffected. Try again in a moment.</p>
        </div>
      )}

      {data && (
        <>
          {(data.summary.total > 0 || filtered) && (
            <p role="status" className={r.status}>
              <strong>{data.total}</strong>{' '}
              {past
                ? data.total === 1
                  ? 'expired reference'
                  : 'expired references'
                : data.total === 1
                  ? 'reference valid today'
                  : 'references valid today'}
              {filtered ? ' for these filters' : ''}
            </p>
          )}
          {data.items.length > 0 ? (
            <ReferenceTable items={data.items} />
          ) : (
            <div className={r.empty}>
              <h3>
                {filtered
                  ? 'No references match these filters'
                  : past
                    ? 'No expired references yet'
                    : 'No reference prices are valid today'}
              </h3>
              <p>
                {filtered
                  ? 'Try a broader search or reset the board.'
                  : past
                    ? 'Entries move here when their validity ends.'
                    : 'New prices are added when a source publishes them. Earlier entries stay available, marked as expired.'}
              </p>
              {filtered ? (
                <Link href={resetHref} className={r.btnQuiet}>
                  Reset the board
                </Link>
              ) : !past ? (
                <Link href={pastHref} className={r.btnQuiet}>
                  See expired references
                </Link>
              ) : null}
            </div>
          )}
          {(data.pages > 1 || data.page > 1) && (
            <nav aria-label="Reference pages" className={r.pager}>
              {data.page > 1 ? (
                <Link
                  href={boardHref(state, keep, {
                    rpage: data.page > 2 ? String(data.page - 1) : null,
                  })}
                  className={r.btnQuiet}
                >
                  <ArrowLeft size={16} aria-hidden="true" /> Page{' '}
                  {data.page - 1}
                </Link>
              ) : (
                <span />
              )}
              <span className={r.num}>
                Page {data.page} of {Math.max(data.pages, 1)}
              </span>
              {data.page < data.pages ? (
                <Link
                  href={boardHref(state, keep, {
                    rpage: String(data.page + 1),
                  })}
                  className={r.btnQuiet}
                >
                  Page {data.page + 1}{' '}
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
              ) : (
                <span />
              )}
            </nav>
          )}
          {!past && data.summary.total > 0 && (
            <p className={r.status}>
              <Link href={pastHref} className={r.textLink}>
                See expired references
              </Link>
            </p>
          )}
        </>
      )}
    </section>
  );
}
