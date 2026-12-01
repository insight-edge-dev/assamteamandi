import { z } from 'zod';
import type { ProviderUser } from './provider';
import { ApiProblem } from '../common/api-problem';

export const fullNameSchema = z.string().trim().min(2).max(120);
export const emailSchema = z
  .email()
  .max(254)
  .transform((value) => value.trim().toLowerCase());
export const phoneSchema = z.string().regex(/^\+[1-9]\d{1,14}$/);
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

/** Local reservations cannot prove uniqueness in Supabase's pending phone_change column. */
export function requireSafeProviderPhoneChange(): never {
  throw new ApiProblem(
    'PHONE_VERIFICATION_SAFETY_REQUIRED',
    'Phone verification is not connected yet. Your account has not been marked verified.',
    503,
  );
}
