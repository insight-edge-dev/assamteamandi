export const phoneOtpLifetimeMinutes = 10;

export interface AuthEmailDelivery {
  sendLink(message: {
    to: string;
    link: string;
    purpose: 'verify-email' | 'reset-password';
  }): Promise<void>;
}

export interface AuthSmsDelivery {
  sendVerificationCode(message: { to: string; code: string }): Promise<void>;
}
