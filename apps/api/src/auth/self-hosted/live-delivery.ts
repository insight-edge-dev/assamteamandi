import { z } from 'zod';
import type { AuthEmailDelivery, AuthSmsDelivery } from './delivery';
import { jskSmsDelivery, type JskSubmissionContract } from './jsk-sms';
import { resendEmailDelivery } from './resend-email';
import {
  backgroundEmail,
  parseSmtpSettings,
  smtpEmailDelivery,
} from './smtp-email';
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

/** Production delivery is misconfigured. The message names variables, never values. */
export class DeliveryConfigurationError extends Error {
  constructor(readonly settings: string[]) {
    super(`Account delivery configuration is invalid: ${settings.join(', ')}.`);
    this.name = 'ConfigurationError';
  }
}

/**
 * Configured SMS delivery, or null when no provider is configured. A provider
 * that is named but cannot be used is a configuration error, never a silent
 * fallback. No SMS provider is reviewed for production yet (docs/95): the
 * request/response contract, DLT entity and template IDs and sender ID must
 * come from the owner's provider account.
 */
function productionSms(config: NodeJS.ProcessEnv): AuthSmsDelivery | null {
  const provider = config.SMS_DELIVERY_PROVIDER?.trim();
  if (!provider) return null;
  const sms = provider === 'jsk' ? jskSmsDelivery(config, jskContract) : null;
  if (!sms) throw new DeliveryConfigurationError(['SMS_DELIVERY_PROVIDER']);
  return sms;
}

/**
 * Production account delivery: SMTP email is required; SMS is optional and
 * phone verification stays unavailable until a provider is configured. Any
 * invalid setting stops startup instead of falling back to offline delivery.
 */
function productionDelivery(): SelfHostedDelivery {
  const config = process.env;
  const invalid: string[] = [];
  if (config.NODE_ENV !== 'production') invalid.push('NODE_ENV');
  if (config.AUTH_EMAIL_DELIVERY !== 'smtp')
    invalid.push('AUTH_EMAIL_DELIVERY');
  // Staging-only switches must not leak into production.
  for (const key of [
    'SELF_HOSTED_LIVE_DELIVERY',
    'SELF_HOSTED_STAGING_EMAIL_ONLY',
    'AUTH_LIVE_EMAIL_RECIPIENTS',
    'AUTH_LIVE_SMS_RECIPIENTS',
    'ASSAM_LOCAL_DEMO',
  ])
    if (config[key]?.trim()) invalid.push(key);
  const base = settings.safeParse(config);
  if (!base.success)
    invalid.push(...base.error.issues.map(({ path }) => String(path[0])));
  const smtp = parseSmtpSettings(config);
  if ('invalidSettings' in smtp) invalid.push(...smtp.invalidSettings);
  if (!base.success || 'invalidSettings' in smtp)
    throw new DeliveryConfigurationError([...new Set(invalid)]);
  const env = base.data;
  const api = new URL(env.API_BASE_URL);
  const web = new URL(env.WEB_BASE_URL);
  if (api.protocol !== 'https:' || api.href !== `${api.origin}/`)
    invalid.push('API_BASE_URL');
  if (web.protocol !== 'https:' || web.href !== `${web.origin}/`)
    invalid.push('WEB_BASE_URL');
  const otpKey = Buffer.from(env.AUTH_PHONE_OTP_KEY, 'base64');
  if (
    otpKey.length !== 32 ||
    otpKey.toString('base64') !== env.AUTH_PHONE_OTP_KEY
  )
    invalid.push('AUTH_PHONE_OTP_KEY');
  if (
    [
      env.AUTH_PHONE_OTP_KEY,
      config.AUTH_SESSION_SECRET,
      config.AUTH_TOKEN_ENCRYPTION_KEY,
    ].includes(env.BETTER_AUTH_SECRET)
  )
    invalid.push('BETTER_AUTH_SECRET');
  if (invalid.length)
    throw new DeliveryConfigurationError([...new Set(invalid)]);
  return {
    email: backgroundEmail(smtpEmailDelivery(smtp.settings, api, web)),
    sms: productionSms(config),
    baseURL: api.origin,
    secret: env.BETTER_AUTH_SECRET,
    otpKey,
  };
}

export function liveDelivery(
  scope: 'admin' | 'marketplace' = 'admin',
): SelfHostedDelivery | null {
  if (process.env.DEPLOYMENT_ENV === 'production') return productionDelivery();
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
