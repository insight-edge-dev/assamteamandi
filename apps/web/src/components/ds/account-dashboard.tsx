'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Buildings,
  CheckCircle,
  Circle,
  Coins,
  Factory,
  Key,
  Leaf,
  LockSimple,
  SealCheck,
  SignOut,
} from '@phosphor-icons/react/ssr';
import {
  AccountError,
  accountRequest,
  type AccountContext,
  resumableIntent,
  type AuthStatus,
  type Me,
} from '../../lib/account-api';
import styles from './account.module.css';
import { OverviewNav, OverviewSummary } from '../account/overview';
import ds from './ds.module.css';

const purposes: Record<string, string> = {
  SOURCING: 'Sourcing tea',
  TRADING: 'Trading or distribution',
  EXPORTING: 'Exporting',
  RESEARCH: 'Research and learning',
  OTHER: 'Other professional purpose',
};

function phoneOf(me: Me) {
  return me.phone ? `+${me.phone.replace(/^\+/, '')}` : '';
}

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0] ?? '')
    .join('')
    .toUpperCase();
}

/** Buyer account dashboard. Uses the same account APIs as the earlier page. */
export function AccountDashboard() {
  const router = useRouter();
  const [status, setStatus] = useState<AuthStatus | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [context, setContext] = useState<AccountContext>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [signedOut, setSignedOut] = useState<'' | 'required' | 'expired'>('');
  const alert = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    accountRequest<AccountContext>('/auth/context')
      .then(
        (value) =>
          active && setContext({ ...value, intentId: resumableIntent(value) }),
      )
      .catch(() => {});
    accountRequest<AuthStatus>('/auth/status')
      .then((value) => active && setStatus(value))
      .catch(() => {
        if (active)
          setError(
            'Account services could not be reached. Please try again shortly.',
          );
      });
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

  useEffect(() => {
    if (error) alert.current?.focus();
  }, [error]);

  const fail = (reason: unknown) =>
    setError(
      reason instanceof AccountError
        ? reason.message
        : 'We could not complete that request. Please try again.',
    );

  async function logout() {
    setBusy(true);
    setError('');
    try {
      await accountRequest('/auth/logout', 'POST', {});
      setMe(null);
      router.replace('/login');
      router.refresh();
    } catch (reason) {
      fail(reason);
    } finally {
      setBusy(false);
    }
  }

  const available = status ? status.authenticationAvailable === true : true;

  return (
    <div className={ds.root}>
      <section
        className={`${ds.container} ${styles.page}`}
        aria-labelledby="account-title"
      >
        <header className={styles.top}>
          <div className={styles.identity}>
            {me && (
              <span className={styles.avatar} aria-hidden="true">
                {initials(me.fullName || me.email)}
              </span>
            )}
            <div>
              <h1 id="account-title" className={styles.title}>
                Your account, at a glance.
              </h1>
              <p className={styles.who}>
                {me ? (
                  <>
                    <strong>{me.fullName}</strong>
                    <span>{me.email}</span>
                  </>
                ) : signedOut ? (
                  'Not signed in'
                ) : (
                  'Checking your session…'
                )}
              </p>
            </div>
          </div>
          {me && (
            <span
              className={ds.badge}
              data-tone={me.nextStep === 'ready' ? 'verified' : 'attention'}
            >
              {me.nextStep === 'ready' ? (
                <>
                  <SealCheck weight="fill" aria-hidden="true" /> Ready for
                  supplier contact
                </>
              ) : (
                'Account setup in progress'
              )}
            </span>
          )}
        </header>

        <div
          ref={alert}
          role={error ? 'alert' : undefined}
          tabIndex={-1}
          className={error ? `${styles.error} mt-4` : ''}
        >
          {error}
        </div>
        {status && !available && (
          <p role="status" className={`${styles.message} mt-4`}>
            <strong>Account services are not connected yet.</strong> You can
            keep browsing the marketplace.
          </p>
        )}

        {signedOut && available && (
          <SignedOut expired={signedOut === 'expired'} />
        )}
        {!me && !error && !signedOut && available && <DashboardSkeleton />}
        {me?.id && me.emailVerified && me.phoneVerified && (
          <div className="mt-5">
            <OverviewNav />
          </div>
        )}
        {me && (
          <Dashboard
            me={me}
            setMe={setMe}
            intentId={context.intentId}
            busy={busy}
            onLogout={logout}
            phoneOpen={status?.phoneVerificationAvailable !== false}
          />
        )}
      </section>
    </div>
  );
}

function Dashboard({
  me,
  setMe,
  intentId,
  busy,
  onLogout,
  phoneOpen,
}: {
  me: Me;
  setMe: (me: Me) => void;
  intentId: string | undefined;
  busy: boolean;
  onLogout: () => void;
  phoneOpen: boolean;
}) {
  const ready = me.nextStep === 'ready';
  const steps = [
    {
      done: me.emailVerified,
      title: 'Email confirmed',
      href: '/account/verify-email',
      action: 'Confirm email',
    },
    {
      done: me.phoneVerified,
      title: 'Phone confirmed',
      href: '/account/verify-phone',
      action: 'Confirm phone',
    },
    {
      done: Boolean(me.professionalProfile?.purpose),
      title: 'Professional purpose',
      href: '/account/professional-profile',
      action: 'Add purpose',
    },
  ];
  const completed = steps.filter((step) => step.done).length;
  // Early access: nobody can confirm a phone, so do not send them to try.
  const waiting = !me.phoneVerified && !phoneOpen;
  return (
    <div className={styles.layout}>
      <div className={styles.main}>
        <section
          className={styles.readiness}
          data-ready={ready ? '' : undefined}
          aria-labelledby="readiness-title"
        >
          <div className={styles.readinessHead}>
            <div>
              <h2 id="readiness-title">
                {ready
                  ? 'You can contact suppliers'
                  : waiting
                    ? 'Your account is ready for early access'
                    : 'Finish setup to contact suppliers'}
              </h2>
              <p>
                {ready
                  ? 'Suppliers never receive your details automatically.'
                  : waiting
                    ? 'Phone confirmation is not open yet. Supplier contact and saved lists open after it; browsing is open now.'
                    : 'Browsing stays open. Contact unlocks when all three steps are done.'}
              </p>
            </div>
            <div
              className={styles.meter}
              role="img"
              aria-label={`${completed} of ${steps.length} steps complete`}
            >
              {steps.map((step) => (
                <i key={step.title} data-done={step.done ? '' : undefined} />
              ))}
              <span>
                {completed} of {steps.length}
              </span>
            </div>
          </div>
          <ol className={styles.steps}>
            {steps.map((step) => (
              <li key={step.title} data-done={step.done ? '' : undefined}>
                {step.done ? (
                  <CheckCircle size={20} weight="fill" aria-hidden="true" />
                ) : (
                  <Circle size={20} aria-hidden="true" />
                )}
                <span>
                  {step.title}
                  <span className="sr-only">
                    {step.done ? ': complete' : ': not complete'}
                  </span>
                </span>
                {!step.done &&
                  (waiting && step.href !== '/account/verify-email' ? (
                    <span className={styles.stepLater}>Opens later</span>
                  ) : (
                    <Link href={step.href} className={styles.stepAction}>
                      {step.action} <ArrowRight size={14} aria-hidden="true" />
                    </Link>
                  ))}
              </li>
            ))}
          </ol>
        </section>

        {me.id && me.emailVerified && me.phoneVerified && <OverviewSummary />}

        {intentId && (
          <section className={styles.pending} aria-labelledby="pending-title">
            <div>
              <h2 id="pending-title">A supplier contact is waiting</h2>
              <p>
                You chose a contact option before signing in. It is kept for you
                in this browser.
              </p>
            </div>
            <Link
              href={`/contact/continue/${intentId}`}
              className={`${ds.btn} ${ds.primary}`}
            >
              Return to your contact selection
            </Link>
          </section>
        )}

        <section className={styles.panel} aria-labelledby="details-title">
          <div className={styles.section}>
            <h2 id="details-title" className={styles.sectionTitle}>
              Account
            </h2>
            <NameForm me={me} setMe={setMe} />
            <dl className={styles.contactRows}>
              <div>
                <dt>Email</dt>
                <dd>{me.email}</dd>
                <dd>
                  <Status done={me.emailVerified} />
                </dd>
              </div>
              <div>
                <dt>Phone</dt>
                <dd>{phoneOf(me) || 'Not added'}</dd>
                <dd>
                  <Status done={me.phoneVerified} later={!phoneOpen} />
                </dd>
              </div>
            </dl>
          </div>
          <ProfileSection me={me} setMe={setMe} />
        </section>
      </div>

      <aside className={styles.aside} aria-label="Account shortcuts">
        <section className={styles.panel} aria-labelledby="sourcing-title">
          <div className={styles.section}>
            <h2 id="sourcing-title" className={styles.sectionTitle}>
              Continue sourcing
            </h2>
            <nav aria-label="Marketplace shortcuts" className={styles.links}>
              <Link href="/companies">
                <Buildings size={20} aria-hidden="true" />
                <span>
                  <strong>Companies</strong>
                  <span>Manufacturers and trade partners</span>
                </span>
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
              <Link href="/teas">
                <Leaf size={20} aria-hidden="true" />
                <span>
                  <strong>Tea catalog</strong>
                  <span>Grades, processing and origin</span>
                </span>
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
              <Link href="/rates">
                <Coins size={20} aria-hidden="true" />
                <span>
                  <strong>Wholesale rates</strong>
                  <span>Supplier-declared quotes</span>
                </span>
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </nav>
          </div>
        </section>

        <section className={styles.panel} aria-labelledby="security-title">
          <div className={styles.section}>
            <h2 id="security-title" className={styles.sectionTitle}>
              Privacy and sign-in
            </h2>
            <p className={styles.note}>
              <LockSimple size={18} aria-hidden="true" />
              Your email and phone stay private. Choosing a supplier contact
              option never shares your account details automatically.
            </p>
            <div className={styles.actions}>
              <Link
                href={ready ? '/account/security' : '/account/recovery'}
                className={`${ds.btn} ${ds.secondary}`}
              >
                <Key size={16} aria-hidden="true" />{' '}
                {ready ? 'Security settings' : 'Reset password'}
              </Link>
              <button
                type="button"
                disabled={busy}
                onClick={onLogout}
                className={`${ds.btn} ${ds.secondary}`}
              >
                <SignOut size={16} aria-hidden="true" />
                Sign out
              </button>
            </div>
          </div>
        </section>

        <Link href="/studio" prefetch={false} className={styles.studio}>
          <Factory size={20} aria-hidden="true" />
          <span>
            <strong>Represent a tea business?</strong>
            <span>Open Manufacturer Studio</span>
          </span>
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </aside>
    </div>
  );
}

/** Warn before leaving the page while a form has unsaved edits. */
function useLeaveGuard(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
}

export function NameForm({ me, setMe }: { me: Me; setMe: (me: Me) => void }) {
  const [busy, setBusy] = useState(false);
  const [value, setValue] = useState(me.fullName);
  const [message, setMessage] = useState('');
  const [problem, setProblem] = useState('');
  const dirty = value.trim() !== me.fullName.trim();
  // Without an account record, saving the name creates it, even if unchanged.
  const canSave = dirty || !me.id;
  useLeaveGuard(dirty);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !canSave) return;
    setBusy(true);
    setMessage('');
    setProblem('');
    try {
      const actor = await accountRequest<Me>(
        me.id ? '/me' : '/me/bootstrap',
        me.id ? 'PATCH' : 'POST',
        { fullName: value.trim() },
      );
      setMe(actor);
      setValue(actor.fullName);
      setMessage('Your name has been saved.');
    } catch (reason) {
      setProblem(
        reason instanceof AccountError
          ? reason.message
          : 'Your name could not be saved. Please try again.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={save} className={styles.nameForm} aria-busy={busy}>
      <label htmlFor="fullName" className={ds.label}>
        Full name
      </label>
      <div className={styles.inline}>
        <input
          id="fullName"
          name="fullName"
          autoComplete="name"
          required
          minLength={2}
          maxLength={120}
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            setMessage('');
          }}
          className={ds.input}
        />
        <button
          type="submit"
          disabled={busy || !canSave}
          className={`${ds.btn} ${ds.primary}`}
        >
          {busy ? 'Saving…' : 'Save name'}
        </button>
      </div>
      {dirty && !busy && (
        <p className={styles.dirty}>
          Unsaved change.{' '}
          <button type="button" onClick={() => setValue(me.fullName)}>
            Undo
          </button>
        </p>
      )}
      {message && (
        <p role="status" className={styles.message}>
          {message}
        </p>
      )}
      {problem && (
        <p role="alert" className={styles.error}>
          {problem}
        </p>
      )}
    </form>
  );
}

export function ProfileSection({
  me,
  setMe,
}: {
  me: Me;
  setMe: (me: Me) => void;
}) {
  const profile = me.professionalProfile;
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [message, setMessage] = useState('');
  const [problem, setProblem] = useState('');
  const editButton = useRef<HTMLButtonElement>(null);
  const firstField = useRef<HTMLSelectElement>(null);
  const canEdit = Boolean(me.id);
  useLeaveGuard(editing && dirty);
  useEffect(() => {
    if (editing) firstField.current?.focus();
  }, [editing]);
  function close() {
    setEditing(false);
    setDirty(false);
    setConfirmDiscard(false);
    setProblem('');
    requestAnimationFrame(() => editButton.current?.focus());
  }
  function cancel() {
    if (dirty && !confirmDiscard) setConfirmDiscard(true);
    else close();
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage('');
    setProblem('');
    try {
      const actor = await accountRequest<Me>(
        '/me/professional-profile',
        'PUT',
        Object.fromEntries(new FormData(event.currentTarget)),
      );
      setMe(actor);
      close();
      setMessage('Your professional profile has been saved.');
    } catch (reason) {
      setProblem(
        reason instanceof AccountError
          ? reason.message
          : 'Your profile could not be saved. Your changes are still here; please try again.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={styles.section} id="professional-profile">
      <div className={styles.sectionHead}>
        <h2 className={styles.sectionTitle}>Professional profile</h2>
        {canEdit && !editing && (
          <button
            ref={editButton}
            type="button"
            onClick={() => {
              setMessage('');
              setEditing(true);
            }}
            className={`${ds.btn} ${ds.ghost} ${styles.small}`}
          >
            {profile ? 'Edit' : 'Add details'}
            <span className="sr-only"> professional profile</span>
          </button>
        )}
      </div>
      {editing ? (
        <form
          onSubmit={save}
          onInput={() => {
            setDirty(true);
            setConfirmDiscard(false);
          }}
          onChange={() => setDirty(true)}
          className={styles.profileForm}
          aria-busy={busy}
        >
          <div className={styles.field}>
            <label htmlFor="purpose" className={ds.label}>
              What brings you to the tea trade?
            </label>
            <select
              ref={firstField}
              id="purpose"
              name="purpose"
              required
              defaultValue={profile?.purpose ?? ''}
              className={ds.input}
            >
              <option value="" disabled>
                Choose your purpose
              </option>
              {Object.entries(purposes).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className={styles.field}>
            <label htmlFor="companyName" className={ds.label}>
              Company <span className={styles.optional}>Optional</span>
            </label>
            <input
              id="companyName"
              name="companyName"
              autoComplete="organization"
              maxLength={160}
              defaultValue={profile?.companyName ?? ''}
              className={ds.input}
            />
          </div>
          <div className={styles.field}>
            <label htmlFor="city" className={ds.label}>
              City <span className={styles.optional}>Optional</span>
            </label>
            <input
              id="city"
              name="city"
              autoComplete="address-level2"
              maxLength={120}
              defaultValue={profile?.city ?? ''}
              className={ds.input}
            />
          </div>
          <p className={styles.hint}>
            Purpose is required before your first supplier contact. Company and
            city are optional and do not grant business verification.
          </p>
          {problem && (
            <p role="alert" className={styles.error}>
              {problem}
            </p>
          )}
          {confirmDiscard && (
            <p role="alert" className={styles.discard}>
              You have unsaved changes. Select Discard changes to drop them, or
              save your profile.
            </p>
          )}
          <div className={styles.formActions}>
            <button
              type="submit"
              disabled={busy}
              className={`${ds.btn} ${ds.primary}`}
            >
              {busy ? 'Saving…' : 'Save profile'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={cancel}
              className={`${ds.btn} ${ds.ghost}`}
            >
              {confirmDiscard ? 'Discard changes' : 'Cancel'}
            </button>
          </div>
        </form>
      ) : (
        <dl className={styles.profileFacts}>
          <div>
            <dt>Purpose</dt>
            <dd data-empty={profile ? undefined : ''}>
              {profile ? purposes[profile.purpose] : 'Not added yet'}
            </dd>
          </div>
          <div>
            <dt>Company</dt>
            <dd data-empty={profile?.companyName ? undefined : ''}>
              {profile?.companyName || 'Not provided'}
            </dd>
          </div>
          <div>
            <dt>City</dt>
            <dd data-empty={profile?.city ? undefined : ''}>
              {profile?.city || 'Not provided'}
            </dd>
          </div>
        </dl>
      )}
      {message && (
        <p role="status" className={styles.message}>
          {message}
        </p>
      )}
      {!canEdit && (
        <p className={styles.hint}>
          Save your name above to create your account record, then add your
          professional details.
        </p>
      )}
    </div>
  );
}

export function Status({
  done,
  later = false,
}: {
  done: boolean;
  /** The step cannot be taken yet, so it must not read as a demand. */
  later?: boolean;
}) {
  return done ? (
    <span className={ds.badge} data-tone="verified">
      <SealCheck weight="fill" aria-hidden="true" /> Confirmed
    </span>
  ) : (
    <span className={ds.badge} data-tone={later ? undefined : 'attention'}>
      {later ? 'Opens later' : 'Confirmation required'}
    </span>
  );
}

export function SignedOut({ expired }: { expired: boolean }) {
  return (
    <section className={styles.signedOut} aria-labelledby="signed-out-title">
      <span className={styles.signedOutIcon} aria-hidden="true">
        <LockSimple size={22} />
      </span>
      <div>
        <h2 id="signed-out-title">
          {expired ? 'Your session has ended' : 'Sign in to view your account'}
        </h2>
        <p>
          {expired
            ? 'For your security, sessions end after a period of inactivity. Sign in again to continue.'
            : 'Your account shows your verification steps, professional profile and any supplier contact you started.'}
        </p>
        <div className={styles.signedOutActions}>
          <Link href="/login" className={`${ds.btn} ${ds.primary}`}>
            Sign in
          </Link>
          <Link href="/register" className={`${ds.btn} ${ds.secondary}`}>
            Create an account
          </Link>
        </div>
      </div>
    </section>
  );
}

export function DashboardSkeleton() {
  return (
    <div role="status" aria-busy="true" className="mt-6 grid gap-3">
      <span className="sr-only">Loading your account…</span>
      <i
        aria-hidden="true"
        className={ds.skeleton}
        style={{ height: '8rem', borderRadius: '1.25rem' }}
      />
      <div aria-hidden="true" className="grid gap-3 md:grid-cols-[1fr_20rem]">
        <i
          className={ds.skeleton}
          style={{ height: '20rem', borderRadius: '1rem' }}
        />
        <i
          className={ds.skeleton}
          style={{ height: '14rem', borderRadius: '1rem' }}
        />
      </div>
    </div>
  );
}
