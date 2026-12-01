import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { pathToFileURL, URL } from 'node:url';
import { Buffer } from 'node:buffer';
import ingress from '../../packages/config/ingress.cjs';

const webOrigin = 'https://staging.assamteamandi.com';
const apiOrigin = 'https://api-staging.assamteamandi.com';
const dbUser = 'assam_auth_staging';
const localApi = 'http://127.0.0.1:4400';

function isKey(input) {
  if (!input) return false;
  const bytes = Buffer.from(input, 'base64');
  return bytes.length === 32 && bytes.toString('base64') === input;
}

export function stagingIssues(api, web, db) {
  const issues = [];
  const requireSettings = (values, expected, scope) => {
    for (const [key, value] of Object.entries(expected))
      if (values[key] !== value) issues.push(`${scope}.${key}`);
  };
  const origins = {
    NODE_ENV: 'production',
    DEPLOYMENT_ENV: 'staging',
    WEB_BASE_URL: webOrigin,
    API_BASE_URL: apiOrigin,
    INGRESS_MODE: 'trusted',
  };
  requireSettings(
    api,
    {
      ...origins,
      API_PORT: '4400',
      MARKETPLACE_AUTH_PROVIDER: 'better-auth',
      SELF_HOSTED_STAGING_EMAIL_ONLY: 'enabled',
      AUTH_SMTP_HOST: 'smtp.resend.com',
      AUTH_SMTP_PORT: '465',
      AUTH_SMTP_TLS: 'tls',
      AUTH_SMTP_USER: 'resend',
      AUTH_SMTP_FROM: 'no-reply@mail.assamteamandi.com',
      AUTH_SMTP_VERIFIED_DOMAIN: 'mail.assamteamandi.com',
    },
    'api',
  );
  requireSettings(
    web,
    {
      ...origins,
      NEXT_PUBLIC_API_BASE_URL: apiOrigin,
      INGRESS_INTERNAL_API_URL: localApi,
    },
    'web',
  );
  for (const key of [
    'SELF_HOSTED_LIVE_DELIVERY',
    'SMS_DELIVERY_PROVIDER',
    'AUTH_LIVE_SMS_RECIPIENTS',
    'STAGING_WHOLESALE_RATES',
    'STAGING_BROCHURES',
    'PRIVATE_EVIDENCE_STAGING_ENABLED',
  ])
    if (api[key]?.trim()) issues.push(`api.${key}`);
  if (
    Object.keys(api).some((key) => key.startsWith('JSK_') && api[key]?.trim())
  )
    issues.push('api.JSK-settings-forbidden');
  for (const key of ['INGRESS_EDGE_KEY', 'INGRESS_RELAY_KEY'])
    if (web[key] !== api[key]) issues.push(`web.${key}`);
  try {
    ingress.readRelayConfig(web);
    ingress.readIngressConfig(api);
  } catch {
    issues.push('ingress.trusted-configuration');
  }
  const webFields = new Set([
    ...Object.keys(origins),
    'NEXT_PUBLIC_API_BASE_URL',
    'INGRESS_INTERNAL_API_URL',
    'INGRESS_EDGE_KEY',
    'INGRESS_RELAY_KEY',
  ]);
  if (Object.keys(web).some((key) => !webFields.has(key)))
    issues.push('web.unexpected-setting');
  const keys = [
    'INGRESS_EDGE_KEY',
    'INGRESS_RELAY_KEY',
    'AUTH_SESSION_SECRET',
    'AUTH_TOKEN_ENCRYPTION_KEY',
    'BETTER_AUTH_SECRET',
    'AUTH_PHONE_OTP_KEY',
  ];
  if (
    keys.some((key) => !isKey(api[key])) ||
    new Set(keys.map((key) => api[key])).size !== keys.length
  )
    issues.push('api.distinct-staging-keys');
  if (!/^[0-9a-f]{64}$/.test(db.POSTGRES_PASSWORD ?? ''))
    issues.push('db.POSTGRES_PASSWORD');
  try {
    const url = new URL(api.DATABASE_URL);
    if (
      url.protocol !== 'postgresql:' ||
      url.hostname !== '127.0.0.1' ||
      url.port !== '55432' ||
      url.pathname !== `/${dbUser}` ||
      url.username !== dbUser ||
      !url.password ||
      url.password !== db.POSTGRES_PASSWORD ||
      url.search ||
      url.hash
    )
      issues.push('api.DATABASE_URL');
  } catch {
    issues.push('api.DATABASE_URL');
  }
  const smtpKey = api.AUTH_SMTP_PASSWORD?.trim();
  if (
    !smtpKey ||
    /^(?:RESEND_API_KEY_HERE|YOUR_API_KEY|<server-only secret>)$/i.test(smtpKey)
  )
    issues.push('api.AUTH_SMTP_PASSWORD');
  if (
    !/^[^\s,@]+@[^\s,@]+\.[^\s,@]+$/.test(api.AUTH_LIVE_EMAIL_RECIPIENTS ?? '')
  )
    issues.push('api.AUTH_LIVE_EMAIL_RECIPIENTS');
  return [...new Set(issues)];
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  let issues;
  try {
    const files = process.argv.slice(2);
    if (files.length !== 3) throw new Error();
    issues = stagingIssues(
      ...files.map((file) => parseEnv(readFileSync(file, 'utf8'))),
    );
  } catch {
    issues = ['supply-readable-api-web-and-database-environment-files'];
  }
  console.log(
    JSON.stringify({
      outcome: issues.length ? 'BLOCKED' : 'CONFIGURATION_VALID',
      issues,
    }),
  );
  if (issues.length) process.exitCode = 1;
}
