import { z } from 'zod';
import type { AuthEmailDelivery, AuthSmsDelivery } from './delivery';
import { jskSmsDelivery, type JskSubmissionContract } from './jsk-sms';
import { resendEmailDelivery } from './resend-email';
import { emailSchema } from '../identity-policy';

const settings = z.object({
  BETTER_AUTH_SECRET: z.string().min(32),
  AUTH_PHONE_OTP_KEY: z.string().regex(/^[A-Za-z0-9+/]{43}=$/),
  API_BASE_URL: z.url(),
  WEB_BASE_URL: z.url(),
});

// Only a reviewed, account-specific JSK response contract can enable live delivery.
const jskContract: JskSubmissionContract | null = null;

export type SelfHostedDelivery = {
  email: AuthEmailDelivery;
  sms: AuthSmsDelivery | null;
  emailOnlyRecipient?: string;
  baseURL: string;
  secret: string;
  otpKey: Buffer;
};

export function liveDelivery(
  scope: 'admin' | 'marketplace' = 'admin',
): SelfHostedDelivery | null {
  if (
    process.env.DEPLOYMENT_ENV !== 'staging' ||
    process.env.NODE_ENV === 'test'
  )
    return null;
  const fullDelivery = process.env.SELF_HOSTED_LIVE_DELIVERY === 'enabled';
  const emailOnly = process.env.SELF_HOSTED_STAGING_EMAIL_ONLY === 'enabled';
  if (emailOnly ? fullDelivery || scope !== 'marketplace' : !fullDelivery)
    return null;
  const result = settings.safeParse(process.env);
  if (!result.success) return null;
  const env = result.data;
  const api = new URL(env.API_BASE_URL);
  const web = new URL(env.WEB_BASE_URL);
  if (
    [api, web].some(
      (url) => url.protocol !== 'https:' || url.href !== `${url.origin}/`,
    )
  )
    return null;
  const otpKey = Buffer.from(env.AUTH_PHONE_OTP_KEY, 'base64');
  if (
    otpKey.length !== 32 ||
    otpKey.toString('base64') !== env.AUTH_PHONE_OTP_KEY ||
    [
      env.AUTH_PHONE_OTP_KEY,
      process.env.AUTH_SESSION_SECRET,
      process.env.AUTH_TOKEN_ENCRYPTION_KEY,
    ].includes(env.BETTER_AUTH_SECRET)
  )
    return null;
  const recipient = emailOnly
    ? emailSchema.safeParse(process.env.AUTH_LIVE_EMAIL_RECIPIENTS?.trim())
    : null;
  if (recipient && !recipient.success) return null;
  const sms = emailOnly ? null : jskSmsDelivery(process.env, jskContract);
  if (!emailOnly && !sms) return null;
  const email = resendEmailDelivery(process.env, api, web);
  return email
    ? {
        email: emailOnly
          ? {
              async sendLink(message) {
                // Keep provider timing and failures out of public email responses.
                setImmediate(() => {
                  void email.sendLink(message).catch(() => undefined);
                });
              },
            }
          : email,
        sms,
        emailOnlyRecipient: recipient?.data,
        baseURL: api.origin,
        secret: env.BETTER_AUTH_SECRET,
        otpKey,
      }
    : null;
}
