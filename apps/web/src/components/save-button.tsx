'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { BookmarkSimple } from '@phosphor-icons/react/ssr';
import {
  AccountError,
  accountRequest,
  rememberPendingSave,
  type SaveTarget,
} from '../lib/account-api';
import styles from './save-button.module.css';

/*
 * Save a supplier or tea to the buyer's account (S82). A bookmark for
 * discovery only: no cart, quantity or order. Buttons on one page share one
 * saved-state request. A guest is sent to sign in and the save completes
 * after sign-in (see restoredAccountPage), returning to this page.
 */

type State = 'unknown' | 'saved' | 'unsaved' | 'guest';
const keyOf = (target: SaveTarget) =>
  target.tea ? `${target.company}/${target.tea}` : target.company;

const listeners = new Map<string, Set<(state: State) => void>>();
const known = new Map<string, State>();
let pending: SaveTarget[] = [];
let scheduled = false;

function publish(key: string, state: State) {
  known.set(key, state);
  listeners.get(key)?.forEach((listener) => listener(state));
}

function flush() {
  scheduled = false;
  const batch = pending;
  pending = [];
  const suppliers = [
    ...new Set(batch.filter((t) => !t.tea).map((t) => t.company)),
  ].slice(0, 50);
  const teas = [
    ...new Set(batch.filter((t) => t.tea).map((t) => keyOf(t))),
  ].slice(0, 50);
  const query = new URLSearchParams();
  if (suppliers.length) query.set('suppliers', suppliers.join(','));
  if (teas.length) query.set('teas', teas.join(','));
  accountRequest<{
    suppliers: string[];
    teas: { company: string; tea: string }[];
  }>(`/me/saved/state?${query}`)
    .then((state) => {
      const saved = new Set([
        ...state.suppliers,
        ...state.teas.map((t) => `${t.company}/${t.tea}`),
      ]);
      for (const target of batch)
        publish(keyOf(target), saved.has(keyOf(target)) ? 'saved' : 'unsaved');
    })
    .catch((reason) => {
      // Signed out, unverified or unavailable: offer the guest path.
      const guest =
        reason instanceof AccountError &&
        [401, 403, 409].includes(reason.status);
      for (const target of batch)
        publish(keyOf(target), guest ? 'guest' : 'unsaved');
    });
}

function watch(target: SaveTarget, listener: (state: State) => void) {
  const key = keyOf(target);
  if (!listeners.has(key)) listeners.set(key, new Set());
  listeners.get(key)!.add(listener);
  const state = known.get(key);
  if (state) listener(state);
  else {
    pending.push(target);
    if (!scheduled) {
      scheduled = true;
      queueMicrotask(flush);
    }
  }
  return () => {
    listeners.get(key)?.delete(listener);
  };
}

export function SaveButton({
  company,
  tea,
  name,
  variant = 'card',
}: SaveTarget & { name: string; variant?: 'card' | 'detail' }) {
  const router = useRouter();
  const target = { company, tea };
  const [state, setState] = useState<State>('unknown');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  useEffect(() => watch({ company, tea }, setState), [company, tea]);
  async function toggle() {
    if (busy) return;
    setProblem('');
    if (state === 'guest') {
      rememberPendingSave(target, window.location.pathname);
      router.push('/login');
      return;
    }
    setBusy(true);
    const path = tea
      ? `/me/saved/teas/${company}/${tea}`
      : `/me/saved/suppliers/${company}`;
    try {
      const result = await accountRequest<{ saved: boolean }>(
        path,
        state === 'saved' ? 'DELETE' : 'PUT',
        {},
      );
      publish(keyOf(target), result.saved ? 'saved' : 'unsaved');
    } catch (reason) {
      if (reason instanceof AccountError && reason.status === 401) {
        publish(keyOf(target), 'guest');
        rememberPendingSave(target, window.location.pathname);
        router.push('/login');
      } else
        setProblem(
          reason instanceof AccountError
            ? reason.message
            : 'This could not be saved. Please try again.',
        );
    } finally {
      setBusy(false);
    }
  }
  const saved = state === 'saved';
  const label = saved
    ? `Saved: ${name}. Remove from saved`
    : state === 'guest'
      ? `Sign in to save ${name}`
      : `Save ${name}`;
  return (
    <span className={styles.wrap} data-variant={variant}>
      <button
        type="button"
        className={styles.button}
        aria-pressed={state === 'guest' ? undefined : saved}
        aria-label={label}
        title={label}
        disabled={busy || state === 'unknown'}
        onClick={toggle}
      >
        <BookmarkSimple
          size={variant === 'detail' ? 18 : 16}
          weight={saved ? 'fill' : 'regular'}
          aria-hidden="true"
        />
        {variant === 'detail' && <span>{saved ? 'Saved' : 'Save'}</span>}
      </button>
      {problem && (
        <span role="alert" className={styles.problem}>
          {problem}
        </span>
      )}
    </span>
  );
}
