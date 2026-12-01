export type ProviderUser = {
  id: string;
  email?: string;
  phone?: string;
  email_confirmed_at?: string;
  phone_confirmed_at?: string;
  new_phone?: string;
  is_anonymous?: boolean;
  user_metadata?: Record<string, unknown>;
};
export type ProviderTokens = {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  subject: string;
};
export abstract class AuthProvider {
  abstract get ready(): boolean;
  abstract signUp(input: {
    fullName: string;
    email: string;
    password: string;
    phone: string;
  }): Promise<void>;
  abstract signIn(email: string, password: string): Promise<ProviderTokens>;
  abstract getUser(accessToken: string): Promise<ProviderUser>;
  abstract refresh(refreshToken: string): Promise<ProviderTokens>;
  abstract signOut(accessToken: string, refreshToken: string): Promise<void>;
  abstract resendEmail(email: string): Promise<void>;
  abstract confirmEmail(email: string, code: string): Promise<ProviderTokens>;
  abstract requestRecovery(email: string): Promise<void>;
  abstract resetPassword(
    email: string,
    code: string,
    password: string,
  ): Promise<string>;
  abstract requestPhone(accessToken: string, phone: string): Promise<void>;
  abstract verifyPhone(
    accessToken: string,
    phone: string,
    code: string,
  ): Promise<ProviderTokens>;
}
