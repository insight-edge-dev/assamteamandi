import { z } from 'zod';
import type { ProviderUser } from './provider';
import { ApiProblem } from '../common/api-problem';

export const fullNameSchema = z.string().trim().min(2).max(120);
export const emailSchema = z
  .email()
  .max(254)
  .transform((value) => value.trim().toLowerCase());
export const phoneSchema = z.string().regex(/^\+[1-9]\d{1,14}$/);
/**
 * Normalizes typed phone input to E.164 before validation. Indian forms are
 * accepted without the country code: 98765 43210, 098765-43210, 91 98765 43210,
 * 0091 98765 43210 and +91 0 98765 43210 all become +919876543210. Other
 * countries must already include their leading + and country code.
 */
export function normalizePhoneInput(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const compact = value.trim().replace(/[\s().-]/g, '');
  const indian = /^(?:\+91|0091|91)?0?([6-9]\d{9})$/.exec(compact);
  if (indian && (compact.startsWith('+91') || !compact.startsWith('+')))
    return `+91${indian[1]}`;
  return compact;
}
/** E.164 phone; a +91 number must be a valid Indian mobile. */
export const phoneInputPattern = /^(?:\+91[6-9]\d{9}|\+(?!91)[1-9]\d{1,14})$/;
export function normalizedProviderPhone(value: string): string {
  return phoneSchema.parse(value.startsWith('+') ? value : `+${value}`);
}
export function verificationState(user: ProviderUser) {
  const validDate = (value?: string) =>
    Boolean(
      value &&
      Number.isFinite(Date.parse(value)) &&
      Date.parse(value) <= Date.now(),
    );
  return {
    emailVerified: Boolean(user.email && validDate(user.email_confirmed_at)),
    phoneVerified: Boolean(
      user.phone && validDate(user.phone_confirmed_at) && !user.new_phone,
    ),
  };
}
export function requireVerifiedIdentity(user: ProviderUser) {
  const state = verificationState(user);
  if (!state.emailVerified)
    throw new ApiProblem(
      'EMAIL_VERIFICATION_REQUIRED',
      'Verify your email before continuing.',
      403,
    );
  if (!state.phoneVerified)
    throw new ApiProblem(
      'PHONE_VERIFICATION_REQUIRED',
      'Verify your phone before continuing.',
      403,
    );
  return {
    email: emailSchema.parse(user.email),
    phone: normalizedProviderPhone(user.phone!),
    emailVerifiedAt: new Date(user.email_confirmed_at!),
    phoneVerifiedAt: new Date(user.phone_confirmed_at!),
  };
}
