import { randomBytes } from 'node:crypto';
import { TokenVault } from '../src/auth/token-vault';
import { authConfig } from '../src/auth/auth.config';
import {
  requireVerifiedIdentity,
  requireSafeProviderPhoneChange,
} from '../src/auth/identity-policy';

describe('identity security boundaries', () => {
  it('pins provider origins and requires secure cookies in production', () => {
    const saved = { ...process.env };
    try {
      process.env.DEPLOYMENT_ENV = 'test';
      for (const value of [
        'file://localhost',
        'http://remote.example.invalid',
        'https://user:secret@example.invalid',
        'https://example.invalid/unapproved-path',
      ]) {
        process.env.SUPABASE_URL = value;
        expect(() => authConfig()).toThrow();
      }
      process.env.SUPABASE_URL = 'http://127.0.0.1:54321';
      expect(authConfig().production).toBe(false);
      process.env.DEPLOYMENT_ENV = 'production';
      expect(() => authConfig()).toThrow();
      process.env.SUPABASE_URL = 'https://fixture.example.invalid';
      expect(authConfig().cookieName).toBe('__Host-atm_sid');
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
  it('blocks unsafe provider verification before any provider-side mutation', () => {
    // Supabase documents ambiguous lookup when two users have the same pending phone.
    // A local reservation or a post-verification UUID check cannot undo that mutation.
    const mutateProvider = jest.fn();
    const attempt = () => {
      requireSafeProviderPhoneChange();
      mutateProvider();
    };
    expect(attempt).toThrow('Phone verification is not connected');
    expect(mutateProvider).not.toHaveBeenCalled();
  });
});
