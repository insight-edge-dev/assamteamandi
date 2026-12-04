'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import h from './pilot-home.module.css';

export type RegisterRow = {
  id: string;
  slug: string;
  name: string;
  district: string;
  city: string;
  roles: string[];
  methods: string[];
  teas: number;
  verified: boolean;
  demo: boolean;
  mark: string | null;
  initials: string;
};

/**
 * Supplier register with a district filter. Every row is rendered on the
 * server, so the full list reads without JavaScript; the filter only narrows
 * it, and the new count is announced.
 */
export function SupplierRegister({
  rows,
  districts,
}: {
  rows: RegisterRow[];
  districts: string[];
}) {
  const [district, setDistrict] = useState<string | null>(null);
  const shown = district ? rows.filter((r) => r.district === district) : rows;
  return (
    <div className={h.register}>
      <div className={h.chips} role="group" aria-label="Filter by district">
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
      <p className="sr-only" aria-live="polite">
        {shown.length} {shown.length === 1 ? 'supplier' : 'suppliers'} shown
      </p>
      <ul className={h.registerList} key={district ?? 'all'}>
        {shown.map((r, i) => (
          <li key={r.id} style={{ ['--i' as string]: i }}>
            <Link href={`/companies/${r.slug}`} className={h.registerRow}>
              <span className={h.registerMark} aria-hidden="true">
                {r.mark ? (
                  <Image
                    src={r.mark}
                    alt=""
                    width={48}
                    height={48}
                    unoptimized
                  />
                ) : (
                  r.initials
                )}
              </span>
              <span className={h.registerText}>
                <span className={h.registerName}>{r.name}</span>
                <span className={h.registerMeta}>
                  {r.city && r.city !== r.district ? `${r.city}, ` : ''}
                  {r.district} · {r.roles.join(', ')}
                </span>
              </span>
              <span className={h.registerFacts}>
                <span>{r.methods.join(' · ') || 'Processing not listed'}</span>
                <span>
                  {r.teas} {r.teas === 1 ? 'tea' : 'teas'}
                </span>
                {r.demo && <span className={h.demoTag}>Demo</span>}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {shown.length === 0 && (
        <p className={h.styleEmpty}>No supplier is listed in that district.</p>
      )}
    </div>
  );
}
