'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { AccountError, accountRequest } from '../../lib/account-api';
import { Alert } from '../ds/form';
import ds from '../ds/ds.module.css';
import account from '../ds/account.module.css';

/**
 * Opens the link sent to a new sign-in address (S82). The token arrives in
 * the URL fragment, is removed from the address bar at once, and is sent
 * only when the person presses Confirm, so link scanners that fetch the
 * page change nothing.
 */
export function EmailChangeConfirm() {
  const [token, setToken] = useState('');
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');
  const [problem, setProblem] = useState('');
  const alert = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function consume() {
      const value = new URLSearchParams(window.location.hash.slice(1)).get(
        'token',
      );
      // No token, or a malformed one: explain instead of showing nothing.
      if (!value || !/^[A-Za-z0-9_.-]{20,2048}$/.test(value)) {
        setMissing(true);
        return;
      }
      setProblem('');
      setDone('');
      setMissing(false);
      setToken(value);
      window.history.replaceState(
        window.history.state,
        '',
        window.location.pathname + window.location.search,
      );
    }
    consume();
    window.addEventListener('hashchange', consume);
    return () => window.removeEventListener('hashchange', consume);
  }, []);

  useEffect(() => {
    if (problem || done) alert.current?.focus();
  }, [problem, done]);

  async function confirm() {
    if (busy || !token) return;
    setBusy(true);
    setProblem('');
    try {
      const result = await accountRequest<{ message: string }>(
        '/auth/email-change/confirm-link',
        'POST',
        { token },
      );
      setDone(result.message);
      setToken('');
    } catch (reason) {
      setProblem(
        reason instanceof AccountError
          ? reason.message
          : 'The email change could not be confirmed.',
      );
      // A refused link cannot be retried; only a new request helps.
      setToken('');
    } finally {
      setBusy(false);
    }
  }

  if (done)
    return (
      <Alert ref={alert} tone="success" title="Sign-in email changed">
        <p>{done}</p>
        <p>
          <Link href="/account/security">Review your account security</Link>
        </p>
      </Alert>
    );
  if (problem)
    return (
      <Alert ref={alert} tone="error" title="This link cannot be used">
        <p>{problem}</p>
        <p>
          <Link href="/account/security">Go to account security</Link>
        </p>
      </Alert>
    );
  if (!token)
    return missing ? (
      <Alert tone="info" title="Open the link from your email">
        Use the confirmation link we sent to your new email address. It works
        once and expires after 30 minutes.
      </Alert>
    ) : null;
  return (
    <div className={account.formActions}>
      <button
        type="button"
        onClick={confirm}
        disabled={busy}
        className={`${ds.btn} ${ds.primary}`}
      >
        {busy ? 'Confirming…' : 'Confirm new email'}
      </button>
    </div>
  );
}
