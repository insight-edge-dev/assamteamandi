'use client';

import Link from 'next/link';
import {
  AccountNav,
  dateTime,
  LoadError,
  Loading,
  useResource,
  useUnread,
} from './account-hub';
import styles from './hub.module.css';

type Overview = {
  savedSuppliers: { total: number };
  savedTeas: { total: number };
  contactActivity: {
    total: number;
    items: {
      id: string;
      createdAt: string;
      channel: string;
      supplier: { slug: string; name: string } | null;
    }[];
  };
  notifications: {
    unread: number;
    items: {
      id: string;
      title: string;
      createdAt: string;
      readAt: string | null;
    }[];
  };
};

/** Section navigation for the overview page (verified accounts only). */
export function OverviewNav() {
  const unread = useUnread(true);
  return <AccountNav current="overview" unread={unread} />;
}

/** Counts and the latest stored records; nothing is estimated or sampled. */
export function OverviewSummary() {
  const { data, error, reload } = useResource<Overview>('/me/overview');
  if (error) return <LoadError message={error} onRetry={reload} />;
  if (!data) return <Loading label="Loading your account summary…" />;
  const stats = [
    {
      href: '/account/saved-suppliers',
      value: data.savedSuppliers.total,
      label: 'Saved suppliers',
    },
    {
      href: '/account/saved-teas',
      value: data.savedTeas.total,
      label: 'Saved teas',
    },
    {
      href: '/account/activity',
      value: data.contactActivity.total,
      label: 'Contact clicks',
    },
    {
      href: '/account/notifications',
      value: data.notifications.unread,
      label: 'Unread notices',
    },
  ];
  return (
    <section aria-labelledby="summary-title" className="grid gap-3">
      <h2 id="summary-title" className="sr-only">
        Account summary
      </h2>
      <div className={styles.stats}>
        {stats.map((stat) => (
          <Link key={stat.href} href={stat.href} prefetch={false}>
            <strong>{stat.value}</strong>
            <span>{stat.label}</span>
          </Link>
        ))}
      </div>
      {data.notifications.items.length > 0 && (
        <ul className={styles.ledger} aria-label="Latest notifications">
          {data.notifications.items.map((item) => (
            <li
              key={item.id}
              className={styles.row}
              data-unread={item.readAt ? undefined : ''}
            >
              <span className={styles.rowMain}>
                <span className={styles.rowTitle}>{item.title}</span>
                <time className={styles.rowMeta} dateTime={item.createdAt}>
                  {dateTime(item.createdAt)}
                </time>
              </span>
            </li>
          ))}
        </ul>
      )}
      {data.contactActivity.items.length > 0 && (
        <ul className={styles.ledger} aria-label="Latest contact clicks">
          {data.contactActivity.items.map((item) => (
            <li key={item.id} className={styles.row}>
              <span className={styles.rowMain}>
                <span className={styles.rowTitle}>
                  {item.supplier?.name ?? 'Supplier no longer listed'}
                </span>
                <span className={styles.rowMeta}>
                  {item.channel} click · {dateTime(item.createdAt)}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
