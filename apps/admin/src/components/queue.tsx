import Link from 'next/link';
import type { ReactNode } from 'react';
import {
  ArrowLeft,
  CaretLeft,
  CaretRight,
  CheckCircle,
  Circle,
  ClockCountdown,
  PencilSimpleLine,
  SealCheck,
  Tray,
  XCircle,
} from '@phosphor-icons/react/ssr';
import styles from './queue.module.css';

/** Shared review-queue building blocks. Server components only; no client state. */

type Tone =
  'pending' | 'changes' | 'approved' | 'verified' | 'blocked' | 'neutral';

const statusMap: Record<string, { label: string; tone: Tone }> = {
  DRAFT: { label: 'Draft', tone: 'neutral' },
  IN_REVIEW: { label: 'Pending review', tone: 'pending' },
  PENDING: { label: 'Pending review', tone: 'pending' },
  CHANGES_REQUESTED: { label: 'Changes requested', tone: 'changes' },
  APPROVED: { label: 'Approved', tone: 'approved' },
  PUBLISHED: { label: 'Published', tone: 'approved' },
  VERIFIED: { label: 'Verified', tone: 'verified' },
  REJECTED: { label: 'Rejected', tone: 'blocked' },
  SUSPENDED: { label: 'Suspended', tone: 'blocked' },
  REVOKED: { label: 'Revoked', tone: 'blocked' },
  WITHDRAWN: { label: 'Withdrawn', tone: 'neutral' },
  ARCHIVED: { label: 'Archived', tone: 'neutral' },
  EXPIRED: { label: 'Expired', tone: 'neutral' },
  UNVERIFIED: { label: 'Not verified', tone: 'neutral' },
  RETIRED: { label: 'Retired', tone: 'neutral' },
  MISSING: { label: 'Missing', tone: 'changes' },
  ACCEPTED: { label: 'Accepted', tone: 'approved' },
  CLEAN: { label: 'Scan clean', tone: 'approved' },
  INFECTED: { label: 'Scan failed', tone: 'blocked' },
  NOT_SCANNED: { label: 'Not scanned', tone: 'neutral' },
};

const icons = {
  pending: ClockCountdown,
  changes: PencilSimpleLine,
  approved: CheckCircle,
  verified: SealCheck,
  blocked: XCircle,
  neutral: Circle,
};

/** Readable words for an API enum value such as BUSINESS_IDENTITY. */
export function humanize(value: string | null | undefined) {
  if (!value) return '';
  const known = statusMap[value];
  if (known) return known.label;
  const words = value.toLowerCase().replaceAll('_', ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function StatusChip({
  status,
  label,
}: {
  status: string;
  label?: string;
}) {
  const entry = statusMap[status] ?? {
    label: humanize(status),
    tone: 'neutral' as Tone,
  };
  const Icon = icons[entry.tone];
  return (
    <span className={styles.chip} data-tone={entry.tone}>
      <Icon
        size={13}
        weight={
          entry.tone === 'approved' || entry.tone === 'verified'
            ? 'fill'
            : 'bold'
        }
        aria-hidden="true"
      />
      {label ?? entry.label}
    </span>
  );
}

/** Singular form for a count of one: "1 company", "1 submission". */
export function countNoun(count: number, noun: string) {
  if (count !== 1 || noun === 'pending' || noun === 'matching') return noun;
  if (noun.endsWith('ies')) return noun.slice(0, -3) + 'y';
  if (noun.endsWith('s')) return noun.slice(0, -1);
  return noun;
}

/** Dates arrive as ISO strings; show the calendar date only when present. */
/** Relative age for queue scanning ("4 days ago"), computed at request time. */
function ageOf(date: Date) {
  const days = Math.floor((Date.now() - date.getTime()) / 86_400_000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 30) return `${days} days ago`;
  const months = Math.floor(days / 30);
  return months === 1 ? '1 month ago' : `${months} months ago`;
}

export function QueueDate({
  value,
  age = false,
}: {
  value: string | null | undefined;
  /** Also show how long ago, for queue rows. */
  age?: boolean;
}) {
  if (!value) return <span className={styles.muted}>Not recorded</span>;
  const date = new Date(value);
  if (Number.isNaN(date.getTime()))
    return <span className={styles.muted}>Not recorded</span>;
  const label = date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
  if (!age)
    return (
      <time dateTime={value} className={styles.date}>
        {label}
      </time>
    );
  return (
    <span className={styles.dateStack}>
      <time dateTime={value} className={styles.date}>
        {label}
      </time>
      <span className={styles.age}>{ageOf(date)}</span>
    </span>
  );
}

export function QueueHeader({
  eyebrow = 'Review queue',
  title,
  description,
  total,
  totalLabel = 'matching',
  children,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  total?: number;
  totalLabel?: string;
  children?: ReactNode;
}) {
  return (
    <header className={styles.header}>
      <div className={styles.headerText}>
        <p className={styles.eyebrow}>{eyebrow}</p>
        <h1 className={styles.title}>{title}</h1>
        {description && <p className={styles.lede}>{description}</p>}
      </div>
      {typeof total === 'number' && (
        <p className={styles.total}>
          <strong>{total}</strong> {countNoun(total, totalLabel)}
        </p>
      )}
      {children}
    </header>
  );
}

/** Link tabs between sibling queues (for example revisions and contacts). */
export function QueueTabs({
  label,
  tabs,
}: {
  label: string;
  tabs: { href: string; label: string; current: boolean }[];
}) {
  return (
    <nav aria-label={label} className={styles.tabs}>
      {tabs.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={tab.current ? 'page' : undefined}
          className={styles.tab}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}

/** GET filter bar. Children are labelled controls; submit keeps "Apply filters". */
export function FilterBar({
  children,
  clearHref,
  active,
  submitLabel = 'Apply filters',
}: {
  children: ReactNode;
  clearHref?: string;
  active?: boolean;
  submitLabel?: string;
}) {
  return (
    <form className={styles.filters} role="search">
      {children}
      <div className={styles.filterActions}>
        <button className={styles.apply}>{submitLabel}</button>
        {active && clearHref && (
          <Link href={clearHref} className={styles.clear}>
            Clear
          </Link>
        )}
      </div>
    </form>
  );
}

export const filterField = styles.field;
export const filterControl = styles.control;

export type QueueRow = {
  key: string;
  href: string;
  title: string;
  subtitle?: ReactNode;
  cells: ReactNode[];
};

/**
 * Semantic table on wide screens; each row becomes a card on narrow screens
 * using the column names as inline labels.
 */
export function QueueTable({
  caption,
  firstColumn,
  columns,
  rows,
}: {
  caption: string;
  firstColumn: string;
  columns: string[];
  rows: QueueRow[];
}) {
  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">{firstColumn}</th>
            {columns.map((column) => (
              <th scope="col" key={column}>
                {column}
              </th>
            ))}
            <th scope="col">
              <span className="sr-only">Open</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key}>
              <th scope="row" className={styles.identity}>
                <Link href={row.href} className={styles.rowLink}>
                  {row.title}
                </Link>
                {row.subtitle && (
                  <span className={styles.subtitle}>{row.subtitle}</span>
                )}
              </th>
              {row.cells.map((cell, index) => (
                <td key={columns[index]} data-label={columns[index]}>
                  {cell}
                </td>
              ))}
              <td className={styles.go} aria-hidden="true">
                <CaretRight size={16} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function QueueEmpty({
  title,
  detail,
  clearHref,
}: {
  title: string;
  detail?: string;
  clearHref?: string;
}) {
  return (
    <div className={styles.empty} role="status">
      <span className={styles.emptyIcon} aria-hidden="true">
        <Tray size={28} />
      </span>
      <p className={styles.emptyTitle}>{title}</p>
      {detail && <p className={styles.muted}>{detail}</p>}
      {clearHref && (
        <Link href={clearHref} className={styles.clear}>
          Clear filters
        </Link>
      )}
    </div>
  );
}

export function QueuePager({
  label,
  page,
  total,
  pageSize = 20,
  href,
  previousLabel = 'Previous page',
  nextLabel = 'Next page',
  noun = 'items',
}: {
  label: string;
  page: number;
  total: number;
  pageSize?: number;
  href: (page: number) => string;
  previousLabel?: string;
  nextLabel?: string;
  noun?: string;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total === 0) return null;
  return (
    <nav aria-label={label} className={styles.pager}>
      {page > 1 ? (
        <Link href={href(page - 1)} className={styles.pageLink}>
          <CaretLeft size={14} aria-hidden="true" />
          {previousLabel}
        </Link>
      ) : (
        <span />
      )}
      <p className={styles.pageInfo}>
        <span>Page {page}</span>
        <span>
          {' '}
          of {pages} · {total} {countNoun(total, noun)}
        </span>
      </p>
      {page * pageSize < total && page < 10_000 ? (
        <Link href={href(page + 1)} className={styles.pageLink}>
          {nextLabel}
          <CaretRight size={14} aria-hidden="true" />
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}

/** Detail page heading: back link, record identity, status and summary facts. */
export function DetailHeader({
  backHref,
  backLabel = 'Back to the queue',
  eyebrow,
  title,
  status,
  facts = [],
}: {
  backHref: string;
  backLabel?: string;
  eyebrow?: string;
  title: string;
  status?: string;
  facts?: { label: string; value: ReactNode }[];
}) {
  return (
    <header className={styles.detailHeader}>
      <Link href={backHref} className={styles.back}>
        <ArrowLeft size={14} aria-hidden="true" />
        {backLabel}
      </Link>
      <div className={styles.detailTitleRow}>
        <div>
          {eyebrow && <p className={styles.eyebrow}>{eyebrow}</p>}
          <h1 className={styles.title}>{title}</h1>
        </div>
        {status && <StatusChip status={status} />}
      </div>
      {facts.length > 0 && (
        <dl className={styles.facts}>
          {facts.map((fact) => (
            <div key={fact.label} className={styles.fact}>
              <dt>{fact.label}</dt>
              <dd>{fact.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </header>
  );
}

export function Panel({
  title,
  id,
  children,
  aside,
}: {
  title: string;
  id: string;
  children: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <section className={styles.panel} aria-labelledby={id}>
      <div className={styles.panelHead}>
        <h2 id={id} className={styles.panelTitle}>
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function ReviewHistory({
  items,
  hrefFor,
}: {
  items: {
    id: string;
    status: string;
    submittedAt?: string | null;
    reviewedAt?: string | null;
    reason?: string | null;
  }[];
  hrefFor?: (id: string) => string;
}) {
  if (items.length === 0)
    return <p className={styles.muted}>No earlier decisions are recorded.</p>;
  return (
    <ol className={styles.history}>
      {items.map((entry) => (
        <li key={entry.id}>
          <span className={styles.historyDot} aria-hidden="true" />
          <div className={styles.historyBody}>
            <div className={styles.historyHead}>
              <StatusChip status={entry.status} />
              {hrefFor ? (
                <Link href={hrefFor(entry.id)} className={styles.historyLink}>
                  Submitted <QueueDate value={entry.submittedAt} />
                </Link>
              ) : (
                <span className={styles.muted}>
                  Submitted <QueueDate value={entry.submittedAt} />
                </span>
              )}
            </div>
            {entry.reason && <p className={styles.reason}>{entry.reason}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}

export const decision = {
  form: styles.decision,
  title: styles.panelTitle,
  field: styles.field,
  control: styles.control,
  confirm: styles.confirm,
  actions: styles.decisionActions,
  approve: styles.approve,
  secondary: styles.secondaryAction,
  danger: styles.dangerAction,
  note: styles.muted,
  alert: styles.alert,
};

export type CompareRow = {
  field: string;
  current?: ReactNode;
  proposed: ReactNode;
  /** True when the values differ; highlights the proposed value. */
  changed?: boolean;
  numeric?: boolean;
};

/**
 * Field-by-field comparison of the approved (current) and submitted
 * (proposed) versions. With no current version, only the proposal is shown.
 */
export function CompareTable({
  rows,
  currentLabel = 'Current (approved)',
  proposedLabel = 'Proposed',
  hasCurrent = true,
}: {
  rows: CompareRow[];
  currentLabel?: string;
  proposedLabel?: string;
  hasCurrent?: boolean;
}) {
  return (
    <div className={styles.compare} data-single={hasCurrent ? undefined : ''}>
      <div className={styles.compareHead} aria-hidden="true">
        <span>Field</span>
        {hasCurrent && <span>{currentLabel}</span>}
        <span>{proposedLabel}</span>
      </div>
      {rows.map((row) => (
        <div
          key={row.field}
          className={styles.compareRow}
          data-changed={hasCurrent && row.changed ? '' : undefined}
        >
          <div className={styles.compareField}>
            {row.field}
            {hasCurrent && row.changed && (
              <span className="sr-only"> (changed)</span>
            )}
          </div>
          {hasCurrent && (
            <div className={styles.compareValue} data-side="current">
              <span className={styles.compareTag}>{currentLabel}</span>
              <span className={row.numeric ? styles.num : undefined}>
                {row.current}
              </span>
            </div>
          )}
          <div className={styles.compareValue} data-side="proposed">
            {hasCurrent && (
              <span className={styles.compareTag}>{proposedLabel}</span>
            )}
            <span className={row.numeric ? styles.num : undefined}>
              {row.proposed}
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Case layout for review detail pages: evidence and comparison in the main
 * column, case facts, the decision and history in a sticky right rail.
 */
export function CaseLayout({
  children,
  rail,
}: {
  children: ReactNode;
  rail: ReactNode;
}) {
  return (
    <div className={styles.case}>
      <div className={styles.caseMain}>{children}</div>
      <aside className={styles.caseRail} aria-label="Case summary and decision">
        {rail}
      </aside>
    </div>
  );
}

export function CaseFacts({
  title = 'Case',
  facts,
}: {
  title?: string;
  facts: { label: string; value: ReactNode }[];
}) {
  return (
    <section className={styles.caseFacts} aria-label={title}>
      <p className={styles.caseFactsTitle}>{title}</p>
      <dl>
        {facts.map((fact) => (
          <div key={fact.label}>
            <dt>{fact.label}</dt>
            <dd>{fact.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
