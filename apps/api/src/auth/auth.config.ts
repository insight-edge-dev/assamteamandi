import { ApiProblem } from '../common/api-problem';

/*
 * Marketplace authentication configuration (S81).
 *
 * Better Auth (self-hosted, PostgreSQL-backed) is the only marketplace
 * identity provider. The Supabase relay that preceded it was removed in S81;
 * a deployment that still asks for it fails at startup instead of silently
 * running without working sign-in.
 */
export function authConfig() {
  const production = ['production', 'staging'].includes(
    process.env.DEPLOYMENT_ENV ?? process.env.NODE_ENV ?? '',
  );
  const secret = process.env.AUTH_SESSION_SECRET ?? '';
  const encodedKey = process.env.AUTH_TOKEN_ENCRYPTION_KEY ?? '';
  const encryptionKey = Buffer.from(encodedKey, 'base64');
  const sessionReady = secret.length >= 32 && encryptionKey.length === 32;
  if ((secret || encodedKey) && !sessionReady)
    throw new Error('Invalid authentication session configuration.');
  const provider = process.env.MARKETPLACE_AUTH_PROVIDER;
  if (provider !== undefined && provider !== '' && provider !== 'better-auth')
    throw new Error(
      'MARKETPLACE_AUTH_PROVIDER must be "better-auth" or unset; the Supabase provider was removed in S81.',
    );
  return {
    production,
    secret,
    encryptionKey,
    sessionReady,
    cookieName: production ? '__Host-atm_sid' : 'atm_sid',
    webOrigin: new URL(process.env.WEB_BASE_URL ?? 'http://localhost:3000')
      .origin,
    idleMs: 30 * 60 * 1000,
    absoluteMs: 8 * 60 * 60 * 1000,
  };
}

/**
 * Whether new accounts can be created. Production must opt in, so a public
 * launch never collects registrations by accident. Existing accounts keep
 * signing in, and recovery keeps working, either way.
 */
export function registrationOpen(): boolean {
  const mode = process.env.REGISTRATION_MODE;
  return mode ? mode === 'open' : !authConfig().production;
}

export function authUnavailable(): never {
  throw new ApiProblem(
    'AUTH_NOT_CONFIGURED',
    'Account services are not connected yet. Marketplace browsing is available.',
    503,
  );
}
