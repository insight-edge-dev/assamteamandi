'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useState, type KeyboardEvent } from 'react';
import b from './concept-b.module.css';

type Maker = {
  id: string;
  slug: string;
  name: string;
  initials: string;
  place: string;
  roles: string[];
  excerpt: string;
  teas: number;
  demo: boolean;
  ground: string;
  ink: string;
  accent: string;
};

/** Supplier identities with a role filter. All rows render on the server. */
export function MakerFilter({
  makers,
  roles,
}: {
  makers: Maker[];
  roles: string[];
}) {
  const [role, setRole] = useState<string | null>(null);
  const shown = role ? makers.filter((m) => m.roles.includes(role)) : makers;
  const [lead, ...rest] = shown;
  return (
    <div>
      <div
        className={b.chips}
        role="group"
        aria-label="Filter by business role"
      >
        {[null, ...roles].map((r) => (
          <button
            key={r ?? 'all'}
            type="button"
            aria-pressed={role === r}
            onClick={() => setRole(r)}
          >
            {r ?? 'All roles'}
          </button>
        ))}
      </div>
      <p className={b.srOnly} aria-live="polite">
        {shown.length} suppliers shown
      </p>
      {lead ? (
        <div className={b.makerGrid}>
          <MakerCard maker={lead} feature />
          <ul className={b.makerList}>
            {rest.map((m) => (
              <li key={m.id}>
                <MakerCard maker={m} />
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className={b.empty}>No supplier with that role is listed yet.</p>
      )}
    </div>
  );
}

function MakerCard({ maker, feature }: { maker: Maker; feature?: boolean }) {
  return (
    <Link
      href={`/companies/${maker.slug}`}
      className={feature ? b.makerFeature : b.maker}
      style={{
        ['--m-ground' as string]: maker.ground,
        ['--m-ink' as string]: maker.ink,
        ['--m-accent' as string]: maker.accent,
      }}
    >
      <span className={b.monogram} aria-hidden="true">
        {maker.initials}
      </span>
      <span className={b.makerBody}>
        <span className={b.makerName}>{maker.name}</span>
        <span className={b.makerMeta}>
          {maker.place} · {maker.roles.join(', ')} · {maker.teas}{' '}
          {maker.teas === 1 ? 'tea' : 'teas'}
        </span>
        {feature && maker.excerpt && (
          <span className={b.makerExcerpt}>{maker.excerpt}</span>
        )}
        {maker.demo && (
          <span className={b.makerDemo}>Demo supplier · fictional</span>
        )}
      </span>
    </Link>
  );
}

type CatalogTea = {
  id: string;
  href: string;
  title: string;
  type: string;
  grade: string;
  method: string;
  supplier: string;
  place: string;
  photo: string;
  w: number;
  h: number;
};

/** Accessible tabs (arrow keys, Home/End) over the catalog preview. */
export function CatalogTabs({
  teas,
  types,
  note,
}: {
  teas: CatalogTea[];
  types: string[];
  note: string;
}) {
  const tabs = ['All', ...types];
  const [active, setActive] = useState(0);
  const shown =
    active === 0 ? teas : teas.filter((t) => t.type === tabs[active]);
  const onKey = (event: KeyboardEvent) => {
    const map: Record<string, number> = {
      ArrowRight: (active + 1) % tabs.length,
      ArrowLeft: (active - 1 + tabs.length) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    };
    if (!(event.key in map)) return;
    event.preventDefault();
    const next = map[event.key]!;
    setActive(next);
    document.getElementById(`b-tab-${next}`)?.focus();
  };
  return (
    <div>
      <div
        className={b.tabs}
        role="tablist"
        aria-label="Tea type"
        onKeyDown={onKey}
      >
        {tabs.map((t, i) => (
          <button
            key={t}
            id={`b-tab-${i}`}
            type="button"
            role="tab"
            aria-selected={active === i}
            aria-controls="b-tabpanel"
            tabIndex={active === i ? 0 : -1}
            onClick={() => setActive(i)}
          >
            {t}
          </button>
        ))}
      </div>
      <ul
        id="b-tabpanel"
        role="tabpanel"
        aria-labelledby={`b-tab-${active}`}
        className={b.shelf}
      >
        {shown.map((t) => (
          <li key={t.id}>
            <Link href={t.href} className={b.tea}>
              <span className={b.teaPhoto}>
                <Image
                  src={t.photo}
                  alt=""
                  width={t.w}
                  height={t.h}
                  sizes="(min-width: 64rem) 20vw, 72vw"
                  quality={70}
                />
              </span>
              <span className={b.teaGrade}>{t.grade}</span>
              <span className={b.teaTitle}>{t.title}</span>
              <span className={b.teaMeta}>
                {t.method ? `${t.method} · ` : ''}
                {t.supplier}
                {t.place ? `, ${t.place}` : ''}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <p className={b.note}>Images: {note.toLowerCase()}.</p>
    </div>
  );
}
