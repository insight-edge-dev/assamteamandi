import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { Buffer } from 'node:buffer';
import { URL } from 'node:url';
import assert from 'node:assert/strict';
import test from 'node:test';
import { stagingIssues } from './check.mjs';

const load = (name) =>
  parseEnv(readFileSync(new URL(name, import.meta.url), 'utf8'));
function fixtures() {
  const db = { POSTGRES_PASSWORD: 'a'.repeat(64) };
  const key = (seed) => Buffer.alloc(32, seed).toString('base64');
  const ingress = { INGRESS_EDGE_KEY: key(1), INGRESS_RELAY_KEY: key(2) };
  return {
    db,
    web: { ...load('.env.web.example'), ...ingress },
    api: {
      ...load('.env.api.example'),
      ...ingress,
      DATABASE_URL: `postgresql://assam_auth_staging:${db.POSTGRES_PASSWORD}@127.0.0.1:55432/assam_auth_staging`,
      AUTH_SESSION_SECRET: key(3),
      AUTH_TOKEN_ENCRYPTION_KEY: key(4),
      BETTER_AUTH_SECRET: key(5),
      AUTH_PHONE_OTP_KEY: key(6),
      AUTH_SMTP_PASSWORD: 'synthetic-test-credential',
      AUTH_LIVE_EMAIL_RECIPIENTS: 'owner@example.invalid',
    },
  };
}

test('the staging split config passes with isolated synthetic values', () => {
  const { api, web, db } = fixtures();
  assert.deepEqual(stagingIssues(api, web, db), []);
});

test('database preflight rejects the development ports, remote targets and a different cluster identity', () => {
  const { api, web, db } = fixtures();
  const expected = api.DATABASE_URL;
  for (const replacement of [
    expected.replace(':55432/', ':5433/'),
    expected.replace(':55432/', ':5432/'),
    expected.replace('127.0.0.1', 'production.example.invalid'),
    expected.replace(/\/assam_auth_staging$/, '/assam_tea_mandi'),
    expected.replace(db.POSTGRES_PASSWORD, 'b'.repeat(64)),
  ]) {
    assert.deepEqual(
      stagingIssues({ ...api, DATABASE_URL: replacement }, web, db),
      ['api.DATABASE_URL'],
    );
  }
});

test('staging preflight rejects origin drift, public provider release, secret reuse and leaked web settings', () => {
  const { api, web, db } = fixtures();
  assert.deepEqual(
    stagingIssues(
      {
        ...api,
        DEPLOYMENT_ENV: 'production',
        SELF_HOSTED_LIVE_DELIVERY: 'enabled',
        AUTH_LIVE_EMAIL_RECIPIENTS:
          'first@example.invalid,second@example.invalid',
        AUTH_PHONE_OTP_KEY: api.BETTER_AUTH_SECRET,
      },
      {
        ...web,
        API_BASE_URL: 'http://localhost:4400',
        INGRESS_EDGE_KEY: web.INGRESS_RELAY_KEY,
        AUTH_SMTP_PASSWORD: 'synthetic-only',
      },
      db,
    ),
    [
      'api.DEPLOYMENT_ENV',
      'web.API_BASE_URL',
      'api.SELF_HOSTED_LIVE_DELIVERY',
      'web.INGRESS_EDGE_KEY',
      'ingress.trusted-configuration',
      'web.unexpected-setting',
      'api.distinct-staging-keys',
      'api.AUTH_LIVE_EMAIL_RECIPIENTS',
    ],
  );
});

test('empty templates fail closed without disclosing settings', () => {
  const issues = stagingIssues(
    load('.env.api.example'),
    load('.env.web.example'),
    load('.env.db.example'),
  );
  assert.ok(issues.includes('api.AUTH_LIVE_EMAIL_RECIPIENTS'));
  assert.ok(issues.includes('api.AUTH_SMTP_PASSWORD'));
  assert.ok(issues.includes('api.DATABASE_URL'));
});
