export const phoneOtpLifetimeMinutes = 10;
/** Lifetime of an email-address change link (S82). */
export const emailChangeLifetimeMinutes = 30;

export type EmailLinkPurpose =
  'verify-email' | 'reset-password' | 'change-email';

export type SecurityNotice =
  | 'password-changed'
  | 'phone-changed'
  | 'email-change-requested'
  | 'email-changed'
  | 'account-deletion-requested'
  | 'account-deletion-approved'
  | 'account-deletion-rejected'
  | 'account-deletion-cancelled';

export interface AuthEmailDelivery {
  sendLink(message: {
    to: string;
    link: string;
    purpose: EmailLinkPurpose;
  }): Promise<void>;
  /** Fixed-text security notice; carries no link, code or account data. */
  sendNotice?(message: { to: string; notice: SecurityNotice }): Promise<void>;
  /**
   * Readiness probe (connect and authenticate, send nothing). Resolves false
   * rather than throwing, and never exposes transport errors.
   */
  ready?(): Promise<boolean>;
}

export interface AuthSmsDelivery {
  sendVerificationCode(message: { to: string; code: string }): Promise<void>;
}
