import nodemailer from 'nodemailer';
import { z } from 'zod';
import { emailSchema } from '../identity-policy';
import {
  emailChangeLifetimeMinutes,
  type AuthEmailDelivery,
  type EmailLinkPurpose,
  type SecurityNotice,
} from './delivery';

/*
 * Provider-neutral SMTP delivery for account email (S81). Any SMTP service
 * that offers authenticated TLS works: implicit TLS on 465 or STARTTLS on 587.
 * Certificates are always verified. Only the one-time link is ever placed in a
 * message; codes, tokens and addresses are never logged.
 */

const placeholder =
  /^(?:changeme|change-me|password|secret|smtp[_-]?password|your[_-]?(?:smtp[_-]?)?(?:api[_-]?)?(?:key|password)|RESEND_API_KEY_HERE|<[^>]*>)$/i;

export const smtpSettings = z.object({
  AUTH_SMTP_HOST: z.hostname(),
  AUTH_SMTP_PORT: z.enum(['465', '587']),
  AUTH_SMTP_TLS: z.enum(['tls', 'starttls']),
  AUTH_SMTP_USER: z.string().trim().min(1).max(320),
  AUTH_SMTP_PASSWORD: z
    .string()
    .trim()
    .min(8)
    .refine((value) => !placeholder.test(value)),
  AUTH_SMTP_FROM: emailSchema,
  AUTH_SMTP_FROM_NAME: z
    .string()
    .trim()
    .regex(/^[\p{L}\p{N} .,'&-]{1,80}$/u)
    .optional(),
  AUTH_SMTP_VERIFIED_DOMAIN: z.hostname(),
});
export type SmtpSettings = z.infer<typeof smtpSettings>;

/** Validates SMTP settings; returns only the names of invalid variables. */
export function parseSmtpSettings(
  config: NodeJS.ProcessEnv,
): { settings: SmtpSettings } | { invalidSettings: string[] } {
  const result = smtpSettings.safeParse(config);
  if (!result.success)
    return {
      invalidSettings: [
        ...new Set(result.error.issues.map(({ path }) => String(path[0]))),
      ],
    };
  const env = result.data;
  const invalid: string[] = [];
  // Implicit TLS belongs on 465 and STARTTLS on 587; a mismatch would fail or downgrade.
  if ((env.AUTH_SMTP_TLS === 'tls') !== (env.AUTH_SMTP_PORT === '465'))
    invalid.push('AUTH_SMTP_TLS');
  if (
    env.AUTH_SMTP_FROM.split('@')[1] !==
    env.AUTH_SMTP_VERIFIED_DOMAIN.toLowerCase()
  )
    invalid.push('AUTH_SMTP_FROM');
  return invalid.length ? { invalidSettings: invalid } : { settings: env };
}

export function createSmtpTransport(env: SmtpSettings) {
  const implicit = env.AUTH_SMTP_TLS === 'tls';
  return nodemailer.createTransport({
    host: env.AUTH_SMTP_HOST,
    port: Number(env.AUTH_SMTP_PORT),
    secure: implicit,
    // STARTTLS is mandatory: the session fails rather than continuing in plaintext.
    requireTLS: !implicit,
    tls: {
      servername: env.AUTH_SMTP_HOST,
      rejectUnauthorized: true,
      minVersion: 'TLSv1.2',
    },
    auth: { user: env.AUTH_SMTP_USER, pass: env.AUTH_SMTP_PASSWORD },
    // Nodemailer shares the connection deadline across DNS, TLS and greeting.
    dnsTimeout: 4000,
    connectionTimeout: 10000,
    greetingTimeout: 5000,
    socketTimeout: 10000,
    logger: false,
    debug: false,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
}

/**
 * Turns a Better Auth link into the canonical web page link and message text.
 * The token moves into the URL fragment so it never reaches web server logs.
 * Throws on anything but a well-formed link for this API origin.
 */
export function accountEmail(
  link: string,
  purpose: EmailLinkPurpose,
  api: URL,
  web: URL,
) {
  const target = new URL(link);
  if (target.origin !== api.origin || target.username || target.password)
    throw new Error('Unexpected account link.');
  const token = linkToken(target, purpose);
  if (!token) throw new Error('Unexpected account link.');
  const page = new URL(`/account/${purpose}`, web);
  page.hash = new URLSearchParams({ token }).toString();
  const subjects: Record<EmailLinkPurpose, string> = {
    'verify-email': 'Verify your Assam Tea Mandi email',
    'reset-password': 'Reset your Assam Tea Mandi password',
    'change-email': 'Confirm your new Assam Tea Mandi email',
  };
  const bodies: Record<EmailLinkPurpose, string> = {
    'verify-email': `Confirm this email address for your Assam Tea Mandi account:\n${page.href}\n\nThis link expires in 15 minutes and works once. If you did not create an account, ignore this email.`,
    'reset-password': `Use this link to choose a new password:\n${page.href}\n\nThis link expires in 15 minutes and works once. If you did not ask to reset your password, ignore this email; your password is unchanged.`,
    'change-email': `Confirm that this address should become the sign-in email for your Assam Tea Mandi account:\n${page.href}\n\nThis link expires in ${emailChangeLifetimeMinutes} minutes and works once. Until you confirm, the account keeps its current email. If you did not ask for this change, ignore this email.`,
  };
  const subject = subjects[purpose];
  return { subject, text: `${subject}\n\n${bodies[purpose]}` };
}

/**
 * The token in an API link of the given purpose, or null. Shared by the
 * email renderer and the offline harnesses so they accept the same links.
 */
export function linkToken(target: URL, purpose: EmailLinkPurpose) {
  const token =
    purpose === 'verify-email'
      ? target.pathname === '/v1/auth/verify-email' &&
        target.searchParams.get('token')
      : purpose === 'change-email'
        ? target.pathname === emailChangeLinkPath &&
          target.searchParams.get('token')
        : /^\/v1\/auth\/reset-password\/([^/]+)$/.exec(target.pathname)?.[1];
  return token && /^[A-Za-z0-9._~-]{1,4096}$/.test(token) ? token : null;
}

/** API path carried by change-email links; the web page posts the token back. */
export const emailChangeLinkPath = '/v1/auth/email-change/confirm';

/** Fixed security notices (S82). No link, code, address or account detail. */
export function securityNoticeEmail(notice: SecurityNotice, web: URL) {
  const security = new URL('/account/security', web).href;
  const recovery = new URL('/account/recovery', web).href;
  const subjects: Record<SecurityNotice, string> = {
    'password-changed': 'Your Assam Tea Mandi password was changed',
    'phone-changed': 'Your Assam Tea Mandi phone number was changed',
    'email-change-requested':
      'A change to your Assam Tea Mandi sign-in email was requested',
    'email-changed': 'Your Assam Tea Mandi sign-in email was changed',
    'account-deletion-requested':
      'Your Assam Tea Mandi account deletion request',
    'account-deletion-approved':
      'Your Assam Tea Mandi account deletion request was approved',
    'account-deletion-rejected':
      'Your Assam Tea Mandi account deletion request was not approved',
    'account-deletion-cancelled':
      'Your Assam Tea Mandi account deletion request was cancelled',
  };
  const bodies: Record<SecurityNotice, string> = {
    'password-changed': `The password for your account was just changed.\n\nIf this was you, no action is needed. If not, reset your password now: ${recovery}\nThen review your sessions: ${security}`,
    'phone-changed': `The verified phone number on your account was just changed.\n\nIf this was you, no action is needed. If not, reset your password now: ${recovery}`,
    'email-change-requested': `Someone signed in to your account asked to use a different sign-in email. Your account keeps this address unless the new one is confirmed within ${emailChangeLifetimeMinutes} minutes.\n\nIf this was you, no action is needed. If not, reset your password now, which cancels the change: ${recovery}`,
    'email-changed': `The sign-in email for your account was just changed, and this address no longer signs in to it. Other sessions were signed out.\n\nIf you did not make this change, contact platform support straight away.`,
    'account-deletion-requested':
      'We recorded a request to delete your account, and signed it out everywhere.\n\nIf you did not make this request, reply to this email or contact platform support.',
    'account-deletion-approved':
      'An administrator approved your request to delete your account. The account stays closed while it is processed under our data retention policy; nothing more is needed from you.',
    'account-deletion-rejected': `An administrator did not approve your request to delete your account, and the account is open again. You can sign in as before: ${security}\n\nContact platform support if you have questions.`,
    'account-deletion-cancelled': `Your request to delete your account was cancelled, and the account is open again. You can sign in as before: ${security}`,
  };
  return {
    subject: subjects[notice],
    text: `${subjects[notice]}\n\n${bodies[notice]}`,
  };
}

export function smtpEmailDelivery(
  env: SmtpSettings,
  api: URL,
  web: URL,
  transport: ReturnType<typeof createSmtpTransport> = createSmtpTransport(env),
): AuthEmailDelivery {
  const from = env.AUTH_SMTP_FROM_NAME
    ? { name: env.AUTH_SMTP_FROM_NAME, address: env.AUTH_SMTP_FROM }
    : env.AUTH_SMTP_FROM;
  // One probe per minute at most; concurrent callers share it.
  let probe: { at: number; result: Promise<boolean> } | null = null;
  return {
    ready() {
      const now = Date.now();
      if (probe && now - probe.at < 60_000) return probe.result;
      const result = Promise.race([
        transport.verify().then(
          () => true,
          () => false,
        ),
        new Promise<boolean>((resolve) =>
          setTimeout(() => resolve(false), 5_000).unref(),
        ),
      ]);
      probe = { at: now, result };
      return result;
    },
    async sendLink({ to, link, purpose }) {
      try {
        const destination = emailSchema.parse(to);
        const { subject, text } = accountEmail(link, purpose, api, web);
        // A timeout may follow acceptance, so use the existing resend flow for retries.
        const receipt = await transport.sendMail({
          from,
          to: destination,
          subject,
          text,
        });
        if (
          receipt.accepted.length !== 1 ||
          receipt.rejected.length ||
          String(receipt.accepted[0]).toLowerCase() !== destination
        )
          throw new Error();
      } catch {
        // Transport errors can echo addresses, server banners or credentials.
        throw new Error('Email delivery unavailable.');
      }
    },
    async sendNotice({ to, notice }) {
      try {
        const destination = emailSchema.parse(to);
        const { subject, text } = securityNoticeEmail(notice, web);
        const receipt = await transport.sendMail({
          from,
          to: destination,
          subject,
          text,
        });
        if (receipt.accepted.length !== 1 || receipt.rejected.length)
          throw new Error();
      } catch {
        throw new Error('Email delivery unavailable.');
      }
    },
  };
}

/**
 * Sends in the background so response timing never reveals whether an account
 * exists. Failures are reported by purpose only, never by address or link.
 */
export function backgroundEmail(
  email: AuthEmailDelivery,
  report: (event: { event: string; purpose: string }) => void = (event) =>
    process.stderr.write(`${JSON.stringify(event)}\n`),
): AuthEmailDelivery {
  return {
    async sendLink(message) {
      setImmediate(() => {
        void email.sendLink(message).catch(() =>
          report({
            event: 'auth_email_delivery_failed',
            purpose: message.purpose,
          }),
        );
      });
    },
    ...(email.ready && { ready: email.ready.bind(email) }),
    ...(email.sendNotice && {
      async sendNotice(message: { to: string; notice: SecurityNotice }) {
        setImmediate(() => {
          void email.sendNotice!(message).catch(() =>
            report({
              event: 'auth_email_delivery_failed',
              purpose: message.notice,
            }),
          );
        });
      },
    }),
  };
}
