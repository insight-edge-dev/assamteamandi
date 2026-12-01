import nodemailer from 'nodemailer';
import { z } from 'zod';
import { emailSchema } from '../identity-policy';
import type { AuthEmailDelivery } from './delivery';

export const resendSmtpSettings = z.object({
  AUTH_SMTP_HOST: z.literal('smtp.resend.com'),
  AUTH_SMTP_PORT: z.literal('465'),
  AUTH_SMTP_TLS: z.literal('tls'),
  AUTH_SMTP_USER: z.literal('resend'),
  AUTH_SMTP_PASSWORD: z
    .string()
    .trim()
    .min(1)
    .refine(
      (value) =>
        !/^(?:RESEND_API_KEY_HERE|YOUR_API_KEY|<server-only secret>)$/i.test(
          value,
        ),
    ),
  AUTH_SMTP_FROM: emailSchema,
  AUTH_SMTP_VERIFIED_DOMAIN: z.hostname(),
});

const settings = resendSmtpSettings.extend({
  AUTH_LIVE_EMAIL_RECIPIENTS: z
    .string()
    .transform((value) => value.split(',').map((email) => email.trim()))
    .pipe(z.array(emailSchema).min(1).max(20)),
});

export function createResendSmtpTransport(
  env: z.infer<typeof resendSmtpSettings>,
) {
  return nodemailer.createTransport({
    host: env.AUTH_SMTP_HOST,
    port: Number(env.AUTH_SMTP_PORT),
    secure: true,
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

export function resendEmailDelivery(
  config: NodeJS.ProcessEnv,
  api: URL,
  web: URL,
): AuthEmailDelivery | null {
  const result = settings.safeParse(config);
  if (!result.success) return null;
  const env = result.data;
  if (
    env.AUTH_SMTP_FROM.split('@')[1] !==
    env.AUTH_SMTP_VERIFIED_DOMAIN.toLowerCase()
  )
    return null;
  const recipients = new Set(env.AUTH_LIVE_EMAIL_RECIPIENTS);
  const transport = createResendSmtpTransport(env);

  return {
    async sendLink({ to, link, purpose }) {
      try {
        const destination = emailSchema.parse(to);
        if (!recipients.has(destination)) return;
        const target = new URL(link);
        if (target.origin !== api.origin || target.username || target.password)
          throw new Error();
        const verify = purpose === 'verify-email';
        const token = verify
          ? target.pathname === '/v1/auth/verify-email' &&
            target.searchParams.get('token')
          : /^\/v1\/auth\/reset-password\/([^/]+)$/.exec(target.pathname)?.[1];
        if (!token || !/^[A-Za-z0-9._~-]{1,4096}$/.test(token))
          throw new Error();
        const page = new URL(`/account/${purpose}`, web);
        page.hash = new URLSearchParams({ token }).toString();
        const subject = verify
          ? 'Verify your Assam Tea Mandi email'
          : 'Reset your Assam Tea Mandi password';
        // A timeout may follow acceptance, so use the existing resend flow for retries.
        const receipt = await transport.sendMail({
          from: env.AUTH_SMTP_FROM,
          to: destination,
          subject,
          text: `${subject}: ${page.href}\n\nThis link expires in 15 minutes.`,
        });
        if (
          receipt.accepted.length !== 1 ||
          receipt.rejected.length ||
          receipt.accepted[0]?.toLowerCase() !== destination
        )
          throw new Error();
      } catch {
        throw new Error('Email delivery unavailable.');
      }
    },
  };
}
