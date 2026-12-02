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
  /** What stays true while items wait. */
  why: string;
  /** Distribution colour token. */
  tone: string;
};

const priorityLabel = (priority: number) =>
  priority <= 2 ? 'High' : priority <= 4 ? 'Normal' : 'Low';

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
      tone: 'var(--ds-forest-800)',
    },
    {
      label: 'Verification cases',
      detail: 'Supporting documents awaiting a decision',
      href: '/verifications',
      Icon: SealCheck,
      total: verifications,
      priority: 2,
      why: 'Trust badge requested by a published business.',
      tone: 'var(--ds-gold-500)',
    },
    {
      label: 'Profile and contact changes',
      detail: 'Profile revisions and contact proposals',
      href: '/changes/revisions',
      Icon: PencilLine,
      total: changes,
      priority: 3,
      why: 'Approved values stay live meanwhile.',
      tone: 'var(--ds-leaf-500)',
    },
    {
      label: 'Teas awaiting review',
      detail: 'Product listings submitted for publication',
      href: '/product-reviews',
      Icon: Leaf,
      total: products,
      priority: 4,
      why: 'New listings stay private until decided.',
      tone: 'var(--ds-mint-500)',
    },
    {
      label: 'Media awaiting review',
      detail: 'Logos, images and brochures',
      href: '/media-reviews',
      Icon: ImagesSquare,
      total: media,
      priority: 5,
      why: 'Files stay private until checked.',
      tone: 'var(--ds-copper-500)',
    },
    {
      label: 'Rates awaiting review',
      detail: 'Informational wholesale rates',
      href: '/rate-reviews',
      Icon: Coins,
      total: rates,
      priority: 6,
      why: 'Informational quotes; validity dates apply.',
      tone: 'var(--ds-amber-500)',
    },
    {
      label: 'Articles in editorial review',
      detail: 'Knowledge Hub drafts awaiting approval',
      href: '/knowledge',
      Icon: BookOpenText,
      total: articles,
      priority: 7,
      why: 'Editorial content; no supplier waits.',
      tone: 'var(--ds-stone-300)',
    },
  ];
  const known = queues.filter((queue) => queue.total !== null);
  const waiting = known.reduce((sum, queue) => sum + (queue.total ?? 0), 0);
  const allKnown = known.length === queues.length;
  const busy = queues.filter((queue) => (queue.total ?? 0) > 0);
  const ordered = [...queues].sort((a, b) => {
    const rank = (q: Queue) => (q.total === null ? 1 : q.total > 0 ? 0 : 2);
    return rank(a) - rank(b) || a.priority - b.priority;
  });
  const top = busy.sort((a, b) => a.priority - b.priority)[0];
  const today = new Date().toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'Asia/Kolkata',
  });

  return (
    <AdminShell admin={admin}>
      <header className={styles.head}>
        <div className={styles.headText}>
          <p className={styles.eyebrow}>Operations · {today}</p>
          <h1 className={styles.title}>Good to see you, {admin.fullName}.</h1>
        </div>
        <p className={styles.identity}>
          <ShieldCheck size={16} weight="fill" aria-hidden="true" />
          Administrator grant confirmed by the API
        </p>
      </header>

      <section className={styles.workload} aria-labelledby="workload-heading">
        <div className={styles.workloadFigure}>
          <p className={styles.bigNumber}>{allKnown ? waiting : '—'}</p>
          <div>
            <h2 id="workload-heading" className={styles.workloadTitle}>
              {allKnown
                ? waiting === 0
                  ? 'All review queues are clear'
                  : `${waiting === 1 ? 'item requires' : 'items require'} a decision`
                : 'Pending review workload'}
            </h2>
            <p className={styles.workloadNote}>
              Live counts from each review queue. Every decision is made and
              recorded on its own review page.
              {!allKnown && ' Some counts could not be loaded right now.'}
            </p>
          </div>
          {top && (
            <Link href={top.href} className={styles.startCta}>
              Start with {top.label.toLowerCase()}
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          )}
        </div>
        {waiting > 0 && (
          <div className={styles.distribution}>
            <div
              className={styles.bar}
              role="img"
              aria-label={busy.map((q) => `${q.label}: ${q.total}`).join(', ')}
            >
              {busy.map((queue) => (
                <span
                  key={queue.label}
                  style={{
                    flexGrow: queue.total ?? 0,
                    background: queue.tone,
                  }}
                />
              ))}
            </div>
            <ul className={styles.legend} aria-hidden="true">
              {busy.map((queue) => (
                <li key={queue.label}>
                  <span
                    className={styles.swatch}
                    style={{ background: queue.tone }}
                  />
                  {queue.label}
                  <strong>{queue.total}</strong>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section className={styles.board} aria-labelledby="queues-heading">
        <div className={styles.boardHead}>
          <h2 id="queues-heading" className={styles.boardTitle}>
            Review queues
          </h2>
          <p className={styles.boardNote}>
            Ordered by what needs a decision first.
          </p>
        </div>
        <table className={styles.table}>
          <caption className="sr-only">
            Review queues with pending counts and priority
          </caption>
          <thead>
            <tr>
              <th scope="col">Queue</th>
              <th scope="col">Pending</th>
              <th scope="col">Priority</th>
              <th scope="col">While items wait</th>
              <th scope="col">
                <span className="sr-only">Open</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {ordered.map(
              ({ label, detail, href, Icon, total, priority, why }) => (
                <tr
                  key={label}
                  data-state={
                    total === null ? 'unknown' : total > 0 ? 'busy' : 'clear'
                  }
                >
                  <th scope="row">
                    <Link href={href} className={styles.queueLink}>
                      <span className={styles.queueIcon}>
                        <Icon size={18} aria-hidden="true" />
                      </span>
                      <span className={styles.queueText}>
                        <strong>{label}</strong>
                        <span>{detail}</span>
                      </span>
                    </Link>
                  </th>
                  <td className={styles.count} data-label="Pending">
                    {total === null ? (
                      <span className={styles.unavailable}>Unavailable</span>
                    ) : (
                      total
                    )}
                  </td>
                  <td data-label="Priority">
                    <span
                      className={styles.priority}
                      data-level={priorityLabel(priority).toLowerCase()}
                    >
                      {priorityLabel(priority)}
                    </span>
                  </td>
                  <td className={styles.why} data-label="While items wait">
                    {why}
                  </td>
                  <td className={styles.go} aria-hidden="true">
                    <ArrowRight size={16} />
                  </td>
                </tr>
              ),
            )}
          </tbody>
        </table>
      </section>

      <p className={styles.access}>
        <ShieldCheck size={16} aria-hidden="true" />
        <span>
          The API confirmed this account’s explicit administrator grant.{' '}
          <Link className={styles.textLink} href="/applications">
            Review manufacturer applications
          </Link>
        </span>
      </p>
    </AdminShell>
  );
}
