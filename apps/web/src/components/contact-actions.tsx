'use client';
import Link from 'next/link';
import { useEffect, useRef, useState, type ComponentType } from 'react';
import { useRouter } from 'next/navigation';
import type { components } from '@assam/contracts';
import {
  ArrowRight,
  ArrowSquareOut,
  CheckCircle,
  Circle,
  EnvelopeSimple,
  Globe,
  Phone,
  ShieldCheck,
  UserCircle,
  WhatsappLogo,
} from '@phosphor-icons/react/ssr';
import {
  AccountError,
  accountRequest,
  forgetTabIntent,
  nextAccountPage,
  rememberTabIntent,
  type Me,
} from '../lib/account-api';
import { Alert, Spinner, type Tone } from './ds/form';
import ds from './ds/ds.module.css';
import styles from './ds/contact.module.css';

type Kind = 'WHATSAPP' | 'PHONE' | 'EMAIL' | 'WEBSITE';
type Intent = components['schemas']['ContactIntentDto'];
const labels: Record<Kind, string> = {
  WHATSAPP: 'WhatsApp',
  PHONE: 'Phone',
  EMAIL: 'Email',
  WEBSITE: 'Website',
};
const channelIcons: Record<Kind, ComponentType<{ size?: number }>> = {
  WHATSAPP: WhatsappLogo,
  PHONE: Phone,
  EMAIL: EnvelopeSimple,
  WEBSITE: Globe,
};

type Problem = {
  tone: Tone;
  title: string;
  body: string;
  action?: { href: string; label: string };
};

function contactProblem(reason: unknown, fallback: string): Problem {
  if (!(reason instanceof AccountError))
    return { tone: 'error', title: 'That did not go through', body: fallback };
  switch (reason.code) {
    case 'CONTACT_INTENT_EXPIRED':
      return {
        tone: 'warning',
        title: 'This selection has expired',
        body: 'Contact selections are kept for a short time. Return to the supplier to choose again.',
        action: { href: '/companies', label: 'Browse suppliers' },
      };
    case 'CONTACT_INTENT_NOT_FOUND':
      return {
        tone: 'error',
        title: 'Selection unavailable',
        body: 'This contact selection is unavailable in this browser. Selections stay with the browser that made them.',
        action: { href: '/companies', label: 'Browse suppliers' },
      };
    case 'CONTACT_UNAVAILABLE':
      return {
        tone: 'error',
        title: 'Contact unavailable',
        // Keep the API's exact sentence; the supplier, tea or method may have been withdrawn.
        body: reason.message,
        action: { href: '/companies', label: 'Browse suppliers' },
      };
    case 'PROFESSIONAL_PROFILE_REQUIRED':
      return {
        tone: 'error',
        title: 'Add your professional purpose',
        body: reason.message,
        action: {
          href: '/account/professional-profile',
          label: 'Add your purpose',
        },
      };
    case 'SESSION_EXPIRED':
    case 'AUTH_REQUIRED':
      return {
        tone: 'error',
        title: 'Sign in to continue',
        body: reason.message,
        action: { href: '/login', label: 'Sign in' },
      };
    case 'AUTH_PROVIDER_UNAVAILABLE':
      return {
        tone: 'offline',
        title: 'Contact is temporarily unavailable',
        body: 'We could not reach the service. Please try again shortly.',
      };
    case 'RATE_LIMITED':
    case 'AUTH_RATE_LIMITED':
      return {
        tone: 'warning',
        title: 'Too many attempts',
        body: 'Please wait about a minute before trying again.',
      };
  }
  return {
    tone: 'error',
    title: 'That did not go through',
    body: reason.message,
  };
}

/** Readiness hint so nobody is surprised by the sign-in step. */
function ReadinessHint() {
  const [state, setState] = useState<'loading' | 'guest' | 'setup' | 'ready'>(
    'loading',
  );
  useEffect(() => {
    let active = true;
    accountRequest<Me>('/me')
      .then(
        (me) => active && setState(me.nextStep === 'ready' ? 'ready' : 'setup'),
      )
      .catch(() => active && setState('guest'));
    return () => {
      active = false;
    };
  }, []);
  if (state === 'loading') return null;
  return (
    <p
      className={styles.readiness}
      data-ready={state === 'ready' ? '' : undefined}
    >
      {state === 'ready' ? (
        <ShieldCheck size={16} aria-hidden="true" />
      ) : (
        <UserCircle size={16} aria-hidden="true" />
      )}
      {state === 'ready'
        ? 'Your account is ready. You will confirm before any detail is shown.'
        : state === 'setup'
          ? 'Finish account setup first. Your selection is kept while you do.'
          : 'You will sign in first. Your selection is kept while you do.'}
    </p>
  );
}

export function ContactButtons({
  companySlug,
  productId,
  rateId,
  channels,
}: {
  companySlug: string;
  productId?: string;
  rateId?: string;
  channels: Kind[];
}) {
  const router = useRouter();
  const [chosen, setChosen] = useState<Kind | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  async function choose(channel: Kind) {
    setChosen(channel);
    setProblem(null);
    try {
      const intent = await accountRequest<Intent>('/contact/intents', 'POST', {
        companySlug,
        productId,
        rateId,
        channel,
      });
      rememberTabIntent(intent.id);
      router.push(`/contact/continue/${intent.id}`);
    } catch (reason) {
      setProblem(
        contactProblem(
          reason,
          'This contact action is temporarily unavailable.',
        ),
      );
      setChosen(null);
    }
  }
  return (
    <>
      <div className={styles.channels}>
        {channels.map((channel) => {
          const Icon = channelIcons[channel];
          return (
            <button
              key={channel}
              type="button"
              onClick={() => choose(channel)}
              disabled={chosen !== null}
              aria-busy={chosen === channel}
              className={styles.channel}
            >
              <Icon size={20} />
              <span>{labels[channel]}</span>
              {chosen === channel ? (
                <Spinner />
              ) : (
                <ArrowRight size={16} aria-hidden="true" />
              )}
            </button>
          );
        })}
      </div>
      <ReadinessHint />
      {problem && (
        <div className="mt-3">
          <Alert
            tone={problem.tone}
            title={problem.title}
            actions={
              problem.action && (
                <Link href={problem.action.href}>{problem.action.label}</Link>
              )
            }
          >
            {problem.body}
          </Alert>
        </div>
      )}
    </>
  );
}

export function ContactContinue({ intentId }: { intentId: string }) {
  const [intent, setIntent] = useState<Intent | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [destination, setDestination] = useState('');
  const [now] = useState(() => Date.now());
  const alert = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // This tab resumes this selection after sign-in (see account-api).
    rememberTabIntent(intentId);
  }, [intentId]);
  useEffect(() => {
    let active = true;
    Promise.all([
      accountRequest<Intent>(`/contact/intents/${intentId}`),
      accountRequest<Me>('/me').catch((reason) => {
        if (reason instanceof AccountError && reason.status === 401)
          return null;
        throw reason;
      }),
    ])
      .then(([selected, actor]) => {
        if (active) {
          setIntent(selected);
          setMe(actor);
        }
      })
      .catch((reason) => {
        if (active)
          setProblem(
            contactProblem(
              reason,
              'This contact selection could not be loaded.',
            ),
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [intentId]);
  useEffect(() => {
    if (problem) alert.current?.focus();
  }, [problem]);
  async function confirm() {
    setBusy(true);
    setProblem(null);
    setDestination('');
    try {
      await accountRequest(`/contact/intents/${intentId}/claim`, 'POST', {});
      const result = await accountRequest<
        components['schemas']['ContactResolutionDto']
      >(`/contact/intents/${intentId}/resolve`, 'POST', {});
      setDestination(result.destination);
    } catch (reason) {
      setProblem(
        contactProblem(reason, 'The contact action could not be completed.'),
      );
    } finally {
      setBusy(false);
    }
  }
  async function cancel() {
    setBusy(true);
    setProblem(null);
    try {
      await accountRequest(`/contact/intents/${intentId}/cancel`, 'POST', {});
      forgetTabIntent(intentId);
      window.location.assign(
        intent?.rateId
          ? `/rates/${intent.rateId}`
          : intent
            ? `/companies/${intent.companySlug}`
            : '/companies',
      );
    } catch (reason) {
      setProblem(
        contactProblem(reason, 'The selection could not be cancelled.'),
      );
      setBusy(false);
    }
  }

  const label = intent ? labels[intent.channel as Kind] : '';
  const expired = intent ? new Date(intent.expiresAt).getTime() <= now : false;
  const ready = me?.nextStep === 'ready';
  const checks = [
    { done: Boolean(me), label: 'Signed in' },
    { done: Boolean(me?.emailVerified), label: 'Email confirmed' },
    { done: Boolean(me?.phoneVerified), label: 'Phone confirmed' },
    {
      done: Boolean(me?.professionalProfile?.purpose),
      label: 'Professional purpose added',
    },
  ];

  return (
    <div className="grid gap-4">
      {loading && (
        <p role="status" className="inline-flex items-center gap-2 text-sm">
          <Spinner /> Loading your contact selection…
        </p>
      )}
      {problem && (
        <Alert
          ref={alert}
          tone={problem.tone}
          title={problem.title}
          actions={
            problem.action && (
              <Link href={problem.action.href}>{problem.action.label}</Link>
            )
          }
        >
          {problem.body}
        </Alert>
      )}
      {intent && (
        <>
          <section
            className={styles.selection}
            aria-labelledby="selection-title"
          >
            <div className={styles.selectionHead}>
              <p>Your selected connection</p>
              <h2 id="selection-title">{intent.companyName}</h2>
            </div>
            <dl>
              <div>
                <dt>Contact method</dt>
                <dd>{label}</dd>
              </div>
              {intent.productTitle && (
                <div>
                  <dt>Tea</dt>
                  <dd>{intent.productTitle}</dd>
                </div>
              )}
              {intent.rateId && (
                <div>
                  <dt>Wholesale rate</dt>
                  <dd>
                    <Link href={`/rates/${intent.rateId}`}>
                      View selected rate
                    </Link>
                  </dd>
                </div>
              )}
              <div>
                <dt>Selection expires</dt>
                <dd>
                  {new Date(intent.expiresAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </dd>
              </div>
            </dl>
          </section>

          {expired && !destination ? (
            <Alert
              tone="warning"
              title="This selection has expired"
              actions={
                <Link
                  href={
                    intent.rateId
                      ? `/rates/${intent.rateId}`
                      : `/companies/${intent.companySlug}`
                  }
                >
                  Return to the supplier
                </Link>
              }
            >
              Choose a contact method again on the supplier page.
            </Alert>
          ) : (
            !destination && (
              <section
                className={styles.checklist}
                aria-labelledby="eligibility-title"
              >
                <h2 id="eligibility-title">
                  {ready
                    ? 'Ready to contact'
                    : 'Before contact details are shown'}
                </h2>
                <ul>
                  {checks.map((check) => (
                    <li
                      key={check.label}
                      data-done={check.done ? '' : undefined}
                    >
                      {check.done ? (
                        <CheckCircle
                          size={18}
                          weight="fill"
                          aria-hidden="true"
                        />
                      ) : (
                        <Circle size={18} aria-hidden="true" />
                      )}
                      <span>
                        {check.label}
                        <span className="sr-only">
                          {check.done ? ': done' : ': not yet'}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )
          )}

          <p className="text-sm text-(--ds-text-2)">
            Your name, email and phone are not sent to the supplier. Any message
            is yours to review and edit in the contact app.
          </p>

          {!expired && !me ? (
            <div className={styles.actions}>
              <Link href="/login" className={`${ds.btn} ${ds.primary}`}>
                Sign in to continue
              </Link>
              <Link href="/register" className={`${ds.btn} ${ds.secondary}`}>
                Create an account
              </Link>
            </div>
          ) : !expired && me && !ready ? (
            <div className={styles.actions}>
              <Link
                href={nextAccountPage(me)}
                className={`${ds.btn} ${ds.primary}`}
              >
                Complete account setup
              </Link>
            </div>
          ) : !expired && !destination ? (
            <div className={styles.actions}>
              <button
                type="button"
                onClick={confirm}
                disabled={busy}
                className={`${ds.btn} ${ds.primary}`}
              >
                {busy && <Spinner />}
                {busy ? 'Checking supplier…' : `Confirm ${label} contact`}
              </button>
            </div>
          ) : destination ? (
            <div className={styles.result}>
              <p role="status">
                <strong>Contact details are ready.</strong> Choose below to open
                your app or browser. If it does not open, check your device’s
                default contact apps.
              </p>
              <a
                href={destination}
                rel="noreferrer noopener"
                referrerPolicy="no-referrer"
                className={`${ds.btn} ${ds.primary}`}
              >
                Open {label} <ArrowSquareOut size={16} aria-hidden="true" />
              </a>
            </div>
          ) : null}
          <button
            type="button"
            onClick={cancel}
            disabled={busy}
            className={styles.cancel}
          >
            Cancel and return to supplier
          </button>
        </>
      )}
      {!intent && !loading && !problem?.action && (
        <Link href="/companies" className={`${ds.btn} ${ds.secondary}`}>
          Return to companies
        </Link>
      )}
    </div>
  );
}
