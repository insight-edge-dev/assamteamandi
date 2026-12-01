import { ApiProblem } from '../common/api-problem';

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
  const url = (process.env.SUPABASE_URL ?? '').replace(/\/$/, '');
  if (url) {
    const parsed = new URL(url);
    if (
      parsed.username ||
      parsed.password ||
      parsed.search ||
      parsed.hash ||
      !['http:', 'https:'].includes(parsed.protocol) ||
      parsed.pathname !== '/' ||
      (parsed.protocol !== 'https:' &&
        (production || !['localhost', '127.0.0.1'].includes(parsed.hostname)))
    )
      throw new Error('Invalid authentication provider URL.');
  }
  const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY ?? '';
  const issuer = `${url}/auth/v1`;
  const marketplaceProvider =
    process.env.MARKETPLACE_AUTH_PROVIDER ?? 'supabase';
  if (!['supabase', 'better-auth'].includes(marketplaceProvider))
    throw new Error('Invalid marketplace authentication provider.');
  return {
    production,
    secret,
    encryptionKey,
    sessionReady,
    url,
    publishableKey,
    issuer,
    selfHostedMarketplace: marketplaceProvider === 'better-auth',
    providerReady: Boolean(url && publishableKey),
    cookieName: production ? '__Host-atm_sid' : 'atm_sid',
    webOrigin: new URL(process.env.WEB_BASE_URL ?? 'http://localhost:3000')
      .origin,
    idleMs: 30 * 60 * 1000,
    absoluteMs: 8 * 60 * 60 * 1000,
  };
}

export function authUnavailable(): never {
  throw new ApiProblem(
    'AUTH_NOT_CONFIGURED',
    'Account services are not connected yet. Marketplace browsing is available.',
    503,
  );
}
