import type { components } from '@assam/contracts';

export type Me = components['schemas']['MeDto'];
export type AuthStatus = components['schemas']['AuthStatusDto'];
export type AccountContext = {
  email?: string;
  phone?: string;
  intentId?: string;
};

export async function restoredAccountPage(me: Me): Promise<string> {
  const next = nextAccountPage(me);
  if (me.nextStep !== 'ready') return next;
  const context = await accountRequest<AccountContext>('/auth/context');
  return context.intentId ? `/contact/continue/${context.intentId}` : next;
}
type Csrf = components['schemas']['CsrfDto'];

export class AccountError extends Error {
  constructor(
    public readonly code: string,
    public readonly status: number,
  ) {
    super(accountMessage(code));
  }
}
function accountMessage(code: string): string {
  const messages: Record<string, string> = {
    AUTH_NOT_CONFIGURED:
      'Account services are not connected yet. You can keep browsing the marketplace.',
    AUTH_PROVIDER_UNAVAILABLE:
      'Account services could not be reached. Please try again shortly.',
    AUTH_REJECTED:
      'Those details or that code could not be confirmed. Check them or request a new code if it has expired.',
    AUTH_RATE_LIMITED: 'Too many attempts. Please wait before trying again.',
    RATE_LIMITED: 'Too many attempts. Please wait before trying again.',
    AUTH_REQUIRED: 'Please sign in to continue.',
    SESSION_EXPIRED: 'Your session has expired. Sign in again to continue.',
    CSRF_REJECTED: 'Your form session has expired. Please try again.',
    ACCOUNT_RESTRICTED:
      'This account cannot continue. Please contact platform support.',
    IDENTITY_RECONCILIATION_REQUIRED:
      'Your account needs a secure identity review before it can continue.',
    PHONE_VERIFICATION_SAFETY_REQUIRED:
      'Phone verification is not available yet. Your account cannot contact suppliers until verification is available and complete.',
    RECOVERY_CONTEXT_REQUIRED:
      'Request a recovery code in this browser before continuing.',
    CONTACT_UNAVAILABLE: 'This supplier is not available for contact.',
    CONTACT_INTENT_EXPIRED:
      'This contact selection has expired. Return to the supplier to choose again.',
    CONTACT_INTENT_NOT_FOUND:
      'This contact selection is unavailable in this browser.',
    PROFESSIONAL_PROFILE_REQUIRED:
      'Add your professional purpose before contacting a supplier.',
    EMAIL_VERIFICATION_REQUIRED: 'Confirm your email before continuing.',
    PHONE_VERIFICATION_REQUIRED: 'Confirm your phone before continuing.',
    OTP_INVALID:
      'The phone code is invalid or expired. Request a new code and try again.',
    OTP_THROTTLED: 'Wait before requesting another phone code.',
    PHONE_UNAVAILABLE: 'This phone number cannot be used for this account.',
    SMS_DELIVERY_UNAVAILABLE: 'Phone delivery is temporarily unavailable.',
    PUBLICATION_LOCKED: 'This profile is locked in its current review state.',
    INVALID_BUSINESS_DETAILS: 'Enter complete business details before saving.',
    INVALID_TEA_DETAILS: 'Enter a complete tea product name.',
    RATE_NOT_FOUND: 'This business or rate is unavailable to your account.',
    RATE_CONFLICT:
      'The rate changed or is unavailable for that action. Reload and try again.',
    RATE_INVALID_VALIDITY:
      'Choose a valid start date and an end date on or after it.',
    RATE_INVALID_MINIMUM: 'Enter a minimum quantity greater than zero.',
    RATE_INVALID_TERMS: 'Remove invalid characters from the rate details.',
    RATE_INVALID_PRODUCT:
      'Choose a product from this company with matching tea classifications.',
    RATE_EXPIRED: 'Set a current end date before submitting this rate.',
    RATE_PUBLICATION_LOCKED:
      'Publish the company and any linked product before submitting this rate.',
    INVALID_TEA_SPECIFICATIONS:
      'Enter specification text up to 500 characters per field.',
    INVALID_TEA_TAXONOMY: 'Choose active tea type and origin classifications.',
    PRODUCT_REVIEW_CONFLICT:
      'The product review changed. Reload and try again.',
    INVALID_CONTACT_DESTINATION:
      'Enter a valid contact destination for this channel.',
    INVALID_CONTACT_KIND: 'Choose a supported contact channel.',
    PRODUCT_NOT_EDITABLE:
      'This tea product is unavailable or locked for editing.',
    INVALID_EVIDENCE_FILE: 'Use a PDF, JPEG or PNG document up to 10 MB.',
    INVALID_EVIDENCE_KIND: 'Choose the document category.',
    EVIDENCE_UNSAFE: 'This private document did not pass its safety scan.',
    VERIFICATION_EVIDENCE_REQUIRED:
      'Select a distinct private document for each required category.',
    VERIFICATION_CONFLICT:
      'The verification state changed. Reload and try again.',
    VERIFICATION_INELIGIBLE:
      'Your business must be published before you can request verification.',
    EVIDENCE_REQUIRED:
      'Add a business identity document and proof that you represent this business.',
    SUBMISSION_INCOMPLETE:
      'Complete the company description, business category and tea specialization before submitting.',
    NO_PENDING_CHANGES: 'Prepare a profile or contact change first.',
    EVIDENCE_STORAGE_UNAVAILABLE:
      'Private document upload is not configured in this environment.',
    MEDIA_STORAGE_UNAVAILABLE:
      'Media storage is not configured in this environment.',
    INVALID_MEDIA_FILE:
      'Use a JPEG or PNG image, or a PDF brochure, within the stated size and dimension limits.',
    UNSAFE_BROCHURE:
      'Use a static, unencrypted brochure without embedded files or actions.',
    INVALID_MEDIA_CATEGORY: 'Choose a supported media category.',
    INVALID_MEDIA_DETAILS: 'Add a description and usage-rights statement.',
    INVALID_MEDIA_SCOPE:
      'Choose a tea product from this business for product images.',
    MEDIA_NOT_FOUND: 'Media was not found or is no longer available.',
    MEDIA_CONFLICT: 'The media changed. Reload and try again.',
    MEDIA_SCAN_UNAVAILABLE:
      'Document scanning is not configured for this environment.',
  };
  return (
    messages[code] ??
    'We could not complete that request. Check your details and try again.'
  );
}

export async function accountRequest<T>(
  path: string,
  method = 'GET',
  body?: unknown,
): Promise<T> {
  const headers: Record<string, string> = {};
  if (method !== 'GET') {
    const csrf = await accountRequest<Csrf>('/auth/csrf');
    headers['x-csrf-token'] = csrf.csrfToken;
    headers['Content-Type'] = 'application/json';
  }
  let response: Response;
  try {
    response = await fetch(`/api/account${path}`, {
      method,
      headers,
      credentials: 'same-origin',
      cache: 'no-store',
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  } catch {
    throw new AccountError('AUTH_PROVIDER_UNAVAILABLE', 503);
  }
  const data = await response.json();
  if (!response.ok)
    throw new AccountError(
      typeof data.error_code === 'string' ? data.error_code : 'UNKNOWN',
      response.status,
    );
  return data as T;
}

export function nextAccountPage(me: Me): string {
  if (me.nextStep === 'verify-email') return '/account/verify-email';
  if (me.nextStep === 'verify-phone') return '/account/verify-phone';
  if (me.nextStep === 'professional-profile')
    return '/account/professional-profile';
  return '/account';
}
