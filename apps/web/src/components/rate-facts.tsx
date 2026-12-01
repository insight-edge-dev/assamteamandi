import Link from 'next/link';
import type { ReactNode } from 'react';
import { CalendarCheck } from '@phosphor-icons/react/ssr';
import type { WholesaleRate } from '../lib/api';
import { dt } from './ds/detail';
import ds from './ds/ds.module.css';

const indiaDate = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  dateStyle: 'medium',
});

/** Supplier-declared price. A missing price is shown as a request, never as zero. */
export function RatePrice({
  rate,
  hero = false,
}: {
  rate: WholesaleRate;
  hero?: boolean;
}) {
  return (
    <p className={hero ? dt.priceHero : dt.price}>
      {rate.priceInrPerKg === null ? (
        <span className={dt.priceValue} data-request>
          Request price
        </span>
      ) : (
        <>
          <span className={dt.priceValue}>₹{rate.priceInrPerKg}</span>{' '}
          <span className={dt.priceUnit}>per kg</span>
        </>
      )}
    </p>
  );
}

export function RateFacts({ rate }: { rate: WholesaleRate }) {
  const facts: [string, ReactNode][] = [
    [
      'Minimum quantity',
      `${rate.minimumQuantity} ${rate.minimumUnit === 'KG' ? 'kg' : 'tonne'}`,
    ],
    [
      'Tea type and grade',
      `${rate.teaType.name}${rate.grade ? ` · ${rate.grade.name}` : ''}`,
    ],
    [
      rate.product ? 'Tea origin' : 'Supplier region',
      rate.product?.origin.name ?? rate.supplier.region.name,
    ],
    [
      'Valid through',
      <time key="valid" dateTime={rate.validUntil}>
        {indiaDate.format(new Date(rate.validUntil))}
      </time>,
    ],
    [
      'Last confirmed',
      <time key="confirmed" dateTime={rate.lastConfirmedAt}>
        {indiaDate.format(new Date(rate.lastConfirmedAt))}
      </time>,
    ],
  ];
  return (
    <dl className={dt.quoteFacts}>
      {facts.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Published-rate status: every rate shown is a current, supplier-declared quote. */
export function RateStatus() {
  return (
    <span className={ds.badge} data-tone="verified">
      <CalendarCheck weight="fill" aria-hidden="true" />
      Current published rate
    </span>
  );
}

export function RateQuote({ rate }: { rate: WholesaleRate }) {
  return (
    <article className={dt.quote}>
      <div className={dt.quoteHead}>
        <div className={dt.badges}>
          <RateStatus />
        </div>
        <h2>
          <Link href={`/rates/${rate.id}`}>{rate.title}</Link>
        </h2>
        <p className={dt.meta}>
          {rate.supplier.publicName} · {rate.supplier.region.name}
        </p>
      </div>
      <RatePrice rate={rate} />
      <RateFacts rate={rate} />
      <div className={dt.quoteActions}>
        <Link
          href={`/companies/${rate.supplier.slug}`}
          className={`${ds.btn} ${ds.secondary}`}
        >
          View supplier
        </Link>
        <Link
          href={`/rates/${rate.id}#contact-supplier`}
          className={`${ds.btn} ${ds.primary}`}
        >
          Contact supplier
        </Link>
      </div>
    </article>
  );
}
