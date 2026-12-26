import 'reflect-metadata';
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { appendFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { NestFactory } from '@nestjs/core';
import { parse } from 'dotenv';
import { withDisposableDatabase } from './disposable-database';
import { createDatabaseClient } from '../src/database/client';
import type { SelfHostedDelivery } from '../src/auth/self-hosted/live-delivery';

const runtime = createRequire(__filename);
const web = 'http://127.0.0.1:4310';
const admin = 'http://localhost:4311';
const randomKey = () => randomBytes(32).toString('base64');

async function run(browserArgs: string[]) {
  const rootEnv = resolve(__dirname, '../../../.env');
  const address = new URL(
    process.env.DATABASE_URL ??
      parse(await readFile(rootEnv)).DATABASE_URL ??
      '',
  );
  if (
    !['127.0.0.1', 'localhost'].includes(address.hostname) ||
    address.port !== '5433' ||
    address.search ||
    !['postgresql:', 'postgres:'].includes(address.protocol)
  )
    throw new Error('Acceptance requires local PostgreSQL on port 5433.');
  address.hostname = '127.0.0.1';

  // Keep only platform variables. Provider secrets and inherited app flags stay out.
  const platformEnv = Object.fromEntries(
    Object.entries(process.env).filter(([key]) =>
      /^(path|pathext|systemroot|systemdrive|windir|comspec|temp|tmp|home|userprofile|appdata|localappdata|playwright_browsers_path)$/i.test(
        key,
      ),
    ),
  );
  const env = { ...platformEnv, NODE_ENV: 'test', DEPLOYMENT_ENV: 'test' };
  await withDisposableDatabase(address, env, async (databaseUrl) => {
    if (
      !/^\/assam_tea_mandi_test_[a-f0-9]{12}$/.test(
        new URL(databaseUrl).pathname,
      )
    )
      throw new Error('Acceptance requires an isolated database name.');
    const fixtureDir = await mkdtemp(join(tmpdir(), 'assam-acceptance-'));
    const documents = ['identity.pdf', 'authority.pdf'];
    const bytes = documents.map((name) =>
      Buffer.from(`%PDF-1.4\nSynthetic acceptance fixture: ${name}\n%%EOF`),
    );
    const bridgeKey = randomKey();
    const adminCookieKey = randomKey();
    const previousEnv = process.env;
    process.env = {
      ...env,
      DATABASE_URL: databaseUrl,
      WEB_BASE_URL: web,
      ADMIN_BASE_URL: admin,
      MARKETPLACE_AUTH_PROVIDER: 'better-auth',
      AUTH_SESSION_SECRET: randomKey(),
      AUTH_TOKEN_ENCRYPTION_KEY: randomKey(),
      ADMIN_AUTH_SECRET: randomKey(),
      ADMIN_API_SHARED_KEY: bridgeKey,
      ADMIN_SESSION_ENCRYPTION_KEY: adminCookieKey,
      PRIVATE_EVIDENCE_STORAGE_PROVIDER: 'local',
      PRIVATE_EVIDENCE_DIR: join(fixtureDir, 'encrypted'),
    };
    try {
      await Promise.all(
        documents.map((name, index) =>
          writeFile(join(fixtureDir, name), bytes[index]!),
        ),
      );
      const db = createDatabaseClient(databaseUrl);
      try {
        await db.region.create({
          data: { slug: 'acceptance-assam', name: 'Assam', countryCode: 'IN' },
        });
        await db.businessRole.create({
          data: { slug: 'acceptance-manufacturer', name: 'Manufacturer' },
        });
        await db.teaType.create({
          data: { slug: 'acceptance-black', name: 'Black tea' },
        });
      } finally {
        await db.$disconnect();
      }

      // Load the compiled decorators after selecting the isolated environment.
      const { AppModule } = runtime(
        '../dist/src/app.module.js',
      ) as typeof import('../src/app.module');
      const { configureApp } = runtime(
        '../dist/src/common/configure-app.js',
      ) as typeof import('../src/common/configure-app');
      const { MarketplaceAuth } = runtime(
        '../dist/src/auth/self-hosted/marketplace-auth.js',
      ) as typeof import('../src/auth/self-hosted/marketplace-auth');
      const { AdminAuthService } = runtime(
        '../dist/src/admin/admin-auth.service.js',
      ) as typeof import('../src/admin/admin-auth.service');
      const { PrivateEvidenceStore } = runtime(
        '../dist/src/studio/private-evidence.store.js',
      ) as typeof import('../src/studio/private-evidence.store');
      const { resendEmailDelivery } = runtime(
        '../dist/src/auth/self-hosted/resend-email.js',
      ) as typeof import('../src/auth/self-hosted/resend-email');
      const app = await NestFactory.create(AppModule, {
        logger: false,
        abortOnError: false,
      });
      try {
        configureApp(app, web);
        await app.listen(0, '127.0.0.1');
        const api = new URL(await app.getUrl());
        const emails = ['chromium', 'iphone-webkit'].flatMap((browser) =>
          ['buyer', 'owner', 'reviewer', 'account', 'account-new', 'other'].map(
            (role) => `s60-${role}-${browser}@fixture.example`,
          ),
        );
        const mailer = runtime('nodemailer') as typeof import('nodemailer');
        const smtpFactory = mailer.createTransport;
        let email: SelfHostedDelivery['email'] | null;
        try {
          // Exercise the actual email link renderer and capture its SMTP payload offline.
          mailer.createTransport = (() => ({
            async sendMail(message: {
              to: string;
              subject: string;
              text: string;
            }) {
              if (!emails.includes(message.to))
                throw new Error('Unexpected test recipient.');
              // Links overwrite `.email`; link-free security notices are
              // appended to `.notices` so they never replace a pending link.
              if (/#token=/.test(message.text))
                await writeFile(
                  join(fixtureDir, `${message.to}.email`),
                  message.text,
                  { mode: 0o600 },
                );
              else
                await appendFile(
                  join(fixtureDir, `${message.to}.notices`),
                  `${message.subject}\n`,
                  { mode: 0o600 },
                );
              return { accepted: [message.to], rejected: [] };
            },
          })) as typeof smtpFactory;
          email = resendEmailDelivery(
            {
              AUTH_SMTP_HOST: 'smtp.resend.com',
              AUTH_SMTP_PORT: '465',
              AUTH_SMTP_TLS: 'tls',
              AUTH_SMTP_USER: 'resend',
              AUTH_SMTP_PASSWORD: randomKey(),
              AUTH_SMTP_FROM: 'noreply@fixture.example',
              AUTH_SMTP_VERIFIED_DOMAIN: 'fixture.example',
              AUTH_LIVE_EMAIL_RECIPIENTS: emails.join(','),
            },
            api,
            new URL(web),
          );
        } finally {
          mailer.createTransport = smtpFactory;
        }
        if (!email)
          throw new Error('Offline email transport configuration failed.');
        const delivery: SelfHostedDelivery = {
          email,
          sms: {
            async sendVerificationCode({ to, code }) {
              if (!/^\+120255501[12][1-9]$/.test(to))
                throw new Error('Unexpected test phone.');
              await writeFile(join(fixtureDir, `${to}.sms`), code, {
                mode: 0o600,
              });
            },
          },
          baseURL: api.origin,
          secret: randomKey(),
          otpKey: randomBytes(32),
        };
        Reflect.set(app.get(MarketplaceAuth), 'delivery', delivery);
        Reflect.set(app.get(AdminAuthService), 'delivery', delivery);
        const evidence = app.get(PrivateEvidenceStore);
        evidence.reviewAvailable = async (scope) => scope === 'evidence';
        evidence.scan = async (input, scope) =>
          scope === 'evidence' &&
          bytes.some((document) => document.equals(input))
            ? 'ACCEPTED'
            : 'REJECTED';

        await new Promise<void>((finish, reject) => {
          const browser = spawn(
            process.execPath,
            [
              resolve(
                __dirname,
                '../../web/node_modules/@playwright/test/cli.js',
              ),
              'test',
              '--config',
              'acceptance/playwright.config.ts',
              ...browserArgs,
            ],
            {
              cwd: resolve(__dirname, '../../web'),
              env: {
                ...env,
                DATABASE_URL: databaseUrl,
                ACCEPTANCE_FIXTURES: fixtureDir,
                API_BASE_URL: api.origin,
                WEB_BASE_URL: web,
                ADMIN_BASE_URL: admin,
                ADMIN_API_SHARED_KEY: bridgeKey,
                ADMIN_SESSION_ENCRYPTION_KEY: adminCookieKey,
              },
              stdio: 'inherit',
            },
          );
          browser.once('error', reject);
          browser.once('exit', (code) =>
            code === 0
              ? finish()
              : reject(new Error('Browser acceptance failed.')),
          );
        });
      } finally {
        await app.close();
      }
    } finally {
      process.env = previousEnv;
      await rm(fixtureDir, { recursive: true, force: true });
    }
  });
}

async function runProjects() {
  const args = process.argv.slice(2);
  if (args.some((arg) => arg === '--project' || arg.startsWith('--project='))) {
    await run(args);
    return;
  }
  // Each engine gets fresh sessions and its own normal throttling counters.
  for (const project of ['chromium', 'iphone-webkit'])
    await run([`--project=${project}`, ...args]);
}

void runProjects().catch((error: unknown) => {
  const allowed = [
    'Acceptance requires local PostgreSQL on port 5433.',
    'Browser acceptance failed.',
  ];
  const message =
    error instanceof Error && allowed.includes(error.message)
      ? error.message
      : 'Acceptance setup or cleanup failed. Check the local build and test database.';
  process.stderr.write(`${message}\n`);
  process.exitCode = 1;
});
