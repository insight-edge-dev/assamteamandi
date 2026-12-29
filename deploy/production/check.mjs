// Production environment preflight for the four /etc/atm/*.env files.
// Reports variable NAMES only, never values. Exit code 1 when blocked.
//
//   node deploy/production/check.mjs --stage=infrastructure|launch \
//     [--dir=/etc/atm] [--permissions]
//
// Stage "infrastructure": everything the services need to start.
// Stage "launch": additionally the credentials a public launch needs.
import { Buffer } from 'node:buffer';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import { pathToFileURL, URL } from 'node:url';
import ingress from '../../packages/config/ingress.cjs';
import domains from '../../packages/config/domains.cjs';

export const files = ['api', 'web', 'admin', 'migrate'];
const origins = domains.productionOrigins;
const loopbackApi = 'http://127.0.0.1:4400';
const database = { host: '127.0.0.1', port: '5433', name: 'atm' };

const stageSettings = { NODE_ENV: 'production', DEPLOYMENT_ENV: 'production' };
const fixed = {
  api: {
    ...stageSettings,
    API_PORT: '4400',
    WEB_BASE_URL: origins.web,
    API_BASE_URL: origins.api,
    ADMIN_BASE_URL: origins.admin,
    INGRESS_MODE: 'trusted',
    MARKETPLACE_AUTH_PROVIDER: 'better-auth',
    AUTH_EMAIL_DELIVERY: 'smtp',
  },
  web: {
    ...stageSettings,
    WEB_BASE_URL: origins.web,
    API_BASE_URL: origins.api,
    NEXT_PUBLIC_API_BASE_URL: origins.api,
    INGRESS_MODE: 'trusted',
    INGRESS_INTERNAL_API_URL: loopbackApi,
  },
  admin: {
    ...stageSettings,
    ADMIN_BASE_URL: origins.admin,
    API_BASE_URL: origins.api,
    INGRESS_MODE: 'trusted',
    INGRESS_INTERNAL_API_URL: loopbackApi,
  },
  migrate: { ...stageSettings },
};

const ingressKeys = ['INGRESS_EDGE_KEY', 'INGRESS_RELAY_KEY'];
const adminBridgeKeys = [
  'ADMIN_API_SHARED_KEY',
  'ADMIN_SESSION_ENCRYPTION_KEY',
];
/** Generated 32-byte base64 keys held by the API; all must be distinct. */
export const generatedKeys = [
  ...ingressKeys,
  'AUTH_SESSION_SECRET',
  'AUTH_TOKEN_ENCRYPTION_KEY',
  'BETTER_AUTH_SECRET',
  'AUTH_PHONE_OTP_KEY',
  'ADMIN_AUTH_SECRET',
  ...adminBridgeKeys,
];
const smtpKeys = [
  'AUTH_SMTP_HOST',
  'AUTH_SMTP_PORT',
  'AUTH_SMTP_TLS',
  'AUTH_SMTP_USER',
  'AUTH_SMTP_PASSWORD',
  'AUTH_SMTP_FROM',
  'AUTH_SMTP_VERIFIED_DOMAIN',
];
const cloudinaryKeys = [
  'CLOUDINARY_CLOUD_NAME',
  'CLOUDINARY_API_KEY',
  'CLOUDINARY_API_SECRET',
];

/** Allowed names per file; anything else is reported (secrets stay put). */
const allowed = {
  api: new Set([
    ...Object.keys(fixed.api),
    'PUBLIC_RATE_LIMIT',
    'REGISTRATION_MODE',
    'DATABASE_URL',
    ...generatedKeys,
    ...smtpKeys,
    'AUTH_SMTP_FROM_NAME',
    ...cloudinaryKeys,
  ]),
  web: new Set([
    ...Object.keys(fixed.web),
    ...ingressKeys,
    'NEXT_TELEMETRY_DISABLED',
  ]),
  admin: new Set([
    ...Object.keys(fixed.admin),
    ...ingressKeys,
    ...adminBridgeKeys,
    'NEXT_TELEMETRY_DISABLED',
  ]),
  migrate: new Set([...Object.keys(fixed.migrate), 'DATABASE_URL']),
};

/** Must never be set in production, in any file. */
export const forbiddenNames = [
  'SMS_DELIVERY_PROVIDER',
  'SELF_HOSTED_LIVE_DELIVERY',
  'SELF_HOSTED_STAGING_EMAIL_ONLY',
  'AUTH_LIVE_EMAIL_RECIPIENTS',
  'AUTH_LIVE_SMS_RECIPIENTS',
  'ASSAM_LOCAL_DEMO',
  'PRIVATE_MEDIA_DIR',
  'EMAIL_PROVIDER_API_KEY',
  'POSTGRES_PASSWORD',
];
export const forbiddenPrefixes = [
  'JSK_',
  'STAGING_',
  'PRIVATE_EVIDENCE_',
  'OIDC_',
  'ADMIN_GRANT_OPERATOR_',
];

const placeholder =
  /<[^>]*>|change[-_ ]?me|replace[-_ ]?me|your[-_ ]|example\.(?:com|invalid)|^x+$/i;

export function isKey(value) {
  return (
    typeof value === 'string' &&
    /^[A-Za-z0-9+/]{43}=$/.test(value) &&
    Buffer.from(value, 'base64').toString('base64') === value
  );
}

const set = (value) => typeof value === 'string' && value.trim() !== '';

function databaseIssue(value, user) {
  try {
    const url = new URL(value);
    return !(
      url.protocol === 'postgresql:' &&
      url.hostname === database.host &&
      url.port === database.port &&
      url.pathname === `/${database.name}` &&
      url.username === user &&
      /^[0-9a-f]{64}$/.test(url.password) &&
      !url.search &&
      !url.hash
    );
  } catch {
    return true;
  }
}

function databasePassword(value) {
  try {
    return new URL(value).password;
  } catch {
    return undefined;
  }
}

function smtpIssues(api) {
  const missing = smtpKeys.filter((key) => !set(api[key]));
  if (missing.length) return missing.map((key) => `api.${key}`);
  const issues = [];
  const { AUTH_SMTP_PORT: port, AUTH_SMTP_TLS: tls } = api;
  if (
    !/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/i.test(api.AUTH_SMTP_HOST) ||
    !api.AUTH_SMTP_HOST.includes('.')
  )
    issues.push('api.AUTH_SMTP_HOST');
  if (!['465', '587'].includes(port)) issues.push('api.AUTH_SMTP_PORT');
  if (
    !['tls', 'starttls'].includes(tls) ||
    (['465', '587'].includes(port) && (tls === 'tls') !== (port === '465'))
  )
    issues.push('api.AUTH_SMTP_TLS');
  const password = api.AUTH_SMTP_PASSWORD;
  if (password.length < 8 || placeholder.test(password))
    issues.push('api.AUTH_SMTP_PASSWORD');
  const from = /^[^\s,@<>]+@([^\s,@<>]+\.[^\s,@<>]+)$/.exec(api.AUTH_SMTP_FROM);
  if (
    !from ||
    from[1].toLowerCase() !== api.AUTH_SMTP_VERIFIED_DOMAIN.toLowerCase()
  )
    issues.push('api.AUTH_SMTP_FROM');
  return issues;
}

function cloudinaryState(api) {
  const present = cloudinaryKeys.filter((key) => set(api[key]));
  if (!present.length) return 'missing';
  const valid =
    /^[A-Za-z0-9_-]{1,100}$/.test(api.CLOUDINARY_CLOUD_NAME ?? '') &&
    /^\d{4,30}$/.test(api.CLOUDINARY_API_KEY ?? '') &&
    (api.CLOUDINARY_API_SECRET ?? '').length >= 12 &&
    !placeholder.test(api.CLOUDINARY_API_SECRET ?? '');
  return valid ? 'valid' : 'invalid';
}

/**
 * @param {{api: object, web: object, admin: object, migrate: object}} env
 * @param {{stage: 'infrastructure' | 'launch'}} options
 * @returns {{issues: string[], warnings: string[]}} names only
 */
export function productionIssues(env, { stage }) {
  if (!['infrastructure', 'launch'].includes(stage))
    throw new Error('Unknown stage.');
  const issues = [];
  const warnings = [];
  const { api, web, admin, migrate } = env;

  for (const scope of files) {
    const values = env[scope];
    for (const [key, value] of Object.entries(fixed[scope]))
      if (values[key] !== value) issues.push(`${scope}.${key}`);
    for (const [key, value] of Object.entries(values)) {
      if (!set(value)) continue;
      if (
        forbiddenNames.includes(key) ||
        forbiddenPrefixes.some((prefix) => key.startsWith(prefix))
      )
        issues.push(`${scope}.${key}:forbidden`);
      else if (!allowed[scope].has(key))
        issues.push(`${scope}.${key}:unexpected`);
    }
  }
  for (const scope of ['api', 'web', 'admin'])
    for (const name of domains.missingStage(env[scope]))
      issues.push(`${scope}.${name}`);
  for (const name of domains.invalidProductionOrigins(api, [
    'WEB_BASE_URL',
    'API_BASE_URL',
    'ADMIN_BASE_URL',
  ]))
    issues.push(`api.${name}`);
  for (const name of domains.invalidProductionOrigins(web, [
    'WEB_BASE_URL',
    'API_BASE_URL',
    'NEXT_PUBLIC_API_BASE_URL',
  ]))
    issues.push(`web.${name}`);
  for (const name of domains.invalidProductionOrigins(admin, [
    'ADMIN_BASE_URL',
    'API_BASE_URL',
  ]))
    issues.push(`admin.${name}`);

  // Generated keys: format, then distinctness across every secret.
  for (const key of generatedKeys)
    if (!isKey(api[key])) issues.push(`api.${key}`);
  const secrets = [
    ...generatedKeys.map((key) => api[key]),
    databasePassword(api.DATABASE_URL),
    databasePassword(migrate.DATABASE_URL),
  ].filter(set);
  if (new Set(secrets).size !== secrets.length)
    issues.push('secrets.not-distinct');

  for (const key of ingressKeys) {
    if (web[key] !== api[key]) issues.push(`web.${key}:differs-from-api`);
    if (admin[key] !== api[key]) issues.push(`admin.${key}:differs-from-api`);
  }
  for (const key of adminBridgeKeys)
    if (admin[key] !== api[key]) issues.push(`admin.${key}:differs-from-api`);
  try {
    ingress.readIngressConfig(api);
    ingress.readRelayConfig(web);
    ingress.readRelayConfig(admin);
  } catch {
    issues.push('ingress.trusted-configuration');
  }

  if (databaseIssue(api.DATABASE_URL, 'atm_app'))
    issues.push('api.DATABASE_URL');
  if (databaseIssue(migrate.DATABASE_URL, 'atm_owner'))
    issues.push('migrate.DATABASE_URL');

  if (set(api.PUBLIC_RATE_LIMIT)) {
    const limit = Number(api.PUBLIC_RATE_LIMIT);
    if (!Number.isInteger(limit) || limit < 1 || limit > 10000)
      issues.push('api.PUBLIC_RATE_LIMIT');
  }
  // Unset is safe: production then keeps registration closed.
  if (
    set(api.REGISTRATION_MODE) &&
    !['open', 'closed'].includes(api.REGISTRATION_MODE)
  )
    issues.push('api.REGISTRATION_MODE');
  if (
    set(api.AUTH_SMTP_FROM_NAME) &&
    !/^[\p{L}\p{N} .,'&-]{1,80}$/u.test(api.AUTH_SMTP_FROM_NAME)
  )
    issues.push('api.AUTH_SMTP_FROM_NAME');

  // The API refuses to start in production without complete SMTP settings.
  issues.push(...smtpIssues(api));

  const cloudinary = cloudinaryState(api);
  if (cloudinary === 'invalid')
    issues.push('api.CLOUDINARY:incomplete-or-invalid');
  if (cloudinary === 'missing') {
    if (stage === 'launch') issues.push('api.CLOUDINARY:required-for-launch');
    else warnings.push('api.CLOUDINARY:pending (media uploads unavailable)');
  }
  return { issues: [...new Set(issues)], warnings };
}

/** Each file must be owned by root and unreadable by group and others. */
export function permissionIssues(dir) {
  const issues = [];
  for (const scope of files) {
    try {
      const stats = statSync(join(dir, `${scope}.env`));
      if (stats.uid !== 0 || (stats.mode & 0o077) !== 0)
        issues.push(`${scope}.env:permissions`);
    } catch {
      issues.push(`${scope}.env:unreadable`);
    }
  }
  return issues;
}

export function loadFiles(dir) {
  return Object.fromEntries(
    files.map((scope) => [
      scope,
      parseEnv(readFileSync(join(dir, `${scope}.env`), 'utf8')),
    ]),
  );
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const option = (name, fallback) =>
    process.argv
      .find((arg) => arg.startsWith(`--${name}=`))
      ?.slice(name.length + 3) ?? fallback;
  const stage = option('stage', 'infrastructure');
  const dir = option('dir', '/etc/atm');
  let result;
  try {
    result = productionIssues(loadFiles(dir), { stage });
    if (process.argv.includes('--permissions'))
      result.issues.push(...permissionIssues(dir));
  } catch {
    result = {
      issues: ['supply-readable-api-web-admin-and-migrate-env-files'],
      warnings: [],
    };
  }
  console.log(
    JSON.stringify(
      {
        outcome: result.issues.length ? 'BLOCKED' : 'CONFIGURATION_VALID',
        stage,
        ...result,
      },
      null,
      2,
    ),
  );
  if (result.issues.length) process.exitCode = 1;
}
