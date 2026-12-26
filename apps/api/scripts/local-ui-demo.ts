import 'reflect-metadata';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, realpath, unlink, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { NestFactory } from '@nestjs/core';
import { parse } from 'dotenv';
import { Client } from 'pg';
import { seedDemo } from '../prisma/demo';
import { createDatabaseClient } from '../src/database/client';
import type { SelfHostedDelivery } from '../src/auth/self-hosted/live-delivery';

const runtime = createRequire(__filename);
const workspace = resolve(__dirname, '../../..');
const directory = join(workspace, 'tmp/local-ui-demo');
const statePath = join(directory, 'session.json');
const credentialPath = join(directory, 'credentials.json');
const api = 'http://127.0.0.1:4100';
const web = 'http://127.0.0.1:3100';
const admin = 'http://localhost:3101';
const randomSecret = () => randomBytes(32).toString('base64');
const roles = [
  'buyer',
  'unverified-buyer',
  'approved-owner',
  'pending-owner',
  'admin',
] as const;
type Role = (typeof roles)[number];
type Credential = {
  role: Role;
  email: string;
  password: string;
  phone: string;
};
type State = {
  name: string;
  sessionSecret: string;
  encryptionKey: string;
  authSecret: string;
  adminSecret: string;
  otpKey: string;
  bridgeKey: string;
  cookieKey: string;
  ready: boolean;
};
const databaseName = /^assam_tea_mandi_s61b_[a-f0-9]{16}$/;
const evidenceKinds = [
  'BUSINESS_IDENTITY',
  'REPRESENTATIVE_AUTHORITY',
] as const;
const fixtureDocuments = evidenceKinds.map((kind) =>
  Buffer.from(
    '%PDF-1.4\n% Synthetic S61B training document: ' + kind + '\n%%EOF\n',
  ),
);
let stage = 'development guard';

function safeProcessEnv() {
  return Object.fromEntries(
    Object.entries(process.env).filter(([key]) =>
      /^(path|pathext|systemroot|systemdrive|windir|comspec|temp|tmp|home|userprofile|appdata|localappdata)$/i.test(
        key,
      ),
    ),
  );
}

async function projectDatabase() {
  const config = parse(await readFile(join(workspace, '.env')));
  const address = new URL(config.DATABASE_URL ?? '');
  if (
    config.DEPLOYMENT_ENV !== 'development' ||
    config.NODE_ENV !== 'development' ||
    !['postgresql:', 'postgres:'].includes(address.protocol) ||
    !['localhost', '127.0.0.1'].includes(address.hostname) ||
    address.port !== '5433' ||
    address.pathname !== '/assam_tea_mandi' ||
    address.search ||
    address.hash ||
    (process.env.DATABASE_URL &&
      process.env.DATABASE_URL !== config.DATABASE_URL)
  ) {
    throw new Error('Expected the local project database on port 5433.');
  }
  address.hostname = '127.0.0.1';
  return address;
}

async function privateFolder(path: string) {
  await mkdir(path, { recursive: true, mode: 0o700 });
  if ((await realpath(path)) !== path)
    throw new Error('Unexpected fixture path.');
  if (process.platform !== 'win32') return;
  // Use the Windows tools explicitly; Git Bash places an incompatible whoami.exe first on PATH.
  const system32 = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32');
  const who = spawnSync(
    join(system32, 'whoami.exe'),
    ['/user', '/fo', 'csv', '/nh'],
    {
      encoding: 'utf8',
    },
  );
  const sid = who.stdout?.match(/S-1-[\d-]+/)?.[0];
  if (who.status !== 0 || !sid)
    throw new Error('Could not identify the local Windows user.');
  const acl = spawnSync(
    join(system32, 'icacls.exe'),
    [path, '/inheritance:r', '/grant:r', '*' + sid + ':(OI)(CI)F'],
    { stdio: 'ignore' },
  );
  if (acl.status !== 0)
    throw new Error('Could not protect the fixture folder.');
}

function command(
  file: string,
  args: string[],
  cwd: string,
  env: NodeJS.ProcessEnv,
) {
  const result = spawnSync(process.execPath, [file, ...args], {
    cwd,
    env,
    stdio: 'ignore',
  });
  if (result.status !== 0) throw new Error('A fixture command failed.');
}

async function stateFor(provision: boolean) {
  if (existsSync(statePath)) {
    const state = JSON.parse(await readFile(statePath, 'utf8')) as State;
    if (!databaseName.test(state.name))
      throw new Error('Unexpected fixture name.');
    if (!state.adminSecret) {
      state.adminSecret = randomSecret();
      await writeFile(statePath, JSON.stringify(state), { mode: 0o600 });
    }
    return state;
  }
  if (!provision) throw new Error('Provision the local demo first.');
  const state: State = {
    name: 'assam_tea_mandi_s61b_' + randomBytes(8).toString('hex'),
    sessionSecret: randomSecret(),
    encryptionKey: randomSecret(),
    authSecret: randomSecret(),
    adminSecret: randomSecret(),
    otpKey: randomSecret(),
    bridgeKey: randomSecret(),
    cookieKey: randomSecret(),
    ready: false,
  };
  await writeFile(statePath, JSON.stringify(state), {
    mode: 0o600,
    flag: 'wx',
  });
  return state;
}

async function credentialsFor() {
  if (existsSync(credentialPath))
    return JSON.parse(await readFile(credentialPath, 'utf8')) as Credential[];
  const credentials = roles.map((role, index) => ({
    role,
    email: 's61b-' + role + '@fixture.example',
    password: randomSecret(),
    phone: '+1202555016' + index,
  }));
  await writeFile(credentialPath, JSON.stringify(credentials, null, 2), {
    mode: 0o600,
    flag: 'wx',
  });
  return credentials;
}

function offlineDelivery(state: State): SelfHostedDelivery {
  const { linkToken } = runtime(
    '../dist/src/auth/self-hosted/smtp-email.js',
  ) as typeof import('../src/auth/self-hosted/smtp-email');
  return {
    baseURL: api,
    secret: state.authSecret,
    otpKey: Buffer.from(state.otpKey, 'base64'),
    email: {
      async sendLink({ to, link, purpose }) {
        if (!/^s61b-[a-z-]+@fixture\.example$/.test(to)) return;
        const target = new URL(link);
        if (target.origin !== api)
          throw new Error('Unexpected local verification origin.');
        const token = linkToken(target, purpose);
        if (!token) throw new Error('Unexpected local verification token.');
        const page = new URL('/account/' + purpose, web);
        page.hash = new URLSearchParams({ token }).toString();
        await writeFile(
          join(directory, 'messages', to + '.' + purpose),
          page.href,
          { mode: 0o600 },
        );
      },
      // Security notices land beside the links; no message leaves the machine.
      async sendNotice({ to, notice }) {
        if (!/^s61b-[a-z-]+@fixture\.example$/.test(to)) return;
        await writeFile(
          join(directory, 'messages', to + '.notice-' + notice),
          new Date().toISOString(),
          { mode: 0o600 },
        );
      },
    },
    sms: {
      async sendVerificationCode({ to, code }) {
        if (!/^\+1202555016[0-9]$/.test(to))
          throw new Error('Use a reserved local demo phone.');
        await writeFile(join(directory, 'messages', to + '.sms'), code, {
          mode: 0o600,
        });
      },
    },
  };
}

async function main() {
  const operation = process.argv[2];
  if (
    process.env.NODE_ENV !== 'development' ||
    process.env.DEPLOYMENT_ENV !== 'development' ||
    process.env.ASSAM_LOCAL_DEMO !== 'enabled' ||
    !['provision', 'start', 'cleanup'].includes(operation ?? '') ||
    process.argv[3] !==
      (operation === 'cleanup'
        ? '--confirm=REMOVE_S61B_DEMO'
        : '--confirm=LOCAL_S61B_DEMO')
  ) {
    process.stderr.write(
      'Use the explicit local demo command in docs/LOCAL_UI_UX_TESTING_GUIDE.md.\n',
    );
    process.exitCode = 1;
    return;
  }
  const original = await projectDatabase();
  stage = 'private fixture folder';
  await privateFolder(directory);
  stage = 'fixture database setup';
  const state = await stateFor(operation === 'provision');
  const target = new URL(original);
  target.pathname = '/' + state.name;
  const maintenance = new URL(original);
  maintenance.pathname = '/postgres';
  const dbAdmin = new Client({
    connectionString: maintenance.href,
    connectionTimeoutMillis: 5000,
  });
  await dbAdmin.connect();
  try {
    const existing = await dbAdmin.query(
      "SELECT shobj_description(oid, 'pg_database') AS marker FROM pg_database WHERE datname = $1",
      [state.name],
    );
    const marker = 'Assam Tea Mandi local demo ' + state.name;
    if (existing.rowCount && existing.rows[0]?.marker !== marker)
      throw new Error('Unexpected fixture database ownership.');
    if (operation === 'cleanup') {
      if (existing.rowCount)
        await dbAdmin.query('DROP DATABASE "' + state.name + '"');
      for (const file of [credentialPath, statePath])
        if (existsSync(file)) await unlink(file);
      process.stdout.write(
        'Local demo database and credentials removed. Old synthetic messages and evidence can be discarded from the private fixture folder.\n',
      );
      return;
    }
    if (!existing.rowCount) {
      if (state.ready || operation !== 'provision')
        throw new Error('The provisioned database is missing.');
      await dbAdmin.query('CREATE DATABASE "' + state.name + '"');
      await dbAdmin.query(
        'COMMENT ON DATABASE "' + state.name + '" IS \'' + marker + "'",
      );
    }
  } finally {
    await dbAdmin.end();
  }

  const env = {
    ...safeProcessEnv(),
    NODE_ENV: 'development',
    DEPLOYMENT_ENV: 'development',
    DATABASE_URL: target.href,
    API_BASE_URL: api,
    WEB_BASE_URL: web,
    ADMIN_BASE_URL: admin,
    NEXT_PUBLIC_API_BASE_URL: api,
    MARKETPLACE_AUTH_PROVIDER: 'better-auth',
    AUTH_SESSION_SECRET: state.sessionSecret,
    AUTH_TOKEN_ENCRYPTION_KEY: state.encryptionKey,
    ADMIN_AUTH_SECRET: state.adminSecret,
    ADMIN_API_SHARED_KEY: state.bridgeKey,
    ADMIN_SESSION_ENCRYPTION_KEY: state.cookieKey,
    PRIVATE_EVIDENCE_STORAGE_PROVIDER: 'local',
    PRIVATE_EVIDENCE_DIR: join(directory, 'evidence', state.name),
  };
  process.env = env;
  const apiDir = resolve(workspace, 'apps/api');
  if (!state.ready) {
    if (operation !== 'provision')
      throw new Error('Provisioning has not finished.');
    stage = 'fixture migrations';
    command(
      resolve(apiDir, 'node_modules/prisma/build/index.js'),
      ['migrate', 'deploy'],
      apiDir,
      env,
    );
  }
  stage = 'private delivery and training files';
  await privateFolder(join(directory, 'messages'));
  const samples = join(directory, 'training-documents');
  await privateFolder(samples);
  for (const [index, bytes] of fixtureDocuments.entries())
    await writeFile(join(samples, evidenceKinds[index] + '.pdf'), bytes, {
      mode: 0o600,
    });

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
  const { StudioService } = runtime(
    '../dist/src/studio/studio.service.js',
  ) as typeof import('../src/studio/studio.service');
  const { StudioEvidenceService } = runtime(
    '../dist/src/studio/studio-evidence.service.js',
  ) as typeof import('../src/studio/studio-evidence.service');
  const { PrivateEvidenceStore } = runtime(
    '../dist/src/studio/private-evidence.store.js',
  ) as typeof import('../src/studio/private-evidence.store');
  const { ApplicationReviewService } = runtime(
    '../dist/src/admin/application-review.service.js',
  ) as typeof import('../src/admin/application-review.service');
  stage = 'loopback NestJS startup';
  const app = await NestFactory.create(AppModule, {
    logger: false,
    abortOnError: false,
  });
  const children: ChildProcess[] = [];
  try {
    configureApp(app, web);
    await app.listen(4100, '127.0.0.1');
    const auth = app.get(MarketplaceAuth);
    const adminAuth = app.get(AdminAuthService);
    const delivery = offlineDelivery(state);
    Reflect.set(auth, 'delivery', delivery);
    Reflect.set(adminAuth, 'delivery', delivery);
    const storage = app.get(PrivateEvidenceStore);
    storage.reviewAvailable = async (scope) => scope === 'evidence';
    storage.scan = async (bytes, scope) =>
      scope === 'evidence' &&
      fixtureDocuments.some((document) => document.equals(bytes))
        ? 'ACCEPTED'
        : 'REJECTED';

    if (!state.ready) {
      stage = 'local demo seed';
      const actors = await credentialsFor();
      const db = createDatabaseClient(target.href);
      try {
        if (!(await db.organization.count()))
          await db.$transaction((tx) => seedDemo(tx), { timeout: 30000 });
        for (const actor of actors) {
          stage = 'Better Auth provisioning for ' + actor.role;
          let identity = await db.selfHostedUser.findUnique({
            where: { email: actor.email },
          });
          if (!identity) {
            await auth.signUp({
              fullName: 'Local ' + actor.role.replaceAll('-', ' '),
              email: actor.email,
              phone: actor.phone,
              password: actor.password,
            });
            identity = await db.selfHostedUser.findUniqueOrThrow({
              where: { email: actor.email },
            });
          }
          if (!identity.emailVerified) {
            await auth.resendEmail(actor.email);
            const message = await readFile(
              join(directory, 'messages', actor.email + '.verify-email'),
              'utf8',
            );
            const token = new URLSearchParams(
              new URL(message).hash.slice(1),
            ).get('token');
            if (!token) throw new Error('Local email pass failed.');
            const proof = await auth.registrationProof(
              actor.email,
              actor.password,
            );
            await auth.confirmEmail(token, proof ? [proof] : []);
          }
          const session = await auth.signIn(actor.email, actor.password);
          try {
            if (actor.role !== 'unverified-buyer' && !identity.appUserId) {
              await auth.requestPhone(session.accessToken, actor.phone);
              const code = await readFile(
                join(directory, 'messages', actor.phone + '.sms'),
                'utf8',
              );
              await auth.verifyPhone(session.accessToken, actor.phone, code);
            }
          } finally {
            await auth.signOut(session.accessToken);
          }
        }
        stage = 'administrator grant';
        const administrator = actors.find((actor) => actor.role === 'admin')!;
        const reviewer = await db.appUser.findUniqueOrThrow({
          where: { emailNormalized: administrator.email },
        });
        if (
          !(await db.adminAccess.findUnique({ where: { userId: reviewer.id } }))
        ) {
          command(
            resolve(apiDir, 'node_modules/tsx/dist/cli.mjs'),
            [
              'scripts/provision-admin.ts',
              '--user-id=' + reviewer.id,
              '--operator=local-demo-owner',
              '--reason=S61B isolated local demo reviewer',
              '--confirm=GRANT_ADMIN_ACCESS',
            ],
            apiDir,
            env,
          );
        }
        stage = 'verification of the audited administrator grant';
        const reviewSession = await adminAuth.login(
          administrator.email,
          administrator.password,
        );
        try {
          const reviewerAccount = await adminAuth.me(reviewSession.accessToken);
          const region = await db.region.findUniqueOrThrow({
            where: { slug: 'assam' },
          });
          const role = await db.businessRole.findUniqueOrThrow({
            where: { slug: 'manufacturer' },
          });
          const teaType = await db.teaType.findUniqueOrThrow({
            where: { slug: 'black' },
          });
          const studio = app.get(StudioService);
          const evidence = app.get(StudioEvidenceService);
          const reviews = app.get(ApplicationReviewService);
          for (const actor of actors.filter((item) =>
            item.role.endsWith('-owner'),
          )) {
            stage = 'Studio setup for ' + actor.role;
            const session = await auth.signIn(actor.email, actor.password);
            try {
              const principal = await auth.principal(session.accessToken);
              const approved = actor.role === 'approved-owner';
              const publicName = approved
                ? 'Local Demo · Riverbank Tea Works'
                : 'Local Demo · Hillpath Tea Works';
              const basics = {
                publicName,
                legalName: publicName,
                city: 'Guwahati',
                regionId: region.id,
                countryCode: 'IN',
              };
              const existing = await db.organization.findFirst({
                where: {
                  memberships: {
                    some: { userId: principal.account!.id, role: 'OWNER' },
                  },
                },
              });
              const company =
                existing ?? (await studio.create(principal, basics));
              if (company.status === 'DRAFT') {
                await studio.update(principal, company.id, {
                  ...basics,
                  description:
                    'Fictional Assam tea supplier for local workflow testing. This business does not accept real enquiries.',
                  capabilities: ['Black tea processing'],
                });
                await studio.saveClassifications(principal, company.id, {
                  roleIds: [role.id],
                  teaTypeIds: [teaType.id],
                  processingMethodIds: [],
                });
                for (const [index, buffer] of fixtureDocuments.entries()) {
                  const kind = evidenceKinds[index]!;
                  if (
                    !(await db.businessEvidenceAsset.findFirst({
                      where: { organizationId: company.id, kind },
                    }))
                  )
                    await evidence.upload(principal, company.id, kind, {
                      buffer,
                      originalname: kind + '.pdf',
                      mimetype: 'application/pdf',
                      size: buffer.length,
                    });
                }
                await evidence.submit(principal, company.id);
              }
              if (approved && company.status !== 'APPROVED') {
                const revision = await db.organizationRevision.findFirstOrThrow(
                  {
                    where: {
                      organizationId: company.id,
                      isInitial: true,
                      status: 'IN_REVIEW',
                    },
                    include: { evidenceLinks: true },
                  },
                );
                await reviews.decide(revision.id, reviewerAccount.id, {
                  decision: 'APPROVED',
                  version: revision.version,
                  reviewedEvidenceIds: revision.evidenceLinks.map(
                    (item) => item.evidenceId,
                  ),
                });
              }
            } finally {
              await auth.signOut(session.accessToken);
            }
          }
        } finally {
          await adminAuth.logout(reviewSession.accessToken);
        }
        await writeFile(statePath, JSON.stringify({ ...state, ready: true }), {
          mode: 0o600,
        });
      } finally {
        await db.$disconnect();
      }
    }
    if (operation === 'provision') {
      process.stdout.write(
        'Local demo accounts provisioned. See tmp/local-ui-demo/credentials.json.\n',
      );
      return;
    }
    for (const [name, port, host] of [
      ['web', '3100', '127.0.0.1'],
      ['admin', '3101', 'localhost'],
    ]) {
      stage = 'local frontend startup';
      const cwd = join(workspace, 'apps', name!);
      children.push(
        spawn(
          process.execPath,
          [
            resolve(cwd, 'node_modules/next/dist/bin/next'),
            'start',
            '--hostname',
            host!,
            '--port',
            port!,
          ],
          {
            cwd,
            env: { ...env, NODE_ENV: 'production' },
            stdio: 'inherit',
            windowsHide: true,
          },
        ),
      );
    }
    process.stdout.write(
      'Local demo API ' +
        api +
        ', Marketplace ' +
        web +
        ', Admin ' +
        admin +
        '. Press Ctrl+C to stop.\n',
    );
    await new Promise<void>((finish, reject) => {
      process.once('SIGINT', finish);
      process.once('SIGTERM', finish);
      for (const child of children) {
        child.once('error', reject);
        child.once('exit', () =>
          reject(new Error('A local frontend stopped.')),
        );
      }
    });
  } finally {
    for (const child of children) child.kill();
    await app.close();
  }
}

void main().catch(() => {
  process.stderr.write(
    'The local demo stopped safely during ' +
      stage +
      '. Check local prerequisites.\n',
  );
  process.exitCode = 1;
});
