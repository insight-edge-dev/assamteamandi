'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowClockwise,
  EnvelopeSimpleOpen,
  Key,
} from '@phosphor-icons/react/ssr';
import {
  AccountError,
  accountRequest,
  restoredAccountPage,
  type AccountContext,
  type AuthStatus,
  type Me,
} from '../lib/account-api';
import {
  Alert,
  CodeField,
  Field,
  PasswordField,
  Spinner,
  TextInput,
  type Tone,
} from './ds/form';
import ds from './ds/ds.module.css';
import styles from './ds/auth.module.css';

export type AccountMode =
  | 'register'
  | 'login'
  | 'verify-email'
  | 'verify-phone'
  | 'recovery'
  | 'reset-password'
  | 'professional-profile';

type Problem = {
  tone: Tone;
  title: string;
  body?: string;
  signIn?: boolean;
  recover?: boolean;
  retry?: { href: string; label: string };
};

/*
 * One-shot success notices shown on the sign-in page after a confirmed API
 * result. They live in sessionStorage, so a crafted URL cannot fake them.
 */
const NOTICE_KEY = 'atm:auth-notice';
const notices: Record<string, { title: string; body: string }> = {
  'email-confirmed': {
    title: 'Email confirmed',
    body: 'Sign in to continue. Phone confirmation is the next step.',
  },
  'password-updated': {
    title: 'Password updated',
    body: 'Sign in with your new password.',
  },
};
function leaveNotice(key: keyof typeof notices) {
  try {
    sessionStorage.setItem(NOTICE_KEY, key);
  } catch {
    /* Storage can be unavailable; the redirect still happens. */
  }
}
function takeNotice() {
  try {
    const key = sessionStorage.getItem(NOTICE_KEY);
    sessionStorage.removeItem(NOTICE_KEY);
    return key ? (notices[key] ?? null) : null;
  } catch {
    return null;
  }
}

function describe(
  reason: unknown,
  mode: AccountMode,
  linkFlow: boolean,
): Problem {
  if (!(reason instanceof AccountError))
    return {
      tone: 'error',
      title: 'That did not go through',
      body: 'We could not complete that request. Please try again.',
    };
  switch (reason.code) {
    case 'AUTH_PROVIDER_UNAVAILABLE':
      return {
        tone: 'offline',
        title: 'Account services are unavailable',
        body: 'We could not reach the account service. Please try again in a moment.',
      };
    case 'AUTH_RATE_LIMITED':
    case 'RATE_LIMITED':
      return {
        tone: 'warning',
        title: 'Too many attempts',
        body: 'For your security, please wait about a minute before trying again.',
      };
    case 'OTP_THROTTLED':
      return {
        tone: 'warning',
        title: 'Please wait before requesting another code',
        body: reason.message,
      };
    case 'SESSION_EXPIRED':
      return {
        tone: 'error',
        title: 'Your session has ended',
        body: 'Sign in again to continue where you left off.',
        signIn: true,
      };
    case 'AUTH_REQUIRED':
      return {
        tone: 'error',
        title: 'Sign in to continue',
        body: 'This step needs a signed-in account.',
        signIn: true,
      };
    case 'CSRF_REJECTED':
      return {
        tone: 'error',
        title: 'This form has expired',
        body: 'Reload the page and try again.',
      };
    case 'OTP_INVALID':
      return {
        tone: 'error',
        title: 'Code invalid or expired',
        body: reason.message,
      };
    case 'AUTH_REJECTED':
      if (mode === 'login')
        return {
          tone: 'error',
          title: 'Email or password not recognised',
          body: 'Check both and try again. If you have forgotten your password, you can reset it.',
          recover: true,
        };
      if (linkFlow)
        return {
          tone: 'error',
          title: 'This link is invalid or has expired',
          body: 'Each link works once and expires after a while. Request a new one to continue.',
          retry:
            mode === 'reset-password'
              ? {
                  href: '/account/recovery',
                  label: 'Request a new recovery link',
                }
              : { href: '/account/verify-email', label: 'Request a new link' },
        };
      if (mode === 'verify-email' || mode === 'reset-password')
        return {
          tone: 'error',
          title: 'That code could not be confirmed',
          body: 'Check the code, or request a new one if it has expired.',
        };
      break;
  }
  return {
    tone: 'error',
    title: 'We couldn’t complete that',
    body: reason.message,
  };
}

const submitLabels: Record<AccountMode, [idle: string, busy: string]> = {
  register: ['Create account', 'Creating account…'],
  login: ['Sign in', 'Signing in…'],
  'verify-email': ['Confirm email', 'Confirming…'],
  'verify-phone': ['Confirm phone', 'Confirming…'],
  recovery: ['', 'Sending…'],
  'reset-password': ['Set new password', 'Saving…'],
  'professional-profile': ['Save professional profile', 'Saving…'],
};

const purposes = [
  ['SOURCING', 'Sourcing tea'],
  ['TRADING', 'Trading or distribution'],
  ['EXPORTING', 'Exporting'],
  ['RESEARCH', 'Research and learning'],
  ['OTHER', 'Other professional purpose'],
] as const;

export function AccountForms({ mode }: { mode: AccountMode }) {
  const router = useRouter();
  const [status, setStatus] = useState<AuthStatus | null>(null);
  const [statusFailed, setStatusFailed] = useState(false);
  const [me, setMe] = useState<Me | null>(null);
  const [meProblem, setMeProblem] = useState<Problem | null>(null);
  const [context, setContext] = useState<AccountContext>({});
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [message, setMessage] = useState('');
  const [notice, setNotice] = useState<{ title: string; body: string } | null>(
    null,
  );
  const [cooldown, setCooldown] = useState(0);
  const [linkToken, setLinkToken] = useState('');
  const alert = useRef<HTMLDivElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const needsActor = mode === 'professional-profile' || mode === 'verify-phone';

  useEffect(() => {
    let active = true;
    // Read after hydration so server and client markup match.
    if (mode === 'login')
      void Promise.resolve().then(() => {
        if (active) setNotice(takeNotice());
      });
    function consumeEmailLink() {
      const token = new URLSearchParams(window.location.hash.slice(1)).get(
        'token',
      );
      if (!token || !/^[A-Za-z0-9_.-]{20,2048}$/.test(token)) return;
      setLinkToken(token);
      window.history.replaceState(
        window.history.state,
        '',
        window.location.pathname + window.location.search,
      );
    }
    accountRequest<AccountContext>('/auth/context')
      .then((value) => {
        if (active) setContext(value);
      })
      .catch(() => {});
    accountRequest<AuthStatus>('/auth/status')
      .then((value) => {
        if (!active) return;
        setStatus(value);
        if (
          value.emailLinks &&
          (mode === 'verify-email' || mode === 'reset-password')
        ) {
          window.addEventListener('hashchange', consumeEmailLink);
          consumeEmailLink();
        }
      })
      .catch(() => {
        if (active) setStatusFailed(true);
      });
    if (needsActor) {
      accountRequest<Me>('/me')
        .then((value) => {
          if (active) setMe(value);
        })
        .catch((reason) => {
          if (active) setMeProblem(describe(reason, mode, false));
        });
    }
    return () => {
      active = false;
      window.removeEventListener('hashchange', consumeEmailLink);
    };
  }, [mode, needsActor]);

  useEffect(() => {
    if (problem || meProblem || statusFailed) alert.current?.focus();
  }, [problem, meProblem, statusFailed]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown(cooldown - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const available = status?.authenticationAvailable === true;
  const phoneAvailable = status?.phoneVerificationAvailable === true;
  const emailLinks = status?.emailLinks === true;
  const linkPage =
    emailLinks && (mode === 'verify-email' || mode === 'reset-password');
  const linkFlow = linkPage && Boolean(linkToken);
  // A refused link cannot be retried; only a new link helps.
  const linkDead = linkFlow && Boolean(problem?.retry);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setProblem(null);
    setMessage('');
    const values = Object.fromEntries(new FormData(event.currentTarget));
    try {
      if (mode === 'register') {
        await accountRequest('/auth/register', 'POST', values);
        router.push('/account/verify-email');
      } else if (mode === 'verify-email' && emailLinks) {
        await accountRequest('/auth/email/confirm-link', 'POST', {
          token: linkToken,
        });
        leaveNotice('email-confirmed');
        router.push('/login');
      } else if (mode === 'login' || mode === 'verify-email') {
        const actor = await accountRequest<Me>(
          mode === 'login' ? '/auth/login' : '/auth/email/confirm',
          'POST',
          values,
        );
        router.push(await restoredAccountPage(actor));
        router.refresh();
      } else if (mode === 'recovery') {
        await accountRequest('/auth/recovery/request', 'POST', values);
        if (emailLinks) {
          setMessage(
            'If an account matches, check your email for a recovery link.',
          );
          setCooldown(60);
        } else router.push('/account/reset-password');
      } else if (mode === 'reset-password') {
        if (emailLinks) {
          await accountRequest('/auth/recovery/confirm-link', 'POST', {
            token: linkToken,
            password: values.password,
          });
          leaveNotice('password-updated');
          router.push('/login');
        } else {
          await accountRequest('/auth/recovery/confirm', 'POST', values);
          form.current?.reset();
          setMessage('Password updated. Sign in with your new password.');
        }
      } else if (mode === 'verify-phone') {
        const actor = await accountRequest<Me>(
          '/auth/phone/verify',
          'POST',
          values,
        );
        router.push(await restoredAccountPage(actor));
      } else {
        const actor = await accountRequest<Me>(
          '/me/professional-profile',
          'PUT',
          values,
        );
        setMe(actor);
        router.push(await restoredAccountPage(actor));
      }
    } catch (reason) {
      if (
        mode === 'login' &&
        emailLinks &&
        reason instanceof AccountError &&
        reason.code === 'EMAIL_VERIFICATION_REQUIRED'
      )
        router.push('/account/verify-email');
      else setProblem(describe(reason, mode, linkFlow));
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    if (busy || cooldown > 0 || !form.current) return;
    const values = new FormData(form.current);
    const phone = mode === 'verify-phone';
    const field = form.current.elements.namedItem(
      phone ? 'phone' : 'email',
    ) as HTMLInputElement;
    if (!field.reportValidity()) return;
    setBusy(true);
    setProblem(null);
    try {
      await accountRequest(
        phone ? '/auth/phone/request' : '/auth/email/resend',
        'POST',
        phone ? { phone: values.get('phone') } : { email: values.get('email') },
      );
      setCooldown(60);
      setMessage(
        !phone && emailLinks
          ? 'If verification is pending, check your email for a link.'
          : 'If confirmation can proceed, a new code has been requested.',
      );
    } catch (reason) {
      setProblem(describe(reason, mode, false));
    } finally {
      setBusy(false);
    }
  }

  // With account services unconfigured, the notice above already explains; skip sign-in prompts.
  const visibleProblem = problem ?? (available ? meProblem : null);
  const actorMissing = needsActor && !me;
  const submitDisabled =
    busy ||
    !available ||
    (mode === 'verify-phone' && !phoneAvailable) ||
    (needsActor && !me);
  const [idleLabel, busyLabel] = submitLabels[mode];

  const emailField = (
    <Field label="Email address" name="email">
      <TextInput
        id="email"
        key={context.email ?? 'email'}
        name="email"
        type="email"
        autoComplete={mode === 'register' ? 'email' : 'username'}
        required
        maxLength={254}
        spellCheck={false}
        autoCapitalize="none"
        defaultValue={context.email ?? ''}
      />
    </Field>
  );
  const phoneField = (
    <Field
      label="Phone number"
      name="phone"
      hint="Include your country code. For India, start with +91."
    >
      <TextInput
        id="phone"
        key={me?.phone ?? context.phone ?? 'phone'}
        name="phone"
        type="tel"
        autoComplete="tel"
        inputMode="tel"
        required
        pattern="\+[1-9][0-9]{1,14}"
        maxLength={16}
        placeholder="+91"
        aria-describedby="phone-hint"
        defaultValue={
          me?.phone ? `+${me.phone.replace(/^\+/, '')}` : (context.phone ?? '')
        }
      />
    </Field>
  );
  const resendButton = (
    <button
      type="button"
      disabled={
        busy ||
        !available ||
        cooldown > 0 ||
        (mode === 'verify-phone' && (!phoneAvailable || actorMissing))
      }
      onClick={resend}
      className={`${ds.btn} ${ds.secondary} ${styles.submit}`}
    >
      {cooldown > 0 ? (
        `Request another ${mode === 'verify-email' && emailLinks ? 'link' : 'code'} in ${cooldown}s`
      ) : (
        <>
          <ArrowClockwise size={16} aria-hidden="true" />
          {mode === 'verify-phone'
            ? 'Request phone code'
            : emailLinks
              ? 'Request another email link'
              : 'Request another email code'}
        </>
      )}
    </button>
  );

  return (
    <div className={styles.stack}>
      {!status && !statusFailed && (
        <p role="status" className={styles.note}>
          <span className="inline-flex items-center gap-2">
            <Spinner /> Checking account services…
          </span>
        </p>
      )}
      {statusFailed && (
        <Alert
          ref={alert}
          tone="offline"
          title="Account services could not be reached"
        >
          Please try again shortly. You can keep browsing the marketplace.
        </Alert>
      )}
      {status && !available && (
        <Alert tone="info" title="Account services are not connected yet.">
          You can explore companies and tea catalogs. Registration, sign-in and
          recovery will become available when the account service is connected.
        </Alert>
      )}
      {mode === 'verify-phone' && status && !phoneAvailable && (
        <Alert tone="info" title="Phone verification is not available yet.">
          Your phone must be confirmed before supplier contact. No code will be
          sent while this service is unavailable.
        </Alert>
      )}
      {notice && (
        <Alert tone="success" title={notice.title}>
          {notice.body}
        </Alert>
      )}
      {visibleProblem && !statusFailed && (
        <Alert
          ref={alert}
          tone={visibleProblem.tone}
          title={visibleProblem.title}
          actions={
            visibleProblem.signIn ? (
              <>
                <Link href="/login">Sign in</Link>
                <Link href="/register">Create an account</Link>
              </>
            ) : visibleProblem.retry ? (
              <Link href={visibleProblem.retry.href}>
                {visibleProblem.retry.label}
              </Link>
            ) : visibleProblem.recover ? (
              <Link href="/account/recovery">Reset your password</Link>
            ) : undefined
          }
        >
          {visibleProblem.body}
        </Alert>
      )}
      {message && <Alert tone="success" title={message} />}
      {linkPage && !linkToken && (
        <div className={styles.pending}>
          <span aria-hidden="true">
            {mode === 'verify-email' ? (
              <EnvelopeSimpleOpen size={20} />
            ) : (
              <Key size={20} />
            )}
          </span>
          <div>
            <h2>
              {mode === 'verify-email'
                ? 'Check your inbox'
                : 'Use the link from your recovery email'}
            </h2>
            <p>
              Open the link in your{' '}
              {mode === 'verify-email' ? 'confirmation' : 'recovery'} email to
              continue.
            </p>
            {mode === 'reset-password' && (
              <p>
                <Link
                  href="/account/recovery"
                  className="font-semibold text-(--ds-text) underline underline-offset-4"
                >
                  Request a new recovery link
                </Link>
              </p>
            )}
          </div>
        </div>
      )}
      {linkFlow && !linkDead && (
        <div className={styles.pending}>
          <span aria-hidden="true">
            {mode === 'verify-email' ? (
              <EnvelopeSimpleOpen size={20} />
            ) : (
              <Key size={20} />
            )}
          </span>
          <div>
            <h2>
              {mode === 'verify-email'
                ? 'Your confirmation link is ready'
                : 'Choose a new password'}
            </h2>
            <p>
              {mode === 'verify-email'
                ? 'Confirm below to verify this email address.'
                : 'Use at least 12 characters. You will sign in again afterwards.'}
            </p>
          </div>
        </div>
      )}

      {!(available && needsActor && meProblem?.signIn) && !linkDead && (
        <form
          key={mode === 'professional-profile' ? (me?.id ?? 'pending') : mode}
          ref={form}
          onSubmit={submit}
          aria-busy={busy}
          className={styles.form}
        >
          {mode === 'register' && (
            <Field label="Full name" name="fullName">
              <TextInput
                id="fullName"
                name="fullName"
                autoComplete="name"
                required
                minLength={2}
                maxLength={120}
              />
            </Field>
          )}
          {['register', 'login', 'recovery'].includes(mode) ||
          (mode === 'verify-email' && !linkToken) ||
          (mode === 'reset-password' && !emailLinks)
            ? emailField
            : null}
          {(['register', 'login'].includes(mode) ||
            (mode === 'reset-password' && (!emailLinks || linkToken))) && (
            <PasswordField newPassword={mode !== 'login'} />
          )}
          {mode === 'register' && phoneField}
          {mode === 'verify-phone' && (
            <>
              {phoneField}
              {resendButton}
              <div className={styles.divider}>Then enter the code</div>
            </>
          )}
          {(mode === 'verify-phone' ||
            (!emailLinks &&
              ['verify-email', 'reset-password'].includes(mode))) && (
            <CodeField
              hint={
                mode === 'verify-phone'
                  ? 'Sent by SMS to the number above. Use the most recent code.'
                  : 'Use the most recent code. If it has expired, request a new one.'
              }
            />
          )}
          {mode === 'professional-profile' && (
            <>
              <Field label="What brings you to the tea trade?" name="purpose">
                <select
                  name="purpose"
                  id="purpose"
                  required
                  defaultValue={me?.professionalProfile?.purpose ?? ''}
                  className={`${ds.input} min-h-12`}
                >
                  <option value="" disabled>
                    Choose your purpose
                  </option>
                  {purposes.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Company" name="companyName" optional>
                <TextInput
                  id="companyName"
                  name="companyName"
                  autoComplete="organization"
                  maxLength={160}
                  defaultValue={me?.professionalProfile?.companyName ?? ''}
                />
              </Field>
              <Field label="City" name="city" optional>
                <TextInput
                  id="city"
                  name="city"
                  autoComplete="address-level2"
                  maxLength={120}
                  defaultValue={me?.professionalProfile?.city ?? ''}
                />
              </Field>
              <p className={styles.note}>
                Purpose is required before your first supplier contact. Company
                and city are optional and do not grant business verification.
              </p>
            </>
          )}
          {mode === 'register' && (
            <p className={styles.note}>
              Next, you will confirm your email and phone. Both are required
              before contacting a supplier; browsing always stays open.
            </p>
          )}
          {mode === 'recovery' && (
            <p className={styles.note}>
              For your privacy, we show the same response whether or not an
              account uses this email.
            </p>
          )}
          {(!linkPage || linkToken) && mode !== 'recovery' && (
            <button
              type="submit"
              disabled={submitDisabled}
              className={`${ds.btn} ${ds.primary} ${styles.submit}`}
            >
              {busy && <Spinner />}
              {busy ? busyLabel : idleLabel}
            </button>
          )}
          {mode === 'recovery' && (
            <button
              type="submit"
              disabled={submitDisabled || cooldown > 0}
              className={`${ds.btn} ${ds.primary} ${styles.submit}`}
            >
              {busy && <Spinner />}
              {busy
                ? busyLabel
                : cooldown > 0
                  ? `Request again in ${cooldown}s`
                  : emailLinks
                    ? 'Request recovery link'
                    : 'Request recovery code'}
            </button>
          )}
          {mode === 'verify-email' && !linkToken && resendButton}
        </form>
      )}

      <nav aria-label="Account links" className={styles.links}>
        {context.intentId && (
          <Link href={`/contact/continue/${context.intentId}`} data-primary="">
            Return to your contact selection
          </Link>
        )}
        {mode === 'login' ? (
          <>
            <Link href="/register" data-primary="">
              Create an account
            </Link>
            <Link href="/account/recovery">Forgot password?</Link>
          </>
        ) : mode === 'register' ? (
          <Link href="/login" data-primary="">
            Already registered? Sign in
          </Link>
        ) : needsActor && me ? (
          <Link href="/account">Back to your account</Link>
        ) : (
          <Link href="/login">Back to sign in</Link>
        )}
      </nav>
    </div>
  );
}
