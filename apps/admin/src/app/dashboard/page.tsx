import { redirect } from 'next/navigation';
import Link from 'next/link';
import type { ComponentType } from 'react';
import {
  ArrowRight,
  BookOpenText,
  ClipboardText,
  Coins,
  ImagesSquare,
  Leaf,
  PencilLine,
  SealCheck,
  ShieldCheck,
} from '@phosphor-icons/react/ssr';
import type { IconProps } from '@phosphor-icons/react';
import { AdminShell } from '../../components/admin-shell';
import { adminQueueTotal, currentAdmin } from '../../lib/admin-session';
import styles from './dashboard.module.css';

type Queue = {
  label: string;
  detail: string;
  href: string;
  Icon: ComponentType<IconProps>;
  total: number | null;
  /** Lower is reviewed first: publication and trust decisions lead. */
  priority: number;
  why: string;
};

/** Decorative: an empty tray with a single leaf, for clear queues. */
function QueueClearArt() {
  return (
    <svg
      viewBox="0 0 160 110"
      fill="none"
      stroke="var(--ds-forest-800)"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={styles.art}
    >
      <ellipse
        cx="80"
        cy="98"
        rx="54"
        ry="5"
        fill="var(--ds-leaf-100)"
        stroke="none"
      />
      <path d="M30 62h100l-10 30H40z" fill="#fff" />
      <path d="M30 62l14-20h72l14 20" fill="var(--ds-gold-100)" />
      <path d="M62 62c0 8 8 12 18 12s18-4 18-12" />
      <path d="M80 44c0-10 4-18 11-24" />
      <path
        d="M83 33c-7-1-12-6-12-13 7 0 12 5 12 13Z"
        fill="var(--ds-leaf-200)"
      />
      <path d="M88 26c6-3 12-2 15 3-6 3-11 2-15-3Z" fill="var(--ds-leaf-100)" />
    </svg>
  );
}

function QueueLink({
  queue,
  first = false,
}: {
  queue: Queue;
  first?: boolean;
}) {
  const { label, detail, href, Icon, total, why } = queue;
  return (
    <li>
      <Link
        href={href}
        className={styles.queue}
        data-busy={total ? '' : undefined}
        data-first={first ? '' : undefined}
      >
        <span className={styles.queueIcon}>
          <Icon size={20} aria-hidden="true" />
        </span>
        <span className={styles.queueText}>
          <strong>{label}</strong>
          <span>{detail}</span>
          {total ? <span className={styles.why}>{why}</span> : null}
        </span>
        <span className={styles.count}>
          {total === null ? (
            <span className={styles.unavailable}>Unavailable</span>
          ) : (
            <>
              <strong>{total}</strong>
              <span>pending</span>
            </>
          )}
        </span>
        <ArrowRight size={16} aria-hidden="true" className={styles.arrow} />
      </Link>
    </li>
  );
}

export default async function Dashboard() {
  const admin = await currentAdmin();
  if (!admin) redirect('/login');
  const pending = 'status=IN_REVIEW&page=1';
  const [
    applications,
    revisions,
    contacts,
    products,
    media,
    rates,
    verifications,
    articles,
  ] = await Promise.all([
    adminQueueTotal(`applications?${pending}`),
    adminQueueTotal('changes/revisions?page=1'),
    adminQueueTotal('changes/contacts?page=1'),
    adminQueueTotal(`product-reviews?${pending}`),
    adminQueueTotal(`media-reviews?${pending}`),
    adminQueueTotal(`rate-reviews?${pending}`),
    adminQueueTotal(`verifications?${pending}`),
    adminQueueTotal(`knowledge/articles?${pending}`),
  ]);
  const changes =
    revisions === null || contacts === null ? null : revisions + contacts;
  const queues: Queue[] = [
    {
      label: 'New applications',
      detail: 'New companies awaiting publication review',
      href: '/applications',
      Icon: ClipboardText,
      total: applications,
      priority: 1,
      why: 'Companies stay unpublished until decided.',
    },
    {
      label: 'Profile and contact changes',
      detail: 'Profile revisions and contact proposals',
      href: '/changes/revisions',
      Icon: PencilLine,
      total: changes,
      priority: 3,
      why: 'Approved values stay live meanwhile.',
    },
    {
      label: 'Teas awaiting review',
      detail: 'Product listings submitted for publication',
      href: '/product-reviews',
      Icon: Leaf,
      total: products,
      priority: 4,
      why: 'New listings stay private until decided.',
    },
    {
      label: 'Media awaiting review',
      detail: 'Logos, images and brochures',
      href: '/media-reviews',
      Icon: ImagesSquare,
      total: media,
      priority: 5,
      why: 'Files stay private until checked.',
    },
    {
      label: 'Rates awaiting review',
      detail: 'Informational wholesale rates',
      href: '/rate-reviews',
      Icon: Coins,
      total: rates,
      priority: 6,
      why: 'Informational quotes; validity dates apply.',
    },
    {
      label: 'Verification cases',
      detail: 'Supporting documents awaiting a decision',
      href: '/verifications',
      Icon: SealCheck,
      total: verifications,
      priority: 2,
      why: 'Trust signal requested by a published business.',
    },
    {
      label: 'Articles in editorial review',
      detail: 'Knowledge Hub drafts awaiting approval',
      href: '/knowledge',
      Icon: BookOpenText,
      total: articles,
      priority: 7,
      why: 'Editorial content; no supplier waits.',
    },
  ];
  const known = queues.filter((queue) => queue.total !== null);
  const waiting = known.reduce((sum, queue) => sum + (queue.total ?? 0), 0);
  const allKnown = known.length === queues.length;
  const attention = queues
    .filter((queue) => (queue.total ?? 0) > 0)
    .sort((a, b) => a.priority - b.priority);
  const unknown = queues.filter((queue) => queue.total === null);
  const clear = queues.filter((queue) => queue.total === 0);

  return (
    <AdminShell admin={admin}>
      <header className={styles.head}>
        <p className={styles.eyebrow}>Dashboard</p>
        <h1 className={styles.title}>Good to see you, {admin.fullName}.</h1>
        <p className={styles.lede}>Your administrator access is active.</p>
      </header>

      <section className={styles.summary} aria-labelledby="workload-heading">
        <div>
          <h2 id="workload-heading" className={styles.summaryTitle}>
            {allKnown
              ? waiting === 0
                ? 'All review queues are clear'
                : `${waiting} ${waiting === 1 ? 'item is' : 'items are'} waiting for review`
              : 'Pending review workload'}
          </h2>
          <p className={styles.summaryNote}>
            Live counts from each review queue. Every decision is made and
            recorded on its own review page.
            {!allKnown && ' Some counts could not be loaded right now.'}
          </p>
        </div>
        {allKnown && waiting === 0 && <QueueClearArt />}
      </section>

      {attention.length > 0 && (
        <section aria-labelledby="attention-heading" className={styles.group}>
          <h2 id="attention-heading" className={styles.groupTitle}>
            Needs attention
          </h2>
          <ul className={styles.queues}>
            {attention.map((queue, index) => (
              <QueueLink key={queue.label} queue={queue} first={index === 0} />
            ))}
          </ul>
        </section>
      )}
      {unknown.length > 0 && (
        <section aria-labelledby="unknown-heading" className={styles.group}>
          <h2 id="unknown-heading" className={styles.groupTitle}>
            Counts unavailable
          </h2>
          <ul className={styles.queues}>
            {unknown.map((queue) => (
              <QueueLink key={queue.label} queue={queue} />
            ))}
          </ul>
        </section>
      )}
      {clear.length > 0 && (
        <section aria-labelledby="clear-heading" className={styles.group}>
          <h2 id="clear-heading" className={styles.groupTitle}>
            Clear queues
          </h2>
          <ul className={styles.clearList}>
            {clear.map(({ label, href, Icon }) => (
              <li key={label}>
                <Link href={href} className={styles.clearItem}>
                  <Icon size={16} aria-hidden="true" />
                  <span>{label}</span>
                  <span className={styles.zero}>0 pending</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="available-heading" className={styles.access}>
        <span className={styles.accessIcon} aria-hidden="true">
          <ShieldCheck size={20} />
        </span>
        <div>
          <h2 id="available-heading" className={styles.accessTitle}>
            Secure administrator identity
          </h2>
          <p>The API confirmed this account’s explicit administrator grant.</p>
          <Link className={styles.textLink} href="/applications">
            Review manufacturer applications
          </Link>
        </div>
      </section>
    </AdminShell>
  );
}
