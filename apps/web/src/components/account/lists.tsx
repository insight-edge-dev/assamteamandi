'use client';

import Link from 'next/link';
import { useState } from 'react';
import { SealCheck } from '@phosphor-icons/react/ssr';
import { AccountError, accountRequest } from '../../lib/account-api';
import ds from '../ds/ds.module.css';
import account from '../ds/account.module.css';
import {
  dateOnly,
  dateTime,
  Empty,
  Loading,
  LoadError,
  notificationsChanged,
  Pager,
  useResource,
} from './account-hub';
import styles from './hub.module.css';

type Page<T> = {
  page: number;
  limit: number;
  total: number;
  pages: number;
  items: T[];
};
type SavedSupplier = {
  slug: string;
  name: string;
  demo: boolean;
  location: string | null;
  verified: boolean;
  savedAt: string;
};
type SavedTea = {
  slug: string;
  title: string;
  teaType: string;
  grade: string | null;
  companySlug: string;
  companyName: string;
  savedAt: string;
};
type Activity = {
  id: string;
  createdAt: string;
  channel: string;
  fromRate: boolean;
  supplier: { slug: string; name: string } | null;
  tea: { slug: string; title: string } | null;
  teaUnavailable: boolean;
};
type Notice = {
  id: string;
  type: string;
  category: string;
  title: string;
  message: string;
  destination: string | null;
  createdAt: string;
  readAt: string | null;
};

const channels: Record<string, string> = {
  WHATSAPP: 'WhatsApp',
  PHONE: 'Phone',
  EMAIL: 'Email',
  WEBSITE: 'Website',
};
const purposes: Record<string, string> = {
  SOURCING: 'Sourcing tea',
  TRADING: 'Trading or distribution',
  EXPORTING: 'Exporting',
  RESEARCH: 'Research and learning',
  OTHER: 'Other professional purpose',
};

function useRemove() {
  const [busy, setBusy] = useState('');
  const [problem, setProblem] = useState('');
  async function remove(key: string, path: string, done: () => void) {
    setBusy(key);
    setProblem('');
    try {
      await accountRequest(path, 'DELETE', {});
      done();
    } catch (reason) {
      setProblem(
        reason instanceof AccountError
          ? reason.message
          : 'This could not be removed. Please try again.',
      );
    } finally {
      setBusy('');
    }
  }
  return { busy, problem, remove };
}

function UnavailableNote({ count, kind }: { count: number; kind: string }) {
  if (!count) return null;
  return (
    <p className={styles.note}>
      {count} saved {kind}
      {count === 1 ? ' is' : 's are'} not currently published, so{' '}
      {count === 1 ? 'it is' : 'they are'} hidden here. Saved items come back
      automatically if the listing is published again.
    </p>
  );
}

export function SavedSuppliers() {
  const [page, setPage] = useState(1);
  const { data, error, reload } = useResource<
    Page<SavedSupplier> & { unavailable: number }
  >(`/me/saved/suppliers?page=${page}`);
  const { busy, problem, remove } = useRemove();
  if (error) return <LoadError message={error} onRetry={reload} />;
  if (!data) return <Loading label="Loading saved suppliers…" />;
  return (
    <>
      <UnavailableNote count={data.unavailable} kind="supplier" />
      {problem && (
        <p role="alert" className={account.error}>
          {problem}
        </p>
      )}
      {data.items.length === 0 ? (
        <Empty
          title="No saved suppliers yet"
          action={{ href: '/companies', label: 'Browse suppliers' }}
        >
          Use Save on a supplier profile or listing to keep it here. Saving is
          private: the supplier is not told.
        </Empty>
      ) : (
        <ul className={styles.ledger} aria-label="Saved suppliers">
          {data.items.map((item) => (
            <li key={item.slug} className={styles.row}>
              <div className={styles.rowMain}>
                <Link
                  href={`/companies/${item.slug}`}
                  className={styles.rowTitle}
                >
                  {item.name}
                </Link>
                <span className={styles.rowMeta}>
                  {item.location && <span>{item.location}</span>}
                  {item.verified && (
                    <span className={styles.tag}>
                      <SealCheck weight="fill" aria-hidden="true" /> Verified
                      business
                    </span>
                  )}
                  {item.demo && (
                    <span className={styles.tag} data-tone="clay">
                      Demo record
                    </span>
                  )}
                  <span>Saved {dateOnly(item.savedAt)}</span>
                </span>
              </div>
              <div className={styles.rowActions}>
                <button
                  type="button"
                  disabled={busy === item.slug}
                  onClick={() =>
                    remove(
                      item.slug,
                      `/me/saved/suppliers/${item.slug}`,
                      reload,
                    )
                  }
                  className={`${ds.btn} ${ds.secondary}`}
                >
                  Remove<span className="sr-only"> {item.name}</span>
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Pager
        page={data.page}
        pages={data.pages}
        onPage={setPage}
        label="Saved suppliers"
      />
    </>
  );
}

export function SavedTeas() {
  const [page, setPage] = useState(1);
  const { data, error, reload } = useResource<
    Page<SavedTea> & { unavailable: number }
  >(`/me/saved/teas?page=${page}`);
  const { busy, problem, remove } = useRemove();
  if (error) return <LoadError message={error} onRetry={reload} />;
  if (!data) return <Loading label="Loading saved teas…" />;
  return (
    <>
      <UnavailableNote count={data.unavailable} kind="tea" />
      {problem && (
        <p role="alert" className={account.error}>
          {problem}
        </p>
      )}
      {data.items.length === 0 ? (
        <Empty
          title="No saved teas yet"
          action={{ href: '/teas', label: 'Browse the tea catalog' }}
        >
          Use Save on a tea to keep it here for comparison and follow-up. Saving
          is not an order and reserves nothing.
        </Empty>
      ) : (
        <ul className={styles.ledger} aria-label="Saved teas">
          {data.items.map((item) => {
            const key = `${item.companySlug}/${item.slug}`;
            return (
              <li key={key} className={styles.row}>
                <div className={styles.rowMain}>
                  <Link
                    href={`/companies/${item.companySlug}/teas/${item.slug}`}
                    className={styles.rowTitle}
                  >
                    {item.title}
                  </Link>
                  <span className={styles.rowMeta}>
                    <span>
                      {[item.teaType, item.grade].filter(Boolean).join(' · ')}
                    </span>
                    <Link href={`/companies/${item.companySlug}`}>
                      {item.companyName}
                    </Link>
                    <span>Saved {dateOnly(item.savedAt)}</span>
                  </span>
                </div>
                <div className={styles.rowActions}>
                  <button
                    type="button"
                    disabled={busy === key}
                    onClick={() => remove(key, `/me/saved/teas/${key}`, reload)}
                    className={`${ds.btn} ${ds.secondary}`}
                  >
                    Remove<span className="sr-only"> {item.title}</span>
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <Pager
        page={data.page}
        pages={data.pages}
        onPage={setPage}
        label="Saved teas"
      />
    </>
  );
}

export function ContactActivity() {
  const [page, setPage] = useState(1);
  const { data, error, reload } = useResource<
    Page<Activity> & { purpose: string | null }
  >(`/me/contact-activity?page=${page}`);
  if (error) return <LoadError message={error} onRetry={reload} />;
  if (!data) return <Loading label="Loading contact activity…" />;
  return (
    <>
      <p className={styles.note}>
        Each row is a contact option you opened (a click). It does not mean a
        message was sent or received, and nothing here is an order. Suppliers
        never receive your email or phone because of a click.
      </p>
      {data.items.length === 0 ? (
        <Empty
          title="No contact activity yet"
          action={{ href: '/companies', label: 'Find a supplier' }}
        >
          When you open a supplier’s WhatsApp, phone, email or website option,
          the click is listed here with its date.
        </Empty>
      ) : (
        <>
          {data.purpose && (
            <p className={styles.rowMeta}>
              Stated purpose on your profile:{' '}
              {purposes[data.purpose] ?? data.purpose}
            </p>
          )}
          <ul className={styles.ledger} aria-label="Contact activity">
            {data.items.map((item) => (
              <li key={item.id} className={styles.row}>
                <div className={styles.rowMain}>
                  {item.supplier ? (
                    <Link
                      href={`/companies/${item.supplier.slug}`}
                      className={styles.rowTitle}
                    >
                      {item.supplier.name}
                    </Link>
                  ) : (
                    <span className={styles.rowTitle}>
                      Supplier no longer listed
                    </span>
                  )}
                  <span className={styles.rowMeta}>
                    <span className={styles.tag}>
                      {channels[item.channel] ?? item.channel}
                    </span>
                    {item.tea && item.supplier ? (
                      <Link
                        href={`/companies/${item.supplier.slug}/teas/${item.tea.slug}`}
                      >
                        {item.tea.title}
                      </Link>
                    ) : item.teaUnavailable ? (
                      <span>Tea no longer listed</span>
                    ) : null}
                    {item.fromRate && <span>From a wholesale quote</span>}
                    <span>
                      <time dateTime={item.createdAt}>
                        {dateTime(item.createdAt)}
                      </time>
                    </span>
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      <Pager
        page={data.page}
        pages={data.pages}
        onPage={setPage}
        label="Contact activity"
      />
    </>
  );
}

export function Notifications() {
  const [page, setPage] = useState(1);
  const { data, error, reload, setData } = useResource<
    Page<Notice> & { unread: number }
  >(`/me/notifications?page=${page}`);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  async function act(path: string, ids: string[]) {
    setBusy(true);
    setProblem('');
    try {
      const result = await accountRequest<{ unread: number }>(path, 'POST', {});
      if (data)
        setData({
          ...data,
          unread: result.unread,
          items: data.items.map((item) =>
            ids.includes(item.id) && !item.readAt
              ? { ...item, readAt: new Date().toISOString() }
              : item,
          ),
        });
      notificationsChanged();
    } catch (reason) {
      setProblem(
        reason instanceof AccountError
          ? reason.message
          : 'This could not be updated. Please try again.',
      );
    } finally {
      setBusy(false);
    }
  }
  if (error) return <LoadError message={error} onRetry={reload} />;
  if (!data) return <Loading label="Loading notifications…" />;
  return (
    <>
      <div className={styles.toolbar}>
        <p aria-live="polite">
          {data.unread
            ? `${data.unread} unread notification${data.unread === 1 ? '' : 's'}`
            : 'All caught up'}
        </p>
        {data.unread > 0 && (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              act(
                '/me/notifications/read-all',
                data.items.map((item) => item.id),
              )
            }
            className={`${ds.btn} ${ds.secondary}`}
          >
            Mark all as read
          </button>
        )}
      </div>
      {problem && (
        <p role="alert" className={account.error}>
          {problem}
        </p>
      )}
      {data.items.length === 0 ? (
        <Empty title="No notifications">
          Security notices about your account, and updates about any business
          you manage, appear here.
        </Empty>
      ) : (
        <ul className={styles.ledger} aria-label="Notifications">
          {data.items.map((item) => (
            <li
              key={item.id}
              className={styles.row}
              data-unread={item.readAt ? undefined : ''}
            >
              <div className={styles.rowMain}>
                <span className={styles.rowTitle}>
                  {!item.readAt && <span className="sr-only">Unread: </span>}
                  {item.title}
                </span>
                <span className={styles.rowText}>{item.message}</span>
                <span className={styles.rowMeta}>
                  {item.category === 'SECURITY' && (
                    <span className={styles.tag} data-tone="clay">
                      Security
                    </span>
                  )}
                  <time dateTime={item.createdAt}>
                    {dateTime(item.createdAt)}
                  </time>
                </span>
              </div>
              <div className={styles.rowActions}>
                {item.destination && /^\/(?![/\\])/.test(item.destination) && (
                  <Link
                    href={item.destination}
                    prefetch={false}
                    className={`${ds.btn} ${ds.secondary}`}
                  >
                    Open<span className="sr-only"> {item.title}</span>
                  </Link>
                )}
                {!item.readAt && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      act(`/me/notifications/${item.id}/read`, [item.id])
                    }
                    className={`${ds.btn} ${ds.ghost}`}
                  >
                    Mark read<span className="sr-only"> {item.title}</span>
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <Pager
        page={data.page}
        pages={data.pages}
        onPage={setPage}
        label="Notifications"
      />
    </>
  );
}
