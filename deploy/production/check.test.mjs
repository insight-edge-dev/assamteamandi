import { Buffer } from 'node:buffer';
import { mkdtempSync, readFileSync, writeFileSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, URL } from 'node:url';
import assert from 'node:assert/strict';
import test from 'node:test';
import { productionIssues, generatedKeys, files } from './check.mjs';

const load = (name) =>
  parseEnv(
    readFileSync(new URL(`env/${name}.env.example`, import.meta.url), 'utf8'),
  );
const key = (seed) => Buffer.alloc(32, seed).toString('base64');
const hex = (char) => char.repeat(64);

/** The committed templates plus synthetic (non-secret) values. */
function fixtures() {
  const keys = Object.fromEntries(
    generatedKeys.map((name, index) => [name, key(index + 1)]),
  );
  const pick = (...names) =>
    Object.fromEntries(names.map((name) => [name, keys[name]]));
  const ingress = pick('INGRESS_EDGE_KEY', 'INGRESS_RELAY_KEY');
  return {
    api: {
      ...load('api'),
      ...keys,
      DATABASE_URL: `postgresql://atm_app:${hex('a')}@127.0.0.1:5433/atm`,
      AUTH_SMTP_HOST: 'smtp.provider.test',
      AUTH_SMTP_USER: 'synthetic-user',
      AUTH_SMTP_PASSWORD: 'synthetic-test-credential',
      CLOUDINARY_CLOUD_NAME: 'synthetic-cloud',
      CLOUDINARY_API_KEY: '123456789012',
      CLOUDINARY_API_SECRET: 'synthetic-cloudinary-secret',
    },
    web: { ...load('web'), ...ingress },
    admin: {
      ...load('admin'),
      ...ingress,
      ...pick('ADMIN_API_SHARED_KEY', 'ADMIN_SESSION_ENCRYPTION_KEY'),
    },
    migrate: {
      ...load('migrate'),
      DATABASE_URL: `postgresql://atm_owner:${hex('b')}@127.0.0.1:5433/atm`,
    },
  };
}
const check = (env, stage = 'launch') => productionIssues(env, { stage });

test('complete synthetic configuration passes both stages', () => {
  for (const stage of ['infrastructure', 'launch'])
    assert.deepEqual(check(fixtures(), stage), { issues: [], warnings: [] });
});

test('unfilled templates are blocked and report names only', () => {
  const env = Object.fromEntries(files.map((scope) => [scope, load(scope)]));
  const { issues } = check(env, 'infrastructure');
  for (const name of [
    'api.INGRESS_EDGE_KEY',
    'api.BETTER_AUTH_SECRET',
    'api.DATABASE_URL',
    'migrate.DATABASE_URL',
    'api.AUTH_SMTP_HOST',
    'api.AUTH_SMTP_PASSWORD',
  ])
    assert.ok(issues.includes(name), name);
  assert.ok(
    issues.every(
      (issue) =>
        /^[a-z.]+[A-Z_]*[:\w -]*$/.test(issue) ||
        issue.startsWith('secrets.') ||
        issue.startsWith('ingress.'),
    ),
  );
});

test('Cloudinary is a warning at infrastructure and a blocker at launch', () => {
  const env = fixtures();
  for (const name of [
    'CLOUDINARY_CLOUD_NAME',
    'CLOUDINARY_API_KEY',
    'CLOUDINARY_API_SECRET',
  ])
    env.api[name] = '';
  const infra = check(env, 'infrastructure');
  assert.deepEqual(infra.issues, []);
  assert.equal(infra.warnings.length, 1);
  assert.deepEqual(check(env, 'launch').issues, [
    'api.CLOUDINARY:required-for-launch',
  ]);
  env.api.CLOUDINARY_API_KEY = 'not-numeric';
  assert.deepEqual(check(env, 'infrastructure').issues, [
    'api.CLOUDINARY:incomplete-or-invalid',
  ]);
});

test('registration is closed in the template and only has two values', () => {
  const env = fixtures();
  assert.equal(env.api.REGISTRATION_MODE, 'closed');
  env.api.REGISTRATION_MODE = 'open';
  assert.deepEqual(check(env).issues, []);
  env.api.REGISTRATION_MODE = 'yes';
  assert.ok(check(env).issues.includes('api.REGISTRATION_MODE'));
});

test('SMTP is required at every stage because the API cannot start without it', () => {
  for (const [name, value, expected] of [
    ['AUTH_SMTP_PASSWORD', '', 'api.AUTH_SMTP_PASSWORD'],
    ['AUTH_SMTP_PASSWORD', '<server-only secret>', 'api.AUTH_SMTP_PASSWORD'],
    ['AUTH_SMTP_PORT', '25', 'api.AUTH_SMTP_PORT'],
    ['AUTH_SMTP_TLS', 'starttls', 'api.AUTH_SMTP_TLS'],
    ['AUTH_SMTP_FROM', 'no-reply@other.example.org', 'api.AUTH_SMTP_FROM'],
    ['AUTH_EMAIL_DELIVERY', 'console', 'api.AUTH_EMAIL_DELIVERY'],
  ]) {
    const env = fixtures();
    env.api[name] = value;
    assert.deepEqual(check(env, 'infrastructure').issues, [expected], name);
  }
});

test('staging switches, SMS, demo, private evidence and operator settings are forbidden', () => {
  for (const name of [
    'SMS_DELIVERY_PROVIDER',
    'JSK_SMS_API_KEY',
    'SELF_HOSTED_LIVE_DELIVERY',
    'SELF_HOSTED_STAGING_EMAIL_ONLY',
    'AUTH_LIVE_EMAIL_RECIPIENTS',
    'AUTH_LIVE_SMS_RECIPIENTS',
    'ASSAM_LOCAL_DEMO',
    'STAGING_WHOLESALE_RATES',
    'STAGING_BROCHURES',
    'PRIVATE_EVIDENCE_STAGING_ENABLED',
    'PRIVATE_EVIDENCE_ENCRYPTION_KEY',
    'OIDC_CLIENT_SECRET',
    'EMAIL_PROVIDER_API_KEY',
    'ADMIN_GRANT_OPERATOR_KEY',
  ]) {
    const env = fixtures();
    env.api[name] = 'enabled';
    assert.deepEqual(check(env).issues, [`api.${name}:forbidden`], name);
  }
});

test('server secrets may not leak into the web, admin or migration files', () => {
  for (const [scope, name] of [
    ['web', 'BETTER_AUTH_SECRET'],
    ['web', 'DATABASE_URL'],
    ['web', 'ADMIN_API_SHARED_KEY'],
    ['admin', 'AUTH_SMTP_PASSWORD'],
    ['admin', 'DATABASE_URL'],
    ['migrate', 'AUTH_SESSION_SECRET'],
  ]) {
    const env = fixtures();
    env[scope][name] = 'value';
    assert.deepEqual(
      check(env).issues,
      [`${scope}.${name}:unexpected`],
      `${scope}.${name}`,
    );
  }
});

test('origins are pinned to the official production domains', () => {
  for (const [scope, name] of [
    ['api', 'WEB_BASE_URL'],
    ['api', 'ADMIN_BASE_URL'],
    ['web', 'NEXT_PUBLIC_API_BASE_URL'],
    ['admin', 'API_BASE_URL'],
  ]) {
    const env = fixtures();
    env[scope][name] = 'https://assammandi.com';
    assert.ok(
      check(env).issues.includes(`${scope}.${name}`),
      `${scope}.${name}`,
    );
  }
  const env = fixtures();
  env.web.DEPLOYMENT_ENV = 'staging';
  assert.ok(check(env).issues.includes('web.DEPLOYMENT_ENV'));
});

test('generated keys must be well-formed, distinct and shared consistently', () => {
  let env = fixtures();
  env.api.AUTH_PHONE_OTP_KEY = 'short';
  assert.deepEqual(check(env).issues, ['api.AUTH_PHONE_OTP_KEY']);

  env = fixtures();
  env.api.ADMIN_AUTH_SECRET = env.api.BETTER_AUTH_SECRET;
  assert.deepEqual(check(env).issues, ['secrets.not-distinct']);

  env = fixtures();
  env.web.INGRESS_RELAY_KEY = key(99);
  assert.deepEqual(check(env).issues, [
    'web.INGRESS_RELAY_KEY:differs-from-api',
  ]);

  env = fixtures();
  env.admin.ADMIN_SESSION_ENCRYPTION_KEY = key(98);
  assert.deepEqual(check(env).issues, [
    'admin.ADMIN_SESSION_ENCRYPTION_KEY:differs-from-api',
  ]);

  env = fixtures();
  env.web.INGRESS_INTERNAL_API_URL = 'http://localhost:4400';
  assert.deepEqual(check(env).issues, [
    'web.INGRESS_INTERNAL_API_URL',
    'ingress.trusted-configuration',
  ]);
});

test('database URLs are pinned to the isolated cluster, distinct roles and passwords', () => {
  const good = fixtures();
  for (const [scope, value] of [
    ['api', good.api.DATABASE_URL.replace(':5433/', ':5432/')],
    ['api', good.api.DATABASE_URL.replace('127.0.0.1', 'localhost')],
    ['api', good.api.DATABASE_URL.replace('atm_app', 'atm_owner')],
    ['api', good.api.DATABASE_URL.replace(/\/atm$/, '/postgres')],
    ['api', `${good.api.DATABASE_URL}?sslmode=disable`],
    ['migrate', good.migrate.DATABASE_URL.replace('atm_owner', 'postgres')],
    ['migrate', good.migrate.DATABASE_URL.replace(hex('b'), 'weak')],
  ]) {
    const env = fixtures();
    env[scope].DATABASE_URL = value;
    assert.deepEqual(
      check(env).issues,
      [`${scope}.DATABASE_URL`],
      value.replace(/:[^:@]+@/, ':***@'),
    );
  }
  const env = fixtures();
  env.migrate.DATABASE_URL = env.migrate.DATABASE_URL.replace(
    hex('b'),
    hex('a'),
  );
  assert.deepEqual(check(env).issues, ['secrets.not-distinct']);
});

test(
  'the command line prints names only and checks file permissions',
  { skip: process.platform === 'win32' && 'POSIX permissions' },
  () => {
    const dir = mkdtempSync(join(tmpdir(), 'atm-check-'));
    const env = fixtures();
    for (const scope of files) {
      const file = join(dir, `${scope}.env`);
      writeFileSync(
        file,
        Object.entries(env[scope])
          .map(([k, v]) => `${k}=${v}`)
          .join('\n'),
      );
      chmodSync(file, 0o644);
    }
    const script = fileURLToPath(new URL('check.mjs', import.meta.url));
    const run = (...args) =>
      spawnSync(process.execPath, [script, `--dir=${dir}`, ...args], {
        encoding: 'utf8',
      });
    let result = run('--stage=launch');
    assert.equal(result.status, 0);
    assert.equal(JSON.parse(result.stdout).outcome, 'CONFIGURATION_VALID');
    result = run('--stage=launch', '--permissions');
    assert.equal(result.status, 1);
    const output = JSON.parse(result.stdout);
    assert.ok(output.issues.includes('api.env:permissions'));
    for (const value of [
      env.api.BETTER_AUTH_SECRET,
      env.api.AUTH_SMTP_PASSWORD,
      hex('a'),
    ])
      assert.ok(
        !result.stdout.includes(value) && !result.stderr.includes(value),
      );
  },
);

test('the command line fails closed when files are missing', () => {
  const script = fileURLToPath(new URL('check.mjs', import.meta.url));
  const dir = mkdtempSync(join(tmpdir(), 'atm-check-empty-'));
  const result = spawnSync(process.execPath, [script, `--dir=${dir}`], {
    encoding: 'utf8',
  });
  assert.equal(result.status, 1);
  assert.deepEqual(JSON.parse(result.stdout).issues, [
    'supply-readable-api-web-admin-and-migrate-env-files',
  ]);
});
