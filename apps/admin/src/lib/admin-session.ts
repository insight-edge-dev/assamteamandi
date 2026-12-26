import 'server-only';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import type { components } from '@assam/contracts';
import { readRelayConfig, relayIdentity } from '@assam/config/ingress.cjs';

export type AdminIdentity = components['schemas']['AdminIdentityDto'];
const production = () =>
  ['production', 'staging'].includes(
    process.env.DEPLOYMENT_ENV ?? process.env.NODE_ENV ?? '',
  );
export const adminCookieName = () =>
  production() ? '__Host-atm_admin' : 'atm_admin';

function key(): Buffer | null {
  const encoded = process.env.ADMIN_SESSION_ENCRYPTION_KEY ?? '';
  const result = Buffer.from(encoded, 'base64');
  return result.length === 32 && result.toString('base64') === encoded
    ? result
    : null;
}

function adminOrigin(value?: string) {
  try {
    const url = new URL(value ?? '');
    if (
      url.href === `${url.origin}/` &&
      (url.protocol === 'https:' ||
        (!production() &&
          url.protocol === 'http:' &&
          ['localhost', '127.0.0.1'].includes(url.hostname)))
    )
      return url.origin;
  } catch {
    return null;
  }
  return null;
}

function apiConfig() {
  const origin = adminOrigin(process.env.ADMIN_BASE_URL);
  const api = adminOrigin(process.env.API_BASE_URL);
  const bridgeKey = process.env.ADMIN_API_SHARED_KEY ?? '';
  if (
    !origin ||
    !api ||
    !key() ||
    bridgeKey === process.env.ADMIN_SESSION_ENCRYPTION_KEY ||
    !/^[A-Za-z0-9+/]{43}=$/.test(bridgeKey)
  )
    return null;
  return { origin, api, bridgeKey };
}

export async function requireAdminActionOrigin() {
  const origin = adminOrigin(process.env.ADMIN_BASE_URL);
  if (!origin || (await headers()).get('origin') !== origin)
    redirect('/unauthorized');
}

async function adminRequest(
  path: string,
  init?: { token?: string; method?: 'POST'; body?: object },
) {
  const config = apiConfig();
  if (!config) throw new Error('Admin service is temporarily unavailable.');
  const ingress = readRelayConfig(process.env);
  const client = ingress ? relayIdentity(await headers(), ingress) : {};
  return fetch(`${ingress?.api ?? config.api}/v1/admin/${path}`, {
    method: init?.method,
    body: init?.body && JSON.stringify(init.body),
    headers: {
      ...client,
      origin: config.origin,
      'x-admin-api-key': config.bridgeKey,
      ...(init?.token && { authorization: `Bearer ${init.token}` }),
      ...(init?.body && { 'content-type': 'application/json' }),
    },
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(
      /^(applications|changes|media-reviews|verifications)\//.test(path)
        ? 30_000
        : 8000,
    ),
  });
}

export async function adminLoginReady(): Promise<boolean> {
  if (!apiConfig()) return false;
  try {
    const response = await adminRequest('auth/status');
    return (
      response.ok &&
      ((await response.json()) as { ready?: boolean }).ready === true
    );
  } catch {
    return false;
  }
}

type AdminSession = { accessToken: string; expiresAt: number };
function seal(session: AdminSession): string {
  const secret = key();
  if (!secret) throw new Error('Admin session is unavailable.');
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', secret, nonce);
  cipher.setAAD(Buffer.from('assam-admin-session-v2'));
  const body = Buffer.concat([
    cipher.update(JSON.stringify(session), 'utf8'),
    cipher.final(),
  ]);
  return Buffer.concat([nonce, cipher.getAuthTag(), body]).toString(
    'base64url',
  );
}
function open(value: string): AdminSession | null {
  const secret = key();
  if (!secret) return null;
  try {
    const raw = Buffer.from(value, 'base64url');
    if (raw.length < 29) return null;
    const decipher = createDecipheriv(
      'aes-256-gcm',
      secret,
      raw.subarray(0, 12),
    );
    decipher.setAAD(Buffer.from('assam-admin-session-v2'));
    decipher.setAuthTag(raw.subarray(12, 28));
    const parsed = JSON.parse(
      Buffer.concat([
        decipher.update(raw.subarray(28)),
        decipher.final(),
      ]).toString(),
    ) as AdminSession;
    if (
      typeof parsed.accessToken !== 'string' ||
      !Number.isFinite(parsed.expiresAt) ||
      parsed.expiresAt <= Date.now() + 5000
    )
      return null;
    return parsed;
  } catch {
    return null;
  }
}

function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    secure: production(),
    sameSite: 'strict' as const,
    path: '/',
    maxAge,
    priority: 'high' as const,
  };
}

export async function signInAdmin(email: string, password: string) {
  if (!apiConfig()) return 'unavailable';
  const response = await adminRequest('auth/login', {
    method: 'POST',
    body: { email, password },
  });
  if (
    response.status === 401 ||
    response.status === 403 ||
    response.status === 422 ||
    response.status === 429
  )
    return 'rejected';
  if (!response.ok) return 'unavailable';
  const session =
    (await response.json()) as components['schemas']['AdminSessionDto'];
  const expiry = Date.parse(session.expiresAt);
  const maxAge = Math.min(Math.floor((expiry - Date.now()) / 1000), 3600);
  if (!session.accessToken || !Number.isFinite(maxAge) || maxAge <= 5)
    return 'unavailable';
  (await cookies()).set(
    adminCookieName(),
    seal({ accessToken: session.accessToken, expiresAt: expiry }),
    cookieOptions(maxAge),
  );
  return 'authenticated';
}

async function browserSession() {
  const encoded = (await cookies()).get(adminCookieName())?.value;
  return encoded ? open(encoded) : null;
}

export async function adminApplicationRequest(
  path:
    | `applications${string}`
    | `companies${string}`
    | `changes/${string}`
    | `media-reviews${string}`
    | `product-reviews${string}`
    | `rate-reviews${string}`
    | `knowledge/${string}`
    | `reference-rates${string}`
    | `verifications${string}`
    | `account-deletions${string}`,
  body?: object,
) {
  const session = await browserSession();
  if (!session) redirect('/login');
  const response = await adminRequest(path, {
    token: session.accessToken,
    ...(body && { method: 'POST', body }),
  });
  if (response.status === 401) redirect('/login');
  if (response.status === 403 && !body) redirect('/unauthorized');
  return response;
}

/**
 * Read-only pending total for a review queue the administrator can already
 * open. Never redirects: any failure returns null so the dashboard can say the
 * count is unavailable instead of guessing.
 */
export async function adminQueueTotal(
  path:
    | `applications?${string}`
    | `changes/${'revisions' | 'contacts'}?${string}`
    | `media-reviews?${string}`
    | `product-reviews?${string}`
    | `rate-reviews?${string}`
    | `knowledge/articles?${string}`
    | `verifications?${string}`,
): Promise<number | null> {
  try {
    const session = await browserSession();
    if (!session) return null;
    const response = await adminRequest(path, { token: session.accessToken });
    if (!response.ok) return null;
    const body = (await response.json()) as { total?: unknown };
    return typeof body.total === 'number' ? body.total : null;
  } catch {
    return null;
  }
}

export async function currentAdmin(): Promise<AdminIdentity | null> {
  const session = await browserSession();
  if (!session) return null;
  const response = await adminRequest('me', { token: session.accessToken });
  if (response.status === 401) return null;
  if (response.status === 403) redirect('/unauthorized');
  if (!response.ok)
    throw new Error('Admin service is temporarily unavailable.');
  return response.json() as Promise<AdminIdentity>;
}

export async function signOutAdmin() {
  const session = await browserSession();
  if (session) {
    const response = await adminRequest('auth/logout', {
      method: 'POST',
      token: session.accessToken,
    });
    if (response.status !== 204 && response.status !== 401)
      throw new Error('Admin service is temporarily unavailable.');
  }
  (await cookies()).set(adminCookieName(), '', cookieOptions(0));
}
