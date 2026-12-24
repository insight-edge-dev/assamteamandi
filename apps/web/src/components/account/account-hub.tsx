'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AccountError, accountRequest, type Me } from '../../lib/account-api';
import { DashboardSkeleton, SignedOut } from '../ds/account-dashboard';
import ds from '../ds/ds.module.css';
import account from '../ds/account.module.css';
import styles from './hub.module.css';

/*
 * Buyer account sections (S82). One shell loads the signed-in account and
 * renders the section navigation; each section only fetches its own data.
 * Everything shown comes from stored records: no sample activity.
 */

export type SectionKey =
  | 'overview'
  | 'saved-suppliers'
  | 'saved-teas'
  | 'activity'
  | 'notifications'
  | 'profile'
  | 'security'
  | 'preferences'
  | 'privacy';

export const sections: { key: SectionKey; href: string; label: string }[] = [
  { key: 'overview', href: '/account', label: 'Overview' },
  {
    key: 'saved-suppliers',
    href: '/account/saved-suppliers',
    label: 'Saved suppliers',
  },
  { key: 'saved-teas', href: '/account/saved-teas', label: 'Saved teas' },
  { key: 'activity', href: '/account/activity', label: 'Contact activity' },
  {
    key: 'notifications',
    href: '/account/notifications',
    label: 'Notifications',
  },
  { key: 'profile', href: '/account/profile', label: 'Profile' },
  { key: 'security', href: '/account/security', label: 'Security' },
  { key: 'preferences', href: '/account/preferences', label: 'Preferences' },
  { key: 'privacy', href: '/account/privacy', label: 'Privacy and deletion' },
];

/** Section navigation; also used on the overview page. */
export function AccountNav({
  current,
  unread,
}: {
  current: SectionKey;
  unread?: number;
}) {
  return (
    <nav aria-label="Account sections" className={styles.nav}>
      <ul>
        {sections.map((item) => (
          <li key={item.key}>
            <Link
              href={item.href}
              prefetch={false}
              aria-current={item.key === current ? 'page' : undefined}
            >
              {item.label}
              {item.key === 'notifications' && unread ? (
                <span className={styles.count}>
                  {unread > 99 ? '99+' : unread}
                  <span className="sr-only"> unread</span>
                </span>
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function useUnread(enabled: boolean) {
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const load = () =>
      accountRequest<{ unread: number }>('/me/notifications/unread-count')
        .then((value) => active && setUnread(value.unread))
        .catch(() => {});
    void load();
    window.addEventListener('atm:notifications-changed', load);
    return () => {
      active = false;
      window.removeEventListener('atm:notifications-changed', load);
    };
  }, [enabled]);
  return unread;
}

export const notificationsChanged = () =>
  window.dispatchEvent(new Event('atm:notifications-changed'));

export function AccountHub({
  section,
  title,
  lede,
  children,
}: {
  section: SectionKey;
  title: string;
  lede: string;
  children: (context: { me: Me; setMe: (me: Me) => void }) => ReactNode;
}) {
  const [me, setMe] = useState<Me | null>(null);
  const [signedOut, setSignedOut] = useState<'' | 'required' | 'expired'>('');
  const [error, setError] = useState('');
  const ready = Boolean(me?.id && me.emailVerified && me.phoneVerified);
  const unread = useUnread(ready);
  useEffect(() => {
    let active = true;
    accountRequest<Me>('/me')
      .then((value) => active && setMe(value))
      .catch((reason) => {
        if (!active) return;
        if (reason instanceof AccountError && reason.status === 401)
          setSignedOut(
            reason.code === 'SESSION_EXPIRED' ? 'expired' : 'required',
          );
        else
          setError(
            reason instanceof AccountError
              ? reason.message
              : 'Your account could not be loaded. Please try again.',
          );
      });
    return () => {
      active = false;
    };
  }, []);
  return (
    <div className={ds.root}>
      <section
        className={`${ds.container} ${account.page}`}
        aria-labelledby="section-title"
      >
        <header className={styles.head}>
          <p className={styles.kicker}>
            <Link href="/account">Your account</Link>
          </p>
          <h1 id="section-title" className={account.title}>
            {title}
          </h1>
          <p className={styles.lede}>{lede}</p>
        </header>
        {error && (
          <p role="alert" className={`${account.error} mt-4`}>
            {error}
          </p>
        )}
        {signedOut && <SignedOut expired={signedOut === 'expired'} />}
        {!me && !error && !signedOut && <DashboardSkeleton />}
        {me && (
          <div className={styles.layout}>
            <AccountNav current={section} unread={unread} />
            <div className={styles.body}>
              {ready ? (
                children({ me, setMe })
              ) : (
                <div className={styles.empty}>
                  <h2>Finish account setup first</h2>
                  <p>
                    Saved items, contact activity, notifications and security
                    settings open once your email and phone are confirmed.
                  </p>
                  <Link href="/account" className={`${ds.btn} ${ds.primary}`}>
                    Continue setup
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

/** Loading, error and empty states shared by the list sections. */
export function useResource<T>(path: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);
  const latest = useRef(path);
  useEffect(() => {
    let active = true;
    latest.current = path;
    accountRequest<T>(path)
      .then((value) => {
        if (active && latest.current === path) {
          setData(value);
          setError('');
        }
      })
      .catch((reason) => {
        if (active)
          setError(
            reason instanceof AccountError
              ? reason.message
              : 'This could not be loaded. Please try again.',
          );
      });
    return () => {
      active = false;
    };
  }, [path, version]);
  return {
    data,
    error,
    reload: () => setVersion((value) => value + 1),
    setData,
  };
}

export function Loading({ label }: { label: string }) {
  return (
    <div role="status" aria-busy="true" className={styles.loading}>
      <span className="sr-only">{label}</span>
      <i aria-hidden="true" className={ds.skeleton} />
      <i aria-hidden="true" className={ds.skeleton} />
      <i aria-hidden="true" className={ds.skeleton} />
    </div>
  );
}

export function LoadError({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div role="alert" className={account.error}>
      <p>{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className={`${ds.btn} ${ds.secondary} mt-2`}
      >
        Try again
      </button>
    </div>
  );
}

export function Empty({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action?: { href: string; label: string };
}) {
  return (
    <div className={styles.empty}>
      <h2>{title}</h2>
      <p>{children}</p>
      {action && (
        <Link href={action.href} className={`${ds.btn} ${ds.secondary}`}>
          {action.label}
        </Link>
      )}
    </div>
  );
}

export function Pager({
  page,
  pages,
  onPage,
  label,
}: {
  page: number;
  pages: number;
  onPage: (page: number) => void;
  label: string;
}) {
  if (pages <= 1) return null;
  return (
    <nav aria-label={`${label} pages`} className={styles.pager}>
      <button
        type="button"
        disabled={page <= 1}
        onClick={() => onPage(page - 1)}
        className={`${ds.btn} ${ds.secondary}`}
      >
        Previous
      </button>
      <span aria-live="polite">
        Page {page} of {pages}
      </span>
      <button
        type="button"
        disabled={page >= pages}
        onClick={() => onPage(page + 1)}
        className={`${ds.btn} ${ds.secondary}`}
      >
        Next
      </button>
    </nav>
  );
}

export const dateTime = (value: string) =>
  new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  }).format(new Date(value));

export const dateOnly = (value: string) =>
  new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeZone: 'Asia/Kolkata',
  }).format(new Date(value));
