import type { components } from '@assam/contracts';

export type Me = components['schemas']['MeDto'];
export type AuthStatus = components['schemas']['AuthStatusDto'];
export type AccountContext = {
  email?: string;
  phone?: string;
  intentId?: string;
  intentIds?: string[];
};

/*
 * Per-tab contact continuation (S81). Each tab remembers the selection it
 * started in sessionStorage, which browsers keep per tab. After sign-in a tab
 * resumes its own selection, but only if the API lists it for this session
 * and it is a UUID; the path is built here, never taken from input, so this
 * cannot become an open redirect. Otherwise the latest selection is used.
 */
const tabIntentKey = 'atm.contact.intent';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function rememberTabIntent(id: string) {
  try {
    if (uuid.test(id)) window.sessionStorage.setItem(tabIntentKey, id);
  } catch {
    /* Storage can be unavailable (privacy modes); fall back to the latest. */
  }
}

export function forgetTabIntent(id: string) {
  try {
    if (window.sessionStorage.getItem(tabIntentKey) === id)
      window.sessionStorage.removeItem(tabIntentKey);
  } catch {
    /* ignore */
  }
}

export function resumableIntent(context: AccountContext): string | undefined {
  const listed = context.intentIds?.length
    ? context.intentIds
    : context.intentId
      ? [context.intentId]
      : [];
  let own: string | null = null;
  try {
    own = window.sessionStorage.getItem(tabIntentKey);
  } catch {
    own = null;
  }
  const chosen = own && listed.includes(own) ? own : context.intentId;
  return chosen && uuid.test(chosen) && listed.includes(chosen)
    ? chosen
    : undefined;
}

/*
 * A guest's Save (S82) waits in this tab until sign-in completes. Slugs and
 * the return path are re-validated when read, and the path is limited to
 * Marketplace detail pages, so the stored value cannot redirect elsewhere.
 */
export type SaveTarget = { company: string; tea?: string };
const pendingSaveKey = 'atm.pending.save';
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const returnPattern =
  /^\/(?:companies|teas)(?:\/[a-z0-9]+(?:-[a-z0-9]+)*){0,3}$/;

export function rememberPendingSave(target: SaveTarget, path: string) {
  try {
    window.sessionStorage.setItem(
      pendingSaveKey,
      JSON.stringify({ ...target, path }),
    );
  } catch {
    /* Storage unavailable: the guest saves again after signing in. */
  }
}

async function completePendingSave(): Promise<string | null> {
  let stored: unknown = null;
  try {
    stored = JSON.parse(
      window.sessionStorage.getItem(pendingSaveKey) ?? 'null',
    );
    window.sessionStorage.removeItem(pendingSaveKey);
  } catch {
    return null;
  }
  const value = stored as { company?: unknown; tea?: unknown; path?: unknown };
  if (
    !value ||
    typeof value.company !== 'string' ||
    !slugPattern.test(value.company) ||
    (value.tea !== undefined &&
      (typeof value.tea !== 'string' || !slugPattern.test(value.tea)))
  )
    return null;
  try {
    await accountRequest(
      value.tea
        ? `/me/saved/teas/${value.company}/${value.tea}`
        : `/me/saved/suppliers/${value.company}`,
      'PUT',
      {},
    );
  } catch {
    return null;
  }
  return typeof value.path === 'string' && returnPattern.test(value.path)
    ? value.path
    : value.tea
      ? '/account/saved-teas'
      : '/account/saved-suppliers';
}

export async function restoredAccountPage(me: Me): Promise<string> {
  const next = nextAccountPage(me);
  if (me.nextStep !== 'ready') return next;
  const context = await accountRequest<AccountContext>('/auth/context');
  const intent = resumableIntent(context);
  // A waiting contact selection comes first; a pending save still completes.
  const saved = await completePendingSave();
  if (intent) return `/contact/continue/${intent}`;
  return saved ?? next;
}
type Csrf = components['schemas']['CsrfDto'];

export class AccountError extends Error {
  constructor(
    public readonly code: string,
    public readonly status: number,
  ) {
    super(accountMessage(code, status));
  }
}

// Generic codes from the API's structured error filter, and a status-based
// fallback so an unexpected code never reads as a form-input problem.
const GENERIC: Record<string, string> = {
  UNAUTHENTICATED: 'Please sign in to continue.',
  FORBIDDEN: 'Your account does not have access to this.',
  NOT_FOUND: 'This item is unavailable or no longer exists.',
  CONFLICT: 'This changed since you opened it. Reload and try again.',
  BAD_REQUEST: 'Some details need attention. Check them and try again.',
  VALIDATION_FAILED: 'Some details need attention. Check them and try again.',
  INTERNAL_ERROR:
    'Something went wrong on our side. Reload to check whether your change was saved before trying again.',
  SERVICE_UNAVAILABLE:
    'The service could not be reached. Please try again shortly.',
  INVALID_RESPONSE:
    'The service sent an unexpected response. Reload to check the current state.',
};

function statusCode(status: number): string | undefined {
  if (status === 401) return 'UNAUTHENTICATED';
  if (status === 403) return 'FORBIDDEN';
  if (status === 404) return 'NOT_FOUND';
  if (status === 409) return 'CONFLICT';
  if (status === 429) return 'RATE_LIMITED';
  if (status >= 500) return 'INTERNAL_ERROR';
  return undefined;
}

export function accountMessage(code: string, status = 0): string {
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
    // S82 buyer account.
    PASSWORD_UNCHANGED:
      'Choose a new password that differs from the current one.',
    PHONE_UNCHANGED: 'This is already your phone number.',
    EMAIL_INVALID: 'Enter a valid email address.',
    EMAIL_UNCHANGED: 'This is already your sign-in email.',
    EMAIL_CHANGE_RATE_LIMITED:
      'Too many email change requests today. Try again tomorrow.',
    EMAIL_CHANGE_LINK_INVALID:
      'This link is invalid, expired or already used. Request a new email change from your account.',
    EMAIL_CHANGE_UNAVAILABLE:
      'This email address cannot be used for your account. Request a change to a different address.',
    CURRENT_SESSION: 'Use Sign out to end the session you are using.',
    SESSION_NOT_FOUND: 'This session has already ended.',
    NOTIFICATION_NOT_FOUND: 'This notice is no longer available.',
    SAVE_TARGET_UNAVAILABLE: 'This listing is not available to save.',
    DELETION_CONFIRMATION_REQUIRED:
      'Type DELETE MY ACCOUNT exactly to confirm.',
    ACCOUNT_HAS_ORGANIZATION:
      'This account belongs to a business in Manufacturer Studio. Contact platform support to transfer or close the business first.',
    ACCOUNT_HAS_ADMIN_ACCESS:
      'Administrator access must be revoked before this account can be deleted.',
    CONTACT_CHANNEL_NOT_APPROVED:
      'Only an approved contact channel can be switched on or off.',
    CONTACT_CONFLICT: 'The contact setting changed. Reload and try again.',
  };
  const byStatus = statusCode(status);
  return (
    messages[code] ??
    GENERIC[code] ??
    (byStatus ? (messages[byStatus] ?? GENERIC[byStatus]) : undefined) ??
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
  let data: unknown;
  try {
    data = await response.json();
  } catch {
    // A proxy or gateway page (for example a 502) is not JSON. Report it as a
    // service failure rather than letting a parse error surface.
    throw new AccountError(
      response.ok
        ? 'INVALID_RESPONSE'
        : response.status >= 500
          ? 'SERVICE_UNAVAILABLE'
          : 'UNKNOWN',
      response.status,
    );
  }
  if (!response.ok) {
    const code = (data as { error_code?: unknown } | null)?.error_code;
    throw new AccountError(
      typeof code === 'string' ? code : 'UNKNOWN',
      response.status,
    );
  }
  return data as T;
}

export function nextAccountPage(me: Me): string {
  if (me.nextStep === 'verify-email') return '/account/verify-email';
  if (me.nextStep === 'verify-phone') return '/account/verify-phone';
  if (me.nextStep === 'professional-profile')
    return '/account/professional-profile';
  return '/account';
}
