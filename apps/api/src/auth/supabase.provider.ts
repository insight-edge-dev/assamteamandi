import { Injectable } from '@nestjs/common';
import {
  createClient,
  type Session,
  type SupabaseClient,
} from '@supabase/supabase-js';
import {
  AuthProvider,
  type ProviderTokens,
  type ProviderUser,
} from './provider';
import { authConfig, authUnavailable } from './auth.config';
import { requireSafeProviderPhoneChange } from './identity-policy';
import { ApiProblem } from '../common/api-problem';

@Injectable()
export class SupabaseAuthProvider extends AuthProvider {
  get ready() {
    return authConfig().providerReady;
  }
  private client(accessToken?: string): SupabaseClient {
    const config = authConfig();
    if (!config.providerReady) authUnavailable();
    return createClient(config.url, config.publishableKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
      global: {
        ...(accessToken
          ? { headers: { Authorization: `Bearer ${accessToken}` } }
          : {}),
        fetch: (url, options) =>
          fetch(url, { ...options, signal: AbortSignal.timeout(8000) }),
      },
    });
  }
  private fail(error: unknown): never {
    const status =
      error && typeof error === 'object' && 'status' in error
        ? Number(error.status)
        : 0;
    if (status === 429)
      throw new ApiProblem(
        'AUTH_RATE_LIMITED',
        'Too many attempts. Please wait before trying again.',
        429,
      );
    if (status >= 400 && status < 500)
      throw new ApiProblem(
        'AUTH_REJECTED',
        'Those details or that code could not be confirmed. Check them or request a new code.',
        401,
      );
    throw new ApiProblem(
      'AUTH_PROVIDER_UNAVAILABLE',
      'Account services could not be reached. Please try again later.',
      503,
    );
  }
  private tokens(session: Session | null): ProviderTokens {
    if (!session?.access_token || !session.refresh_token || !session.expires_at)
      this.fail({ status: 401 });
    return {
      accessToken: session.access_token,
      refreshToken: session.refresh_token,
      expiresAt: session.expires_at,
      subject: session.user.id,
    };
  }
  async signUp(input: {
    fullName: string;
    email: string;
    password: string;
    phone: string;
  }) {
    const { error } = await this.client().auth.signUp({
      email: input.email,
      password: input.password,
      options: {
        data: { full_name: input.fullName, pending_phone: input.phone },
      },
    });
    if (error) this.fail(error);
    // Duplicate signup responses can be obfuscated: do not trust/bind their user ID.
  }
  async signIn(email: string, password: string) {
    const { data, error } = await this.client().auth.signInWithPassword({
      email,
      password,
    });
    if (error) this.fail(error);
    return this.tokens(data.session);
  }
  async getUser(accessToken: string): Promise<ProviderUser> {
    const { data, error } =
      await this.client(accessToken).auth.getUser(accessToken);
    if (error || !data.user || data.user.is_anonymous)
      this.fail(error ?? { status: 401 });
    return data.user;
  }
  async refresh(refreshToken: string) {
    const { data, error } = await this.client().auth.refreshSession({
      refresh_token: refreshToken,
    });
    if (error) this.fail(error);
    return this.tokens(data.session);
  }
  async signOut(accessToken: string, refreshToken: string) {
    const client = this.client();
    const { error: setError } = await client.auth.setSession({
      access_token: accessToken,
      refresh_token: refreshToken,
    });
    if (setError) this.fail(setError);
    const { error } = await client.auth.signOut({ scope: 'local' });
    if (error) this.fail(error);
  }
  async resendEmail(email: string) {
    const { error } = await this.client().auth.resend({
      type: 'signup',
      email,
    });
    if (error) this.fail(error);
  }
  async confirmEmail(email: string, code: string) {
    const { data, error } = await this.client().auth.verifyOtp({
      type: 'signup',
      email,
      token: code,
    });
    if (error) this.fail(error);
    return this.tokens(data.session);
  }
  async requestRecovery(email: string) {
    const { error } = await this.client().auth.resetPasswordForEmail(email);
    if (error && error.status === 429) this.fail(error);
    // A uniform response prevents account enumeration, including provider rejection.
  }
  async resetPassword(email: string, code: string, password: string) {
    const client = this.client();
    const { data, error } = await client.auth.verifyOtp({
      type: 'recovery',
      email,
      token: code,
    });
    if (
      error ||
      !data.user ||
      data.user.email?.toLowerCase() !== email.toLowerCase()
    )
      this.fail(error ?? { status: 401 });
    const { error: updateError } = await client.auth.updateUser({ password });
    if (updateError) this.fail(updateError);
    await client.auth.signOut({ scope: 'global' });
    // Recovery never establishes an application session or bypasses phone verification.
    return data.user.id;
  }
  async requestPhone(): Promise<void> {
    // No call to updateUser until upstream pending-phone uniqueness is guaranteed.
    // See Supabase KB: duplicate phone_change lookups can mutate another user first.
    return requireSafeProviderPhoneChange();
  }
  async verifyPhone(): Promise<ProviderTokens> {
    return requireSafeProviderPhoneChange();
  }
}
