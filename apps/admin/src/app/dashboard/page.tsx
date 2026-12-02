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
    },
    {
      label: 'Profile and contact changes',
      detail: 'Profile revisions and contact proposals',
      href: '/changes/revisions',
      Icon: PencilLine,
      total: changes,
    },
    {
      label: 'Teas awaiting review',
      detail: 'Product listings submitted for publication',
      href: '/product-reviews',
      Icon: Leaf,
      total: products,
    },
    {
      label: 'Media awaiting review',
      detail: 'Logos, images and brochures',
      href: '/media-reviews',
      Icon: ImagesSquare,
      total: media,
    },
    {
      label: 'Rates awaiting review',
      detail: 'Informational wholesale rates',
      href: '/rate-reviews',
      Icon: Coins,
      total: rates,
    },
    {
      label: 'Verification cases',
      detail: 'Supporting documents awaiting a decision',
      href: '/verifications',
      Icon: SealCheck,
      total: verifications,
    },
    {
      label: 'Articles in editorial review',
      detail: 'Knowledge Hub drafts awaiting approval',
      href: '/knowledge',
      Icon: BookOpenText,
      total: articles,
    },
  ];
  const known = queues.filter((queue) => queue.total !== null);
  const waiting = known.reduce((sum, queue) => sum + (queue.total ?? 0), 0);
  const allKnown = known.length === queues.length;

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

      <ul className={styles.queues}>
        {queues.map(({ label, detail, href, Icon, total }) => (
          <li key={label}>
            <Link
              href={href}
              className={styles.queue}
              data-busy={total ? '' : undefined}
            >
              <span className={styles.queueIcon}>
                <Icon size={20} aria-hidden="true" />
              </span>
              <span className={styles.queueText}>
                <strong>{label}</strong>
                <span>{detail}</span>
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
              <ArrowRight
                size={16}
                aria-hidden="true"
                className={styles.arrow}
              />
            </Link>
          </li>
        ))}
      </ul>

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
