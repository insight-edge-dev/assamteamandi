export const phoneOtpLifetimeMinutes = 10;

export type SecurityNotice =
  'password-changed' | 'phone-changed' | 'account-deletion-requested';

export interface AuthEmailDelivery {
  sendLink(message: {
    to: string;
    link: string;
    purpose: 'verify-email' | 'reset-password';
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
