'use client';

import Link from 'next/link';
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import s from './studio-proto.module.css';

export type ProtoTea = {
  id: string;
  title: string;
  href: string;
  grade: string;
  method: string;
  type: string;
  origin: string;
  excerpt: string;
  status: Status;
  feedback: string | null;
};

export type Status = 'published' | 'review' | 'changes' | 'draft';

const STATUS: Record<Status, { label: string; hint: string }> = {
  published: { label: 'Published', hint: 'Visible on the Marketplace' },
  review: { label: 'In review', hint: 'Waiting for an administrator' },
  changes: { label: 'Changes requested', hint: 'Reviewer left a note' },
  draft: { label: 'Draft', hint: 'Private to your team' },
};

const SECTIONS = [
  ['overview', 'Overview'],
  ['teas', 'Tea catalog'],
  ['profile', 'Company profile'],
  ['contact', 'Contact settings'],
] as const;
type Section = (typeof SECTIONS)[number][0];
const SHORT: Record<Section, string> = {
  overview: 'Overview',
  teas: 'Teas',
  profile: 'Profile',
  contact: 'Contact',
};

type Props = {
  company: { name: string; slug: string; place: string; demo: boolean } | null;
  teas: ProtoTea[];
  state: 'ok' | 'empty' | 'error';
};

/**
 * Manufacturer Studio dashboard prototype. Teas are the company's real demo
 * listings; review states and reviewer notes are synthetic and labelled. No
 * action here writes anything.
 */
export function StudioProto({ company, teas, state }: Props) {
  const [section, setSection] = useState<Section>('overview');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<Status | 'all'>('all');
  const [openId, setOpenId] = useState<string | null>(null);
  const filterRef = useRef<HTMLInputElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);

  const list = useMemo(() => (state === 'empty' ? [] : teas), [state, teas]);
  const counts = useMemo(() => {
    const c: Record<Status, number> = {
      published: 0,
      review: 0,
      changes: 0,
      draft: 0,
    };
    for (const t of list) c[t.status] += 1;
    return c;
  }, [list]);
  const shown = list.filter(
    (t) =>
      (status === 'all' || t.status === status) &&
      `${t.title} ${t.grade} ${t.method}`
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const open = list.find((t) => t.id === openId) ?? null;
  const attention = list.filter((t) => t.status === 'changes');

  const go = useCallback((next: Section) => {
    setSection(next);
    setOpenId(null);
    requestAnimationFrame(() => headingRef.current?.focus());
  }, []);

  const close = useCallback(() => {
    setOpenId(null);
    requestAnimationFrame(() => returnFocus.current?.focus());
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      const typing =
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT';
      if (event.key === '/' && !typing) {
        event.preventDefault();
        if (section !== 'teas') setSection('teas');
        requestAnimationFrame(() => filterRef.current?.focus());
      } else if (event.key === 'Escape' && openId) {
        close();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [section, openId, close]);

  const openTea = (id: string, from: HTMLElement) => {
    returnFocus.current = from;
    setOpenId(id);
  };

  const title = SECTIONS.find(([id]) => id === section)![1];

  return (
    <div className={s.shell}>
      <a href="#studio-main" className={s.skip}>
        Skip to content
      </a>
      <aside className={s.side} aria-label="Studio">
        <Link href="/design-lab/s76" className={s.brand}>
          {/* eslint-disable-next-line @next/next/no-img-element -- official logo, unmodified */}
          <img
            src="/brand/assam-tea-mandi/reverse.png"
            alt="Assam Tea Mandi"
            width={404}
            height={214}
          />
          <span>Manufacturer Studio</span>
        </Link>
        <nav aria-label="Studio sections" className={s.sideNav}>
          {SECTIONS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-current={section === id ? 'page' : undefined}
              onClick={() => go(id)}
            >
              {label}
              {id === 'teas' && list.length > 0 && (
                <span className={s.navCount}>{list.length}</span>
              )}
              {id === 'overview' && attention.length > 0 && (
                <span className={s.navFlag}>
                  {attention.length}
                  <span className={s.srOnly}> need attention</span>
                </span>
              )}
            </button>
          ))}
        </nav>
        <p className={s.sideNote}>
          Prototype · synthetic review states · nothing is saved
        </p>
      </aside>

      <div className={s.frame}>
        <header className={s.top}>
          <div className={s.company}>
            <span className={s.companyName}>
              {company?.name ?? 'Your company'}
            </span>
            {company && (
              <span className={s.companyMeta}>
                {company.place}
                {company.demo ? ' · Demo supplier, fictional' : ''}
              </span>
            )}
          </div>
          <div className={s.topActions}>
            <kbd className={s.kbd} aria-hidden="true">
              /
            </kbd>
            <span className={s.kbdHint}>to search teas</span>
            {company && (
              <Link
                href={`/companies/${company.slug}`}
                className={s.ghost}
                prefetch={false}
              >
                View public profile
              </Link>
            )}
          </div>
        </header>

        <div id="studio-main" className={s.main} tabIndex={-1}>
          <div className={s.pageHead}>
            <h1 ref={headingRef} tabIndex={-1}>
              {title}
            </h1>
            {state === 'ok' && section === 'teas' && (
              <button type="button" className={s.primary} disabled>
                Add tea
                <span className={s.srOnly}> (disabled in prototype)</span>
              </button>
            )}
          </div>

          {state === 'error' ? (
            <ErrorPanel />
          ) : section === 'overview' ? (
            <Overview
              counts={counts}
              total={list.length}
              attention={attention}
              onOpen={(id, el) => {
                setSection('teas');
                openTea(id, el);
              }}
              onTeas={() => go('teas')}
            />
          ) : section === 'teas' ? (
            <Catalog
              list={list}
              shown={shown}
              counts={counts}
              query={query}
              setQuery={setQuery}
              status={status}
              setStatus={setStatus}
              filterRef={filterRef}
              onOpen={openTea}
              openId={openId}
            />
          ) : section === 'profile' ? (
            <Profile company={company} />
          ) : (
            <Contact />
          )}
        </div>
      </div>

      {open && <Detail tea={open} onClose={close} />}

      <nav className={s.tabbar} aria-label="Studio sections">
        {SECTIONS.map(([id]) => (
          <button
            key={id}
            type="button"
            aria-current={section === id ? 'page' : undefined}
            onClick={() => go(id)}
          >
            {SHORT[id]}
          </button>
        ))}
      </nav>
    </div>
  );
}

function StatusTag({ status }: { status: Status }) {
  return (
    <span className={s.tag} data-status={status}>
      {STATUS[status].label}
    </span>
  );
}

function Overview({
  counts,
  total,
  attention,
  onOpen,
  onTeas,
}: {
  counts: Record<Status, number>;
  total: number;
  attention: ProtoTea[];
  onOpen: (id: string, el: HTMLElement) => void;
  onTeas: () => void;
}) {
  return (
    <div className={s.overview}>
      <section className={s.module} aria-labelledby="ov-listing">
        <h2 id="ov-listing">Listing</h2>
        <dl className={s.states}>
          <div>
            <dt>Public profile</dt>
            <dd>
              <StatusTag status="published" />
            </dd>
          </div>
          <div>
            <dt>Business verification</dt>
            <dd>
              <span className={s.tag} data-status="draft">
                Not submitted
              </span>
            </dd>
          </div>
        </dl>
        <p className={s.muted}>
          Approval and verification are separate. A published profile is not a
          verified business until evidence is reviewed.
        </p>
      </section>

      <section className={s.module} aria-labelledby="ov-catalog">
        <h2 id="ov-catalog">Catalog</h2>
        {total === 0 ? (
          <div className={s.empty}>
            <p className={s.emptyTitle}>No teas yet</p>
            <p>
              Add your first tea with its grade and processing method. It stays
              a private draft until you submit it for review.
            </p>
          </div>
        ) : (
          <>
            <ul className={s.bars} aria-label="Teas by review state">
              {(Object.keys(STATUS) as Status[]).map((k) => (
                <li key={k}>
                  <span className={s.barLabel}>{STATUS[k].label}</span>
                  <span className={s.barTrack} aria-hidden="true">
                    <span
                      className={s.barFill}
                      data-status={k}
                      style={{ transform: `scaleX(${counts[k] / total})` }}
                    />
                  </span>
                  <span className={s.barNum}>{counts[k]}</span>
                </li>
              ))}
            </ul>
            <button type="button" className={s.link} onClick={onTeas}>
              Open the tea catalog
            </button>
          </>
        )}
      </section>

      <section
        className={`${s.module} ${s.wide}`}
        aria-labelledby="ov-attention"
      >
        <h2 id="ov-attention">Needs your attention</h2>
        {attention.length === 0 ? (
          <div className={s.empty}>
            <p className={s.emptyTitle}>Nothing waiting on you</p>
            <p>Reviewer notes appear here when a change is requested.</p>
          </div>
        ) : (
          <ul className={s.feed}>
            {attention.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  onClick={(e) => onOpen(t.id, e.currentTarget)}
                >
                  <span className={s.feedTitle}>{t.title}</span>
                  <span className={s.feedNote}>“{t.feedback}”</span>
                  <span className={s.synthetic}>Synthetic reviewer note</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={s.module} aria-labelledby="ov-clicks">
        <h2 id="ov-clicks">Contact button clicks</h2>
        <div className={s.empty}>
          <p className={s.emptyTitle}>No tracked clicks in this demo</p>
          <p>
            When buyers use your contact buttons, click counts appear here.
            Clicks are not messages or sales, and buyers’ phone and email stay
            private.
          </p>
        </div>
      </section>
    </div>
  );
}

function Catalog({
  list,
  shown,
  counts,
  query,
  setQuery,
  status,
  setStatus,
  filterRef,
  onOpen,
  openId,
}: {
  list: ProtoTea[];
  shown: ProtoTea[];
  counts: Record<Status, number>;
  query: string;
  setQuery: (v: string) => void;
  status: Status | 'all';
  setStatus: (v: Status | 'all') => void;
  filterRef: React.RefObject<HTMLInputElement | null>;
  onOpen: (id: string, el: HTMLElement) => void;
  openId: string | null;
}) {
  const filterId = useId();
  if (list.length === 0)
    return (
      <div className={`${s.empty} ${s.emptyLarge}`}>
        <p className={s.emptyTitle}>Your catalog is empty</p>
        <p>
          Teas you add start as private drafts. Submit one for review when its
          grade, processing and photos are ready; an administrator publishes it.
        </p>
        <button type="button" className={s.primary} disabled>
          Add your first tea
          <span className={s.srOnly}> (disabled in prototype)</span>
        </button>
      </div>
    );
  return (
    <div>
      <p className={s.notice}>
        Teas are this demo supplier’s real listings. Review states are synthetic
        for this prototype; in the demo database every listed tea is published.
      </p>
      <div className={s.filters}>
        <label htmlFor={filterId} className={s.srOnly}>
          Filter teas
        </label>
        <input
          ref={filterRef}
          id={filterId}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter by name, grade or method"
          autoComplete="off"
        />
        <div className={s.statusFilter} role="group" aria-label="Review state">
          {(['all', ...Object.keys(STATUS)] as (Status | 'all')[]).map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={status === k}
              onClick={() => setStatus(k)}
            >
              {k === 'all' ? 'All' : STATUS[k].label}
              <span className={s.filterNum}>
                {k === 'all' ? list.length : counts[k]}
              </span>
            </button>
          ))}
        </div>
      </div>
      <p className={s.srOnly} aria-live="polite">
        {shown.length} of {list.length} teas shown
      </p>
      {shown.length === 0 ? (
        <div className={s.empty}>
          <p className={s.emptyTitle}>No teas match</p>
          <p>Clear the filter or choose another review state.</p>
          <button
            type="button"
            className={s.link}
            onClick={() => {
              setQuery('');
              setStatus('all');
            }}
          >
            Clear filters
          </button>
        </div>
      ) : (
        <ul className={s.rows}>
          <li className={s.rowHead} aria-hidden="true">
            <span>Tea</span>
            <span>Grade</span>
            <span>Method</span>
            <span>State</span>
          </li>
          {shown.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                className={s.row}
                aria-expanded={openId === t.id}
                onClick={(e) => onOpen(t.id, e.currentTarget)}
              >
                <span className={s.rowTitle}>{t.title}</span>
                <span className={s.rowCell}>{t.grade}</span>
                <span className={s.rowCell}>{t.method || '—'}</span>
                <span>
                  <StatusTag status={t.status} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Detail({ tea, onClose }: { tea: ProtoTea; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, [tea.id]);
  const steps: Status[] = ['draft', 'review', 'published'];
  const reached = tea.status === 'changes' ? 1 : steps.indexOf(tea.status);
  return (
    <div className={s.scrim} onClick={onClose}>
      <div
        ref={ref}
        className={s.detail}
        role="dialog"
        aria-modal="true"
        aria-labelledby="detail-title"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key !== 'Tab') return;
          const nodes = ref.current?.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled])',
          );
          if (!nodes?.length) return;
          const first = nodes[0]!;
          const last = nodes[nodes.length - 1]!;
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }}
      >
        <div className={s.detailHead}>
          <StatusTag status={tea.status} />
          <button type="button" className={s.close} onClick={onClose}>
            Close<span className={s.srOnly}> details</span>
          </button>
        </div>
        <h2 id="detail-title" className={s.detailTitle}>
          {tea.title}
        </h2>
        <p className={s.muted}>{STATUS[tea.status].hint}</p>

        <ol className={s.track} aria-label="Review progress">
          {steps.map((k, i) => (
            <li
              key={k}
              data-done={i <= reached || undefined}
              data-warn={(tea.status === 'changes' && i === 1) || undefined}
            >
              {tea.status === 'changes' && i === 1
                ? 'Changes requested'
                : STATUS[k].label}
            </li>
          ))}
        </ol>

        {tea.feedback && (
          <section className={s.feedback} aria-labelledby="fb-title">
            <h3 id="fb-title">Reviewer feedback</h3>
            <p>“{tea.feedback}”</p>
            <p className={s.synthetic}>Synthetic note for this prototype</p>
          </section>
        )}

        <dl className={s.specs}>
          <div>
            <dt>Grade</dt>
            <dd>{tea.grade}</dd>
          </div>
          <div>
            <dt>Processing</dt>
            <dd>{tea.method || 'Not listed'}</dd>
          </div>
          <div>
            <dt>Tea type</dt>
            <dd>{tea.type}</dd>
          </div>
          <div>
            <dt>Origin</dt>
            <dd>{tea.origin}</dd>
          </div>
        </dl>
        {tea.excerpt && <p className={s.excerpt}>{tea.excerpt}</p>}

        <div className={s.detailActions}>
          <button type="button" className={s.primary} disabled>
            {tea.status === 'changes' ? 'Edit and resubmit' : 'Edit draft'}
            <span className={s.srOnly}> (disabled in prototype)</span>
          </button>
          {tea.status === 'published' && (
            <Link href={tea.href} className={s.ghost} prefetch={false}>
              View on Marketplace
            </Link>
          )}
        </div>
        <p className={s.muted}>
          Editing a published tea creates a draft revision; the public listing
          stays unchanged until the revision is approved.
        </p>
      </div>
    </div>
  );
}

function Profile({ company }: { company: Props['company'] }) {
  const items: [string, boolean][] = [
    ['Public name and location', Boolean(company)],
    ['Business roles and processing methods', Boolean(company)],
    ['Description', Boolean(company)],
    ['Cover photograph', false],
    ['Brochure (PDF)', false],
    ['Certifications with evidence', false],
  ];
  return (
    <div className={s.overview}>
      <section className={`${s.module} ${s.wide}`} aria-labelledby="pf">
        <h2 id="pf">Profile checklist</h2>
        <ul className={s.checklist}>
          {items.map(([label, done]) => (
            <li key={label} data-done={done || undefined}>
              <span className={s.check} aria-hidden="true" />
              {label}
              <span className={s.srOnly}>
                {done ? ' — complete' : ' — not added'}
              </span>
            </li>
          ))}
        </ul>
        <p className={s.muted}>
          One standard profile template for every company. Changes to a
          published profile are reviewed before they go live. Checklist states
          for media and documents are illustrative.
        </p>
      </section>
    </div>
  );
}

function Contact() {
  const channels: [string, string][] = [
    ['WhatsApp', 'Opens your business number after the buyer signs in'],
    ['Phone', 'Shows your business number after the buyer signs in'],
    ['Email', 'Opens a pre-addressed email to your business inbox'],
  ];
  return (
    <div className={s.overview}>
      <section className={`${s.module} ${s.wide}`} aria-labelledby="ct">
        <h2 id="ct">Contact buttons</h2>
        <ul className={s.channels}>
          {channels.map(([name, note]) => (
            <li key={name}>
              <span className={s.channelName}>{name}</span>
              <span className={s.muted}>{note}</span>
              <span className={s.tag} data-status="draft">
                Not configured in demo
              </span>
            </li>
          ))}
        </ul>
        <p className={s.muted}>
          Buyers must sign in, verify and state a purpose before a channel
          opens. You never receive a buyer’s phone or email because they
          clicked.
        </p>
      </section>
    </div>
  );
}

function ErrorPanel() {
  return (
    <div className={`${s.empty} ${s.emptyLarge} ${s.error}`} role="alert">
      <p className={s.emptyTitle}>Studio couldn’t reach the server</p>
      <p>
        Your catalog wasn’t loaded, so nothing is shown rather than a stale
        copy. Nothing you saved earlier has been changed.
      </p>
      <p className={s.errorActions}>
        <a href="?">Try again</a>
        <Link href="/design-lab/s76">Back to prototypes</Link>
      </p>
    </div>
  );
}
