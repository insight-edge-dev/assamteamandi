import Link from 'next/link';
import { ArrowRight, ArrowSquareOut } from '@phosphor-icons/react/ssr';
import type { ReferenceRate, ReferenceRatePage } from '../../lib/api';
import r from './rates.module.css';

/*
 * External wholesale reference prices. Every value shown here comes from the
 * public API (persisted, admin-published records). These are dated
 * observations of a named third-party source: never a listed supplier's quote,
 * an auction average or stock held by Assam Tea Mandi.
 */

const inrFormat = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});
export const inr = (value: string | null) =>
  value === null ? '—' : inrFormat.format(Number(value));

export function dayLabel(value: string, year = false) {
  return new Date(`${value}T00:00:00Z`).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    ...(year && { year: 'numeric' }),
    timeZone: 'UTC',
  });
}

export function validityLabel(from: string, until: string) {
  const sameYear = from.slice(0, 4) === until.slice(0, 4);
  return `${dayLabel(from, !sameYear)} – ${dayLabel(until, true)}`;
}

const kgFormat = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 3 });

function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/** Source attribution for the current set of references. */
export function SourceStrip({ data }: { data: ReferenceRatePage }) {
  const { summary } = data;
  if (!summary.sources.length) return null;
  return (
    <aside className={r.sourceStrip} aria-label="Source and dates">
      <div className={r.sourceKicker}>
        {data.period === 'current'
          ? 'External reference'
          : 'Past external references'}
      </div>
      <ul className={r.sourceList}>
        {summary.sources.map((source) => (
          <li key={source.url}>
            <a
              href={source.url}
              rel="noopener noreferrer nofollow"
              target="_blank"
              className={r.sourceLink}
            >
              {source.name}
              <span className={r.sourceHost}>{hostOf(source.url)}</span>
              <ArrowSquareOut size={14} aria-hidden="true" />
              <span className="sr-only"> (opens the source in a new tab)</span>
            </a>
          </li>
        ))}
      </ul>
      <p className={r.sourceNote}>
        Prices a third-party seller published for its own lots, recorded as
        dated references. They are not quotes from suppliers listed on Assam Tea
        Mandi, not auction averages, and not stock available here.
      </p>
    </aside>
  );
}

function Details({ rate }: { rate: ReferenceRate }) {
  return (
    <details className={r.details}>
      <summary>
        Details
        <span className="sr-only">
          {' '}
          for {rate.gradeCode}
          {rate.lotCode ? ` lot ${rate.lotCode}` : ''}
        </span>
      </summary>
      <dl className={r.detailList}>
        <div>
          <dt>Observed</dt>
          <dd>{dayLabel(rate.observedOn, true)}</dd>
        </div>
        {rate.teaType && (
          <div>
            <dt>Tea type</dt>
            <dd>{rate.teaType.name}</dd>
          </div>
        )}
        {rate.qualityNote && (
          <div>
            <dt>Seller&rsquo;s description</dt>
            <dd>{rate.qualityNote}</dd>
          </div>
        )}
        {rate.editorialNote && (
          <div>
            <dt>Note</dt>
            <dd>{rate.editorialNote}</dd>
          </div>
        )}
        <div>
          <dt>Source</dt>
          <dd>
            <a
              href={rate.sourceUrl}
              rel="noopener noreferrer nofollow"
              target="_blank"
            >
              {hostOf(rate.sourceUrl)}
            </a>
          </dd>
        </div>
      </dl>
    </details>
  );
}

/**
 * The rate table. A real <table> on laptops; below 64rem each row
 * reflows into a compact record so the page never scrolls sideways.
 */
export function ReferenceTable({ items }: { items: ReferenceRate[] }) {
  const quantity = items.some((rate) => rate.quantityKg !== null);
  return (
    <div className={r.tableWrap}>
      <table className={r.table}>
        <caption className="sr-only">
          External wholesale reference prices in rupees per kilogram
        </caption>
        <thead>
          <tr>
            <th scope="col">Grade</th>
            <th scope="col">Lot / reference</th>
            <th scope="col">Source</th>
            <th scope="col" className={r.right}>
              Price/kg
            </th>
            {quantity && (
              <th scope="col" className={r.right}>
                Quantity
              </th>
            )}
            <th scope="col">Date / validity</th>
            <th scope="col">
              <span className="sr-only">Details</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((rate) => (
            <tr key={rate.id} data-current={rate.current || undefined}>
              <th scope="row" className={r.gradeCell}>
                <span className={r.gradeCode}>{rate.gradeCode}</span>
                {rate.gradeName && (
                  <span className={r.gradeName}>{rate.gradeName}</span>
                )}
              </th>
              <td className={r.lotCell} data-label="Lot">
                {rate.lotCode ?? <span className={r.dim}>—</span>}
              </td>
              <td className={r.sourceCell} data-label="Source">
                {rate.sourceName}
              </td>
              <td className={r.priceCell}>
                <span className={r.price}>{inr(rate.priceInrPerKg)}</span>
                <span className={r.unit}>/kg</span>
              </td>
              {quantity && (
                <td className={r.qtyCell} data-label="Listed by source">
                  {rate.quantityKg !== null ? (
                    <>
                      {kgFormat.format(Number(rate.quantityKg))}
                      <span className={r.unit}> kg</span>
                    </>
                  ) : (
                    <span className={r.dim}>—</span>
                  )}
                </td>
              )}
              <td className={r.dateCell}>
                <span
                  className={r.state}
                  data-current={rate.current || undefined}
                >
                  {rate.current ? 'Valid' : 'Expired'}
                </span>{' '}
                <span className={r.num}>
                  {validityLabel(rate.validFrom, rate.validUntil)}
                </span>
              </td>
              <td className={r.detailCell}>
                <Details rate={rate} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Concise reading notes for the board. */
export function RateExplainer() {
  const notes = [
    {
      title: 'Per-kilogram rate',
      text: 'The asking price for one kilogram of made tea in that lot, before tax, freight and packing, which buyers agree separately.',
    },
    {
      title: 'Why grades differ',
      text: 'Grade describes leaf size and form. Within a grade, garden, season and the individual lot move the price more than the grade name.',
    },
    {
      title: 'Reference or quote',
      text: 'A reference records what a named source published on a date. A supplier quote is an offer from a business listed here, made to you.',
    },
    {
      title: 'Talking to a supplier',
      text: 'Open a listed supplier’s profile and sign in to see their contact options. Prices, samples and terms are agreed directly.',
    },
  ];
  return (
    <section className={r.explainer} aria-labelledby="rate-notes">
      <h2 id="rate-notes" className={r.h2}>
        Reading these rates
      </h2>
      <ol className={r.notes}>
        {notes.map((note, i) => (
          <li key={note.title}>
            <span className={r.noteNum} aria-hidden="true">
              {String(i + 1).padStart(2, '0')}
            </span>
            <h3>{note.title}</h3>
            <p>{note.text}</p>
          </li>
        ))}
      </ol>
      <Link href="/companies" className={r.textLink}>
        Browse listed suppliers <ArrowRight size={16} aria-hidden="true" />
      </Link>
    </section>
  );
}

/** "2–8 Dec 2026", "28 Nov – 4 Dec 2026" or "29 Dec 2026 – 4 Jan 2027". */
export function shortRange(from: string, until: string) {
  const [fy, fm] = from.split('-');
  const [uy, um] = until.split('-');
  if (fy === uy && fm === um)
    return `${Number(from.slice(8))}–${dayLabel(until, true)}`;
  return validityLabel(from, until);
}

/**
 * Homepage rate board, directly below the hero: at most ten currently valid
 * references from the API, never padded, with the range of those rows.
 */
export function HomeRates({ data }: { data: ReferenceRatePage | null }) {
  const items = data?.items.filter((rate) => rate.current).slice(0, 10) ?? [];
  const prices = items.map((rate) => Number(rate.priceInrPerKg));
  const low = prices.length ? Math.min(...prices) : null;
  const high = prices.length ? Math.max(...prices) : null;
  const sources = [...new Map(items.map((i) => [i.sourceUrl, i])).values()];
  const from = items.reduce<string | null>(
    (min, i) => (!min || i.validFrom < min ? i.validFrom : min),
    null,
  );
  const until = items.reduce<string | null>(
    (max, i) => (!max || i.validUntil > max ? i.validUntil : max),
    null,
  );
  return (
    <section className={r.home} aria-labelledby="home-rates-title">
      <div className={r.homeInner}>
        <header className={r.homeHead}>
          <p className={r.eyebrow}>Rate board · External reference</p>
          <h2 id="home-rates-title" className={r.homeTitle}>
            Assam Tea Wholesale Rates
          </h2>
          <p className={r.homeLede}>
            Published tea price references, by grade.
          </p>
          {items.length > 0 && from && until && (
            <p className={r.homeMeta}>
              {sources.length === 1 ? (
                <a
                  href={sources[0]!.sourceUrl}
                  rel="noopener noreferrer nofollow"
                  target="_blank"
                >
                  {sources[0]!.sourceName}
                  <span className="sr-only">
                    {' '}
                    (opens the source in a new tab)
                  </span>
                </a>
              ) : (
                <span>{sources.length} sources</span>
              )}
              <span aria-hidden="true"> · </span>
              <span className={r.num}>{shortRange(from, until)}</span>
            </p>
          )}
        </header>

        {items.length > 0 && low !== null && high !== null && (
          <aside className={r.homeRange} aria-label="Price range">
            <p className={r.homeRangeLabel}>
              Price range · {items.length}{' '}
              {items.length === 1 ? 'grade' : 'grades'}
            </p>
            <p className={r.homeRangeValue}>
              <span>{inr(String(low))}</span>
              <span className={r.homeRangeDash} aria-hidden="true">
                –
              </span>
              <span className="sr-only"> to </span>
              <span>{inr(String(high))}</span>
              <span className={r.unit}>/kg</span>
            </p>
          </aside>
        )}

        {items.length > 0 ? (
          <ol className={r.homeList} aria-label="Reference prices">
            {items.map((rate) => (
              <li key={rate.id}>
                <Link
                  href={`/rates?rgrade=${encodeURIComponent(rate.gradeCode)}#reference`}
                  className={r.homeRow}
                  prefetch={false}
                >
                  <span className={r.homeChip}>{rate.gradeCode}</span>
                  <span className={r.homeLot}>
                    <span>
                      {rate.lotCode ? (
                        <>
                          <span className={r.homeLotLabel}>Lot</span>{' '}
                          {rate.lotCode}
                        </>
                      ) : (
                        rate.sourceName
                      )}
                    </span>
                    {rate.gradeName && (
                      <span className={r.homeGradeName}>{rate.gradeName}</span>
                    )}
                  </span>
                  <span className={r.homePrice}>
                    {inr(rate.priceInrPerKg)}
                    <span className={r.unit}>/kg</span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        ) : (
          <p className={r.homeEmpty}>
            {data
              ? 'No market reference prices are current today. Published references appear here with their source and validity dates; the rate board keeps expired ones clearly marked.'
              : 'Reference prices are not available right now.'}
          </p>
        )}

        <div className={r.homeFoot}>
          {items.length > 0 && (
            <p className={r.homeNote}>
              Asking prices published by a third party, not quotes from
              suppliers listed on Assam Tea Mandi.
            </p>
          )}
          <Link href="/rates" className={r.homeCta}>
            View All Wholesale Rates <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
