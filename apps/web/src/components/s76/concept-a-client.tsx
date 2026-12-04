'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRef, useState } from 'react';
import a from './concept-a.module.css';

type Supplier = {
  id: string;
  slug: string;
  name: string;
  district: string;
  city: string;
  roles: string;
  processing: string;
  teas: number;
  demo: boolean;
};

/**
 * Supplier "credits": large names set like a film's credits, filtered by
 * district. Every row is rendered on the server, so the full list reads
 * without JavaScript; the filter only narrows it.
 */
export function SupplierCredits({
  suppliers,
  districts,
}: {
  suppliers: Supplier[];
  districts: string[];
}) {
  const [district, setDistrict] = useState<string | null>(null);
  const shown = district
    ? suppliers.filter((s) => s.district === district)
    : suppliers;
  return (
    <div className={a.credits}>
      <div className={a.chips} role="group" aria-label="Filter by district">
        {[null, ...districts].map((d) => (
          <button
            key={d ?? 'all'}
            type="button"
            aria-pressed={district === d}
            onClick={() => setDistrict(d)}
          >
            {d ?? 'All districts'}
          </button>
        ))}
      </div>
      <p className={a.srOnly} aria-live="polite">
        {shown.length} suppliers shown
      </p>
      <ol className={a.creditList}>
        {shown.map((s) => (
          <li key={s.id}>
            <Link href={`/companies/${s.slug}`} className={a.credit}>
              <span className={a.creditName}>{s.name}</span>
              <span className={a.creditMeta}>
                <span>{s.city ? `${s.city}, ${s.district}` : s.district}</span>
                <span>{s.roles}</span>
                <span>{s.processing || 'Processing not listed'}</span>
                <span>
                  {s.teas} {s.teas === 1 ? 'tea' : 'teas'}
                </span>
                {s.demo && <span className={a.demo}>Demo · fictional</span>}
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </div>
  );
}

type RailTea = {
  id: string;
  href: string;
  title: string;
  supplier: string;
  place: string;
  grade: string;
  style: string;
  photo: string;
  w: number;
  h: number;
};

/** A swipeable tea rail; the buttons only scroll, the list is native. */
export function TeaRail({ teas, note }: { teas: RailTea[]; note: string }) {
  const rail = useRef<HTMLOListElement>(null);
  const move = (dir: number) =>
    rail.current?.scrollBy({
      left: dir * rail.current.clientWidth * 0.8,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'auto'
        : 'smooth',
    });
  return (
    <div className={a.railWrap}>
      <div className={a.railButtons}>
        <button
          type="button"
          onClick={() => move(-1)}
          aria-label="Previous teas"
        >
          ←
        </button>
        <button type="button" onClick={() => move(1)} aria-label="Next teas">
          →
        </button>
      </div>
      <ol
        className={a.rail}
        ref={rail}
        tabIndex={0}
        aria-label="Teas from listed suppliers"
      >
        {teas.map((t) => (
          <li key={t.id}>
            <Link href={t.href} className={a.cup}>
              <span className={a.cupPhoto}>
                <Image
                  src={t.photo}
                  alt=""
                  width={t.w}
                  height={t.h}
                  sizes="(min-width: 48rem) 20rem, 78vw"
                  quality={70}
                />
                <span className={a.cupNote}>{note}</span>
              </span>
              <span className={a.cupGrade}>{t.grade}</span>
              <span className={a.cupTitle}>{t.title}</span>
              <span className={a.cupMeta}>
                {t.supplier} · {t.place}
              </span>
              <span className={a.cupMeta}>{t.style}</span>
            </Link>
          </li>
        ))}
      </ol>
    </div>
  );
}
