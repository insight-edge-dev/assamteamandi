import { randomBytes } from 'node:crypto';
import { TokenVault } from '../src/auth/token-vault';
import { authConfig } from '../src/auth/auth.config';
import { requireVerifiedIdentity } from '../src/auth/identity-policy';

describe('identity security boundaries', () => {
  it('accepts only Better Auth and requires secure cookies in production', () => {
    const saved = { ...process.env };
    try {
      process.env.DEPLOYMENT_ENV = 'test';
      delete process.env.MARKETPLACE_AUTH_PROVIDER;
      expect(authConfig().production).toBe(false);
      expect(authConfig().cookieName).toBe('atm_sid');
      process.env.MARKETPLACE_AUTH_PROVIDER = 'better-auth';
      expect(() => authConfig()).not.toThrow();
      // The removed Supabase relay, or any typo, must fail loudly at startup.
      for (const value of ['supabase', 'Better-Auth', 'none']) {
        process.env.MARKETPLACE_AUTH_PROVIDER = value;
        expect(() => authConfig()).toThrow(/better-auth/);
      }
      delete process.env.MARKETPLACE_AUTH_PROVIDER;
      process.env.DEPLOYMENT_ENV = 'production';
      expect(authConfig().cookieName).toBe('__Host-atm_sid');
      process.env.AUTH_SESSION_SECRET = 'too-short';
      expect(() => authConfig()).toThrow();
    } finally {
      for (const key of Object.keys(process.env))
        if (!(key in saved)) delete process.env[key];
      Object.assign(process.env, saved);
    }
  });
  it('encrypts tokens and authenticates both ciphertext and session binding', () => {
    const vault = new TokenVault(randomBytes(32));
    const encrypted = vault.seal('private-provider-refresh', 'session-a');
    expect(encrypted).not.toContain('private-provider-refresh');
    expect(vault.open(encrypted, 'session-a')).toBe('private-provider-refresh');
    expect(() => vault.open(encrypted, 'session-b')).toThrow();
    expect(() =>
      vault.open(`${encrypted.slice(0, -5)}aaaaa`, 'session-a'),
    ).toThrow();
  });
  it('does not trust metadata or generic confirmed_at for dual verification', () => {
    expect(() =>
      requireVerifiedIdentity({
        id: 'test',
        email: 'fixture@example.invalid',
        phone: '+12025550100',
        user_metadata: { email_verified: true, phone_verified: true },
      }),
    ).toThrow();
  });
  it('refuses stale phone confirmation during a pending change', () => {
    expect(() =>
      requireVerifiedIdentity({
        id: 'test',
        email: 'fixture@example.invalid',
        phone: '+12025550100',
        new_phone: '+12025550101',
        email_confirmed_at: '2026-01-01T00:00:00Z',
        phone_confirmed_at: '2026-01-01T00:00:00Z',
      }),
    ).toThrow();
  });
  it('rejects future confirmation timestamps', () => {
    expect(() =>
      requireVerifiedIdentity({
        id: 'test',
        email: 'fixture@example.invalid',
        phone: '+12025550100',
        email_confirmed_at: '2999-01-01T00:00:00Z',
        phone_confirmed_at: '2026-01-01T00:00:00Z',
      }),
    ).toThrow();
  });
});
