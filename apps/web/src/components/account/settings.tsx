'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { AccountError, accountRequest, type Me } from '../../lib/account-api';
import { NameForm, ProfileSection, Status } from '../ds/account-dashboard';
import { Field, TextInput } from '../ds/form';
import ds from '../ds/ds.module.css';
import account from '../ds/account.module.css';
import {
  dateTime,
  Loading,
  LoadError,
  notificationsChanged,
  useResource,
} from './account-hub';
import styles from './hub.module.css';

const problemOf = (reason: unknown, fallback: string) => {
  if (reason instanceof AccountError && reason.code === 'AUTH_REJECTED')
    return 'Your current password was not recognised.';
  return reason instanceof AccountError ? reason.message : fallback;
};

function Feedback({ message, problem }: { message: string; problem: string }) {
  return (
    <>
      {message && (
        <p role="status" className={account.message}>
          {message}
        </p>
      )}
      {problem && (
        <p role="alert" className={account.error}>
          {problem}
        </p>
      )}
    </>
  );
}

export function ProfileSettings({
  me,
  setMe,
}: {
  me: Me;
  setMe: (me: Me) => void;
}) {
  return (
    <>
      <section className={styles.card} aria-labelledby="name-title">
        <h2 id="name-title">Your name</h2>
        <NameForm me={me} setMe={setMe} />
      </section>
      <section className={`${account.panel}`}>
        <ProfileSection me={me} setMe={setMe} />
      </section>
      <section className={styles.card} aria-labelledby="identity-title">
        <h2 id="identity-title">Email and phone</h2>
        <dl className={styles.facts}>
          <div>
            <dt>Email</dt>
            <dd>
              {me.email} <Status done={me.emailVerified} />
            </dd>
          </div>
          <div>
            <dt>Phone</dt>
            <dd>
              {me.phone} <Status done={me.phoneVerified} />
            </dd>
          </div>
        </dl>
        <p className={account.hint}>
          Change your phone number or sign-in email from Security. A new email
          takes over only after you confirm it from that inbox.
        </p>
      </section>
    </>
  );
}

type Security = {
  emailVerified: boolean;
  phoneVerified: boolean;
  emailChange: 'available';
  pendingEmailChange: { email: string; expiresAt: string } | null;
  sessions: {
    id: string;
    kind: 'browser' | 'app';
    current: boolean;
    createdAt: string;
    lastActiveAt: string | null;
    expiresAt: string;
  }[];
  events: { type: string; createdAt: string }[];
};

const eventLabels: Record<string, string> = {
  PASSWORD_CHANGED: 'Password changed',
  PHONE_CHANGED: 'Phone number changed',
  SESSION_REVOKED: 'A session was signed out',
  OTHER_SESSIONS_REVOKED: 'Other sessions were signed out',
  DELETION_REQUESTED: 'Account deletion requested',
  EMAIL_VERIFIED_ELSEWHERE: 'Email confirmed in another browser',
  EMAIL_CHANGE_REQUESTED: 'Email change requested',
  EMAIL_CHANGED: 'Sign-in email changed',
};

export function SecuritySettings({ me }: { me: Me }) {
  const { data, error, reload } = useResource<Security>('/me/security');
  return (
    <>
      <PasswordForm onChanged={reload} />
      <PhoneForm me={me} onChanged={reload} />
      <section className={styles.card} aria-labelledby="sessions-title">
        <h2 id="sessions-title">Where you are signed in</h2>
        <p>
          Sessions are listed by type and time only. No device name, location or
          fingerprint is recorded.
        </p>
        {error ? (
          <LoadError message={error} onRetry={reload} />
        ) : !data ? (
          <Loading label="Loading sessions…" />
        ) : (
          <Sessions data={data} onChanged={reload} />
        )}
      </section>
      <EmailForm
        me={me}
        pending={data?.pendingEmailChange}
        onChanged={reload}
      />
      {data && data.events.length > 0 && (
        <section className={styles.card} aria-labelledby="events-title">
          <h2 id="events-title">Recent security changes</h2>
          <ul className={styles.ledger}>
            {data.events.map((event, index) => (
              <li key={`${event.createdAt}-${index}`} className={styles.row}>
                <span className={styles.rowTitle}>
                  {eventLabels[event.type] ?? event.type}
                </span>
                <time className={styles.rowMeta} dateTime={event.createdAt}>
                  {dateTime(event.createdAt)}
                </time>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function PasswordForm({ onChanged }: { onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [problem, setProblem] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    setMessage('');
    setProblem('');
    if (values.get('newPassword') !== values.get('confirmPassword')) {
      setProblem('The new password and its confirmation do not match.');
      return;
    }
    setBusy(true);
    try {
      const result = await accountRequest<{ message: string }>(
        '/me/security/password',
        'POST',
        {
          currentPassword: values.get('currentPassword'),
          newPassword: values.get('newPassword'),
          signOutOtherSessions: values.get('signOutOthers') === 'on',
        },
      );
      form.reset();
      setMessage(result.message);
      notificationsChanged();
      onChanged();
    } catch (reason) {
      setProblem(problemOf(reason, 'Your password could not be changed.'));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className={styles.card} aria-labelledby="password-title">
      <h2 id="password-title">Change password</h2>
      <form onSubmit={submit} className={styles.form} aria-busy={busy}>
        <Field label="Current password" name="currentPassword">
          <TextInput
            id="currentPassword"
            name="currentPassword"
            type="password"
            autoComplete="current-password"
            required
            maxLength={128}
          />
        </Field>
        <Field
          label="New password"
          name="newPassword"
          hint="At least 12 characters."
        >
          <TextInput
            id="newPassword"
            name="newPassword"
            type="password"
            autoComplete="new-password"
            required
            minLength={12}
            maxLength={128}
            aria-describedby="newPassword-hint"
          />
        </Field>
        <Field label="Confirm new password" name="confirmPassword">
          <TextInput
            id="confirmPassword"
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            required
            minLength={12}
            maxLength={128}
          />
        </Field>
        <label className={styles.check}>
          <input type="checkbox" name="signOutOthers" defaultChecked />
          <span>
            Sign out every other browser and app
            <small>Recommended if you think someone else knows it.</small>
          </span>
        </label>
        <Feedback message={message} problem={problem} />
        <div>
          <button
            type="submit"
            disabled={busy}
            className={`${ds.btn} ${ds.primary}`}
          >
            {busy ? 'Changing…' : 'Change password'}
          </button>
        </div>
      </form>
    </section>
  );
}

function EmailForm({
  me,
  pending,
  onChanged,
}: {
  me: Me;
  pending: Security['pendingEmailChange'] | undefined;
  onChanged: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [problem, setProblem] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    setBusy(true);
    setMessage('');
    setProblem('');
    try {
      const result = await accountRequest<{ message: string }>(
        '/me/security/email/request',
        'POST',
        {
          currentPassword: values.get('currentPassword'),
          newEmail: values.get('newEmail'),
        },
      );
      form.reset();
      setMessage(result.message);
      onChanged();
    } catch (reason) {
      setProblem(problemOf(reason, 'The email change could not be started.'));
    } finally {
      setBusy(false);
    }
  }
  async function cancel() {
    if (busy) return;
    setBusy(true);
    setMessage('');
    setProblem('');
    try {
      const result = await accountRequest<{ message: string }>(
        '/me/security/email/cancel',
        'POST',
        {},
      );
      setMessage(result.message);
      onChanged();
    } catch (reason) {
      setProblem(problemOf(reason, 'The change could not be cancelled.'));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className={styles.card} aria-labelledby="email-title">
      <h2 id="email-title">Change sign-in email</h2>
      <p>
        Current email: <strong>{me.email}</strong>. It stays in use until you
        open the confirmation link we send to the new address. We also tell this
        address about the change.
      </p>
      {pending && (
        <div className={styles.pending} role="status">
          <p>
            Waiting for confirmation from <strong>{pending.email}</strong>. The
            link expires {dateTime(pending.expiresAt)}.
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={cancel}
            className={`${ds.btn} ${ds.secondary}`}
          >
            Cancel email change
          </button>
        </div>
      )}
      <form onSubmit={submit} className={styles.form} aria-busy={busy}>
        <Field label="New email address" name="newEmail">
          <TextInput
            id="newEmail"
            name="newEmail"
            type="email"
            autoComplete="email"
            required
            maxLength={254}
            spellCheck={false}
            autoCapitalize="none"
          />
        </Field>
        <Field label="Current password" name="emailCurrentPassword">
          <TextInput
            id="emailCurrentPassword"
            name="currentPassword"
            type="password"
            autoComplete="current-password"
            required
            maxLength={128}
          />
        </Field>
        <Feedback message={message} problem={problem} />
        <div>
          <button
            type="submit"
            disabled={busy}
            className={`${ds.btn} ${ds.primary}`}
          >
            {busy ? 'Sending…' : 'Send confirmation link'}
          </button>
        </div>
      </form>
    </section>
  );
}

function PhoneForm({ me, onChanged }: { me: Me; onChanged: () => void }) {
  const router = useRouter();
  const [stage, setStage] = useState<'idle' | 'code'>('idle');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [problem, setProblem] = useState('');
  async function request(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const values = new FormData(event.currentTarget);
    const next = String(values.get('phone') ?? '');
    setBusy(true);
    setMessage('');
    setProblem('');
    try {
      const result = await accountRequest<{ message: string }>(
        '/me/security/phone/request',
        'POST',
        { currentPassword: values.get('currentPassword'), phone: next },
      );
      setPhone(next);
      setStage('code');
      setMessage(result.message);
    } catch (reason) {
      setProblem(problemOf(reason, 'A code could not be sent.'));
    } finally {
      setBusy(false);
    }
  }
  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const values = new FormData(event.currentTarget);
    setBusy(true);
    setMessage('');
    setProblem('');
    try {
      const result = await accountRequest<{ message: string }>(
        '/me/security/phone/verify',
        'POST',
        { phone, code: values.get('code') },
      );
      setStage('idle');
      setMessage(result.message);
      notificationsChanged();
      onChanged();
      router.refresh();
    } catch (reason) {
      setProblem(problemOf(reason, 'The number could not be changed.'));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className={styles.card} aria-labelledby="phone-title">
      <h2 id="phone-title">Change phone number</h2>
      <p>
        Current number: <strong>{me.phone}</strong>. It stays active until the
        new number is confirmed with the code we send to it.
      </p>
      {stage === 'idle' ? (
        <form
          key="request"
          onSubmit={request}
          className={styles.form}
          aria-busy={busy}
        >
          <Field
            label="New Indian mobile number"
            name="phone"
            hint="For example +91 98765 43210."
          >
            <TextInput
              id="phone"
              name="phone"
              type="tel"
              autoComplete="tel"
              inputMode="tel"
              required
              maxLength={20}
              aria-describedby="phone-hint"
            />
          </Field>
          <Field label="Current password" name="phoneCurrentPassword">
            <TextInput
              id="phoneCurrentPassword"
              name="currentPassword"
              type="password"
              autoComplete="current-password"
              required
              maxLength={128}
            />
          </Field>
          <Feedback message={message} problem={problem} />
          <div>
            <button
              type="submit"
              disabled={busy}
              className={`${ds.btn} ${ds.primary}`}
            >
              {busy ? 'Sending…' : 'Send code to new number'}
            </button>
          </div>
        </form>
      ) : (
        <form
          key="code"
          onSubmit={verify}
          className={styles.form}
          aria-busy={busy}
        >
          <Field
            label="Six-digit code"
            name="phoneCode"
            hint={`Sent to ${phone}. Codes expire after 10 minutes.`}
          >
            <TextInput
              id="phoneCode"
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              required
              minLength={6}
              maxLength={6}
              aria-describedby="phoneCode-hint"
            />
          </Field>
          <Feedback message={message} problem={problem} />
          <div className={account.formActions}>
            <button
              type="submit"
              disabled={busy}
              className={`${ds.btn} ${ds.primary}`}
            >
              {busy ? 'Confirming…' : 'Confirm new number'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setStage('idle');
                setMessage('');
                setProblem('');
              }}
              className={`${ds.btn} ${ds.secondary}`}
            >
              Cancel
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

function Sessions({
  data,
  onChanged,
}: {
  data: Security;
  onChanged: () => void;
}) {
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [problem, setProblem] = useState('');
  async function act(key: string, path: string) {
    setBusy(key);
    setMessage('');
    setProblem('');
    try {
      const result = await accountRequest<{ message: string }>(
        path,
        'POST',
        {},
      );
      setMessage(result.message);
      notificationsChanged();
      onChanged();
    } catch (reason) {
      setProblem(problemOf(reason, 'The session could not be signed out.'));
    } finally {
      setBusy('');
    }
  }
  const others = data.sessions.filter((session) => !session.current);
  return (
    <>
      <ul className={styles.ledger} aria-label="Active sessions">
        {data.sessions.map((session) => (
          <li key={session.id} className={styles.row}>
            <div className={styles.rowMain}>
              <span className={styles.rowTitle}>
                {session.kind === 'app' ? 'Mobile app' : 'Web browser'}
                {session.current && (
                  <span className={styles.tag}> This session</span>
                )}
              </span>
              <span className={styles.rowMeta}>
                <span>Signed in {dateTime(session.createdAt)}</span>
                {session.lastActiveAt && (
                  <span>Last active {dateTime(session.lastActiveAt)}</span>
                )}
                <span>Ends by {dateTime(session.expiresAt)}</span>
              </span>
            </div>
            {!session.current && (
              <div className={styles.rowActions}>
                <button
                  type="button"
                  disabled={Boolean(busy)}
                  onClick={() =>
                    act(
                      session.id,
                      `/me/security/sessions/${encodeURIComponent(session.id)}/revoke`,
                    )
                  }
                  className={`${ds.btn} ${ds.secondary}`}
                >
                  Sign out
                  <span className="sr-only">
                    {' '}
                    {session.kind === 'app' ? 'mobile app' : 'web browser'}{' '}
                    session from {dateTime(session.createdAt)}
                  </span>
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
      <Feedback message={message} problem={problem} />
      {others.length > 0 && (
        <div>
          <button
            type="button"
            disabled={Boolean(busy)}
            onClick={() => act('others', '/me/security/sessions/revoke-others')}
            className={`${ds.btn} ${ds.secondary}`}
          >
            Sign out all other sessions
          </button>
        </div>
      )}
    </>
  );
}

type Preferences = {
  security: true;
  account: true;
  productUpdates: boolean;
  educationalUpdates: boolean;
};

export function PreferenceSettings() {
  const { data, error, reload, setData } = useResource<Preferences>(
    '/me/notification-preferences',
  );
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [problem, setProblem] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const values = new FormData(event.currentTarget);
    setBusy(true);
    setMessage('');
    setProblem('');
    try {
      const saved = await accountRequest<Preferences>(
        '/me/notification-preferences',
        'PUT',
        {
          productUpdates: values.get('productUpdates') === 'on',
          educationalUpdates: values.get('educationalUpdates') === 'on',
        },
      );
      setData(saved);
      setMessage('Your preferences have been saved.');
    } catch (reason) {
      setProblem(problemOf(reason, 'Your preferences could not be saved.'));
    } finally {
      setBusy(false);
    }
  }
  if (error) return <LoadError message={error} onRetry={reload} />;
  if (!data) return <Loading label="Loading preferences…" />;
  return (
    <section className={styles.card} aria-labelledby="prefs-title">
      <h2 id="prefs-title">What we may notify you about</h2>
      <form onSubmit={submit} className={styles.form} aria-busy={busy}>
        <label className={styles.check}>
          <input type="checkbox" checked disabled />
          <span>
            Security notices
            <small>
              Password, phone, session and deletion changes. Always on, by
              notification and email.
            </small>
          </span>
        </label>
        <label className={styles.check}>
          <input type="checkbox" checked disabled />
          <span>
            Account notices
            <small>
              Verification and the status of any business you manage. Always on.
            </small>
          </span>
        </label>
        <label className={styles.check}>
          <input
            type="checkbox"
            name="productUpdates"
            defaultChecked={data.productUpdates}
          />
          <span>
            Product updates
            <small>New Marketplace features. Off unless you choose it.</small>
          </span>
        </label>
        <label className={styles.check}>
          <input
            type="checkbox"
            name="educationalUpdates"
            defaultChecked={data.educationalUpdates}
          />
          <span>
            Knowledge Hub updates
            <small>
              New tea guides and articles. Off unless you choose it.
            </small>
          </span>
        </label>
        <p className={account.hint}>
          Optional updates appear in your notifications only. We do not send
          bulk or marketing email.
        </p>
        <Feedback message={message} problem={problem} />
        <div>
          <button
            type="submit"
            disabled={busy}
            className={`${ds.btn} ${ds.primary}`}
          >
            {busy ? 'Saving…' : 'Save preferences'}
          </button>
        </div>
      </form>
    </section>
  );
}

type Deletion = {
  eligible: boolean;
  blockers: string[];
  confirmation: string;
};

export function PrivacySettings() {
  const router = useRouter();
  const { data, error, reload } = useResource<Deletion>('/me/deletion');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const values = new FormData(event.currentTarget);
    setBusy(true);
    setProblem('');
    try {
      await accountRequest('/me/deletion', 'POST', {
        currentPassword: values.get('currentPassword'),
        confirmation: values.get('confirmation'),
      });
      router.replace('/account/deletion-requested');
      router.refresh();
    } catch (reason) {
      setProblem(problemOf(reason, 'The request could not be recorded.'));
      setBusy(false);
    }
  }
  return (
    <>
      <section className={styles.card} aria-labelledby="privacy-title">
        <h2 id="privacy-title">How your details are used</h2>
        <p>
          Your email and phone are never sent to suppliers. Opening a contact
          option takes you to the supplier’s own WhatsApp, phone, email or
          website; the platform records only that the option was opened.
        </p>
      </section>
      <section
        className={`${styles.card} ${styles.danger}`}
        aria-labelledby="delete-title"
      >
        <h2 id="delete-title">Request account deletion</h2>
        <p>
          A request signs you out everywhere and closes access to this account
          straight away. The request is then processed by the platform team; it
          is not an instant, permanent erasure.
        </p>
        <ul className={styles.rowText}>
          <li>
            Saved suppliers, saved teas and preferences stay hidden until the
            request is processed.
          </li>
          <li>
            Your contact clicks remain in suppliers’ click counts without your
            details being shown to them.
          </li>
          <li>You can contact platform support before processing to cancel.</li>
        </ul>
        {error ? (
          <LoadError message={error} onRetry={reload} />
        ) : !data ? (
          <Loading label="Checking deletion eligibility…" />
        ) : !data.eligible ? (
          <p className={styles.note}>
            {data.blockers.includes('ORGANIZATION_MEMBERSHIP')
              ? 'This account belongs to a business in Manufacturer Studio. Contact platform support to transfer or close the business first. '
              : ''}
            {data.blockers.includes('ADMIN_ACCESS')
              ? 'This account has administrator access, which must be revoked first.'
              : ''}
          </p>
        ) : (
          <form onSubmit={submit} className={styles.form} aria-busy={busy}>
            <Field
              label={`Type ${data.confirmation} to confirm`}
              name="confirmation"
            >
              <TextInput
                id="confirmation"
                name="confirmation"
                required
                autoComplete="off"
                spellCheck={false}
                maxLength={40}
              />
            </Field>
            <Field label="Current password" name="deleteCurrentPassword">
              <TextInput
                id="deleteCurrentPassword"
                name="currentPassword"
                type="password"
                autoComplete="current-password"
                required
                maxLength={128}
              />
            </Field>
            {problem && (
              <p role="alert" className={account.error}>
                {problem}
              </p>
            )}
            <div>
              <button
                type="submit"
                disabled={busy}
                className={`${ds.btn} ${styles.dangerButton}`}
              >
                {busy ? 'Recording…' : 'Request deletion'}
              </button>
            </div>
          </form>
        )}
      </section>
    </>
  );
}
