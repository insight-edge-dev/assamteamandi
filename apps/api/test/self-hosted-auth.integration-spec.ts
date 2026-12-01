import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import nodemailer from 'nodemailer';
import { createDatabaseClient } from '../src/database/client';
import type {
  AuthEmailDelivery,
  AuthSmsDelivery,
} from '../src/auth/self-hosted/delivery';
import { createSelfHostedAuth } from '../src/auth/self-hosted/self-hosted-auth';
import { SelfHostedIdentity } from '../src/auth/self-hosted/self-hosted-identity';
import { resendEmailDelivery } from '../src/auth/self-hosted/resend-email';

describe('self-hosted authentication foundation (isolated delivery)', () => {
  const headers = (token: string) =>
    new Headers({ authorization: `Bearer ${token}` });
  const password = 'Synthetic password for tests only';
  const emailLinks = new Map<string, string>();
  const smsCodes = new Map<string, string>();
  const email: AuthEmailDelivery = {
    async sendLink({ to, link, purpose }) {
      emailLinks.set(`${purpose}:${to}`, link);
    },
  };
  const sms: AuthSmsDelivery = {
    async sendVerificationCode({ to, code }) {
      smsCodes.set(to, code);
    },
  };
  let db: ReturnType<typeof createDatabaseClient>;
  let auth: Awaited<ReturnType<typeof createSelfHostedAuth>>;
  let identity: SelfHostedIdentity;
  beforeAll(async () => {
    const address = new URL(process.env.TEST_DATABASE_URL ?? '');
    if (
      process.env.NODE_ENV !== 'test' ||
      process.env.DATABASE_URL !== address.href ||
      !['localhost', '127.0.0.1', '[::1]'].includes(address.hostname) ||
      address.port !== '5433' ||
      !/^\/assam_tea_mandi_test_[a-f0-9]{12}$/.test(address.pathname)
    ) {
      throw new Error('Isolated authentication test database required.');
    }
    db = createDatabaseClient(address.href);
    auth = await createSelfHostedAuth(db, email, {
      baseURL: 'http://localhost:4000',
      secret: randomBytes(32).toString('hex'),
    });
    identity = new SelfHostedIdentity(db, auth, sms, randomBytes(32));
  });
  afterAll(async () => db?.$disconnect());

  async function register() {
    const address = `account-${randomUUID()}@test.example`;
    await auth.api.signUpEmail({
      body: { name: 'Test Account', email: address, password },
    });
    return address;
  }

  async function verifyEmail(address: string) {
    const token = new URL(
      emailLinks.get(`verify-email:${address}`)!,
    ).searchParams.get('token')!;
    await auth.api.verifyEmail({ query: { token } });
  }

  async function signIn(address: string, credential = password) {
    const reply = await auth.api.signInEmail({
      body: { email: address, password: credential },
      returnHeaders: true,
    });
    const token = reply.headers.get('set-auth-token');
    if (!token || !reply.headers.get('set-cookie')?.includes('HttpOnly'))
      throw new Error('Session was not issued securely.');
    return { id: reply.response.user.id, token };
  }

  async function verifiedLogin() {
    const address = await register();
    await verifyEmail(address);
    return { ...(await signIn(address)), address };
  }

  it('uses the Resend adapter for Better Auth registration, resend and recovery links without sending live email', async () => {
    const address = 'smtp-test@example.invalid';
    const api = new URL('https://api.staging.example.invalid');
    const web = new URL('https://staging.example.invalid');
    const sendMail = jest
      .fn()
      .mockResolvedValue({ accepted: [address], rejected: [] });
    const smtp = jest
      .spyOn(nodemailer, 'createTransport')
      .mockReturnValue({ sendMail } as unknown as ReturnType<
        typeof nodemailer.createTransport
      >);
    try {
      const provider = resendEmailDelivery(
        {
          AUTH_SMTP_HOST: 'smtp.resend.com',
          AUTH_SMTP_PORT: '465',
          AUTH_SMTP_TLS: 'tls',
          AUTH_SMTP_USER: 'resend',
          AUTH_SMTP_PASSWORD: 'test-only-key',
          AUTH_SMTP_FROM: 'accounts@staging.example.invalid',
          AUTH_SMTP_VERIFIED_DOMAIN: 'staging.example.invalid',
          AUTH_LIVE_EMAIL_RECIPIENTS: address,
        },
        api,
        web,
      )!;
      const secret = randomBytes(32).toString('hex');
      const instance = await createSelfHostedAuth(db, provider, {
        baseURL: api.origin,
        secret,
      });
      const links = () =>
        sendMail.mock.calls.map(
          ([message]) =>
            new URL((message.text as string).match(/https:\/\/[^\s]+/)![0]),
        );
      const token = (url: URL) =>
        new URLSearchParams(url.hash.slice(1)).get('token')!;
      await instance.api.signUpEmail({
        body: { name: 'SMTP Test', email: address, password },
      });
      await instance.api.sendVerificationEmail({ body: { email: address } });
      expect(links().map(({ pathname }) => pathname)).toEqual([
        '/account/verify-email',
        '/account/verify-email',
      ]);
      const currentToken = token(links()[1]!);
      const [header, encoded] = currentToken.split('.');
      const claims = JSON.parse(
        Buffer.from(encoded!, 'base64url').toString('utf8'),
      );
      const expiredClaims = Buffer.from(
        JSON.stringify({ ...claims, exp: 1 }),
      ).toString('base64url');
      const expired = `${header}.${expiredClaims}`;
      const signature = createHmac('sha256', secret)
        .update(expired)
        .digest('base64url');
      await expect(
        instance.api.verifyEmail({
          query: { token: `${expired}.${signature}` },
        }),
      ).rejects.toMatchObject({ status: 'UNAUTHORIZED' });
      expect(
        await db.selfHostedUser.findUnique({ where: { email: address } }),
      ).toMatchObject({ emailVerified: false });
      await instance.api.verifyEmail({ query: { token: currentToken } });
      await expect(
        instance.api.verifyEmail({ query: { token: currentToken } }),
      ).resolves.toMatchObject({ status: true, user: null });
      await instance.api.sendVerificationEmail({ body: { email: address } });
      expect(sendMail).toHaveBeenCalledTimes(2);
      const verified = await db.selfHostedUser.findUniqueOrThrow({
        where: { email: address },
      });
      expect(verified.emailVerified).toBe(true);
      expect(
        await db.selfHostedSession.count({ where: { userId: verified.id } }),
      ).toBe(0);
      await instance.api.requestPasswordReset({ body: { email: address } });
      expect(links()[2]).toMatchObject({
        origin: web.origin,
        pathname: '/account/reset-password',
      });
      await instance.api.resetPassword({
        body: {
          token: token(links()[2]!),
          newPassword: 'Synthetic recovered SMTP password',
        },
      });
    } finally {
      smtp.mockRestore();
    }
  });

  it('hashes passwords, gates login on email verification and revokes a signed bearer session at logout', async () => {
    const address = await register();
    const user = await db.selfHostedUser.findUniqueOrThrow({
      where: { email: address },
      include: { accounts: true },
    });
    expect(user.emailVerified).toBe(false);
    expect(user.accounts).toHaveLength(1);
    const stored = user.accounts[0]?.password;
    expect(stored).toBeTruthy();
    expect(stored).not.toContain(password);
    await expect(signIn(address)).rejects.toMatchObject({
      status: 'FORBIDDEN',
    });
    await verifyEmail(address);
    await expect(signIn(address, 'wrong password')).rejects.toMatchObject({
      status: 'UNAUTHORIZED',
    });
    const { id, token } = await signIn(address);
    expect(id).toBe(user.id);
    const session = await db.selfHostedSession.findFirstOrThrow({
      where: { userId: id },
    });
    expect(
      await auth.api.getSession({ headers: headers(session.token) }),
    ).toBeNull();
    await expect(identity.account(token)).rejects.toMatchObject({
      code: 'PHONE_VERIFICATION_REQUIRED',
    });
    expect(
      (await auth.api.getSession({ headers: headers(token) }))?.user.id,
    ).toBe(id);
    await auth.api.signOut({ headers: headers(token) });
    expect(await db.selfHostedSession.count({ where: { userId: id } })).toBe(0);
    await expect(identity.account(token)).rejects.toMatchObject({
      code: 'AUTH_REQUIRED',
    });
  });

  it('hashes recovery identifiers, spends the recovery link once and revokes every prior session', async () => {
    const { address, token } = await verifiedLogin();
    const second = await signIn(address);
    await auth.api.requestPasswordReset({ body: { email: address } });
    const reset = new URL(emailLinks.get(`reset-password:${address}`)!);
    const recoveryToken = reset.pathname.split('/').at(-1)!;
    const record = await db.selfHostedVerification.findFirstOrThrow({
      where: { value: second.id },
    });
    expect(record.identifier).not.toContain(recoveryToken);
    const newPassword = 'Another synthetic password for testing';
    await auth.api.resetPassword({
      body: { token: recoveryToken, newPassword },
    });
    await expect(
      auth.api.resetPassword({ body: { token: recoveryToken, newPassword } }),
    ).rejects.toMatchObject({ status: 'BAD_REQUEST' });
    for (const credential of [token, second.token]) {
      expect(
        await auth.api.getSession({ headers: headers(credential) }),
      ).toBeNull();
    }
    await expect(signIn(address)).rejects.toMatchObject({
      status: 'UNAUTHORIZED',
    });
    expect((await signIn(address, newPassword)).id).toBe(second.id);
  });

  it('binds phone codes to their account, throttles sends and permits only one concurrent redemption', async () => {
    const first = await verifiedLogin();
    const second = await verifiedLogin();
    const phone = '+12025550173';
    const started = Date.now();
    await identity.requestPhone(first.token, phone);
    const code = smsCodes.get(phone)!;
    const record = await db.selfHostedPhoneChallenge.findUniqueOrThrow({
      where: { userId: first.id },
    });
    expect(code).toMatch(/^\d{6}$/);
    expect(record.digest).toMatch(/^[0-9a-f]{64}$/);
    expect(record.digest).not.toBe(code);
    expect(record.expiresAt.getTime()).toBeGreaterThanOrEqual(
      started + 600_000,
    );
    expect(record.expiresAt.getTime()).toBeLessThanOrEqual(
      Date.now() + 600_000,
    );
    await expect(
      identity.requestPhone(first.token, '+12025550174'),
    ).rejects.toMatchObject({ code: 'OTP_THROTTLED' });
    await expect(
      identity.requestPhone(second.token, phone),
    ).rejects.toMatchObject({ code: 'OTP_THROTTLED' });
    await expect(
      identity.verifyPhone(second.token, phone, code),
    ).rejects.toMatchObject({ code: 'OTP_INVALID' });

    // Let both accounts obtain a valid challenge for the same destination.
    await db.selfHostedPhoneQuota.updateMany({ data: { sentAt: new Date(0) } });
    await identity.requestPhone(second.token, phone);
    const secondCode = smsCodes.get(phone)!;
    const attempts = await Promise.allSettled([
      identity.verifyPhone(first.token, phone, code),
      identity.verifyPhone(first.token, phone, code),
      identity.verifyPhone(second.token, phone, secondCode),
    ]);
    expect(
      attempts.filter((attempt) => attempt.status === 'fulfilled'),
    ).toHaveLength(1);
    const owner = await db.selfHostedUser.findUniqueOrThrow({
      where: { phoneE164: phone },
    });
    const winner = owner.id === first.id ? first : second;
    await expect(identity.account(winner.token)).rejects.toMatchObject({
      code: 'ACCOUNT_LINK_REQUIRED',
    });
    expect(
      await db.appUser.findUnique({ where: { emailNormalized: owner.email } }),
    ).toBeNull();
  });

  it('expires codes and enforces the attempt limit across parallel guesses', async () => {
    const { id, token } = await verifiedLogin();
    const phone = '+12025550175';
    await identity.requestPhone(token, phone);
    const code = smsCodes.get(phone)!;
    const wrong = code === '000000' ? '000001' : '000000';
    const guesses = await Promise.allSettled(
      Array.from({ length: 7 }, () =>
        identity.verifyPhone(token, phone, wrong),
      ),
    );
    expect(guesses.every((guess) => guess.status === 'rejected')).toBe(true);
    expect(
      await db.selfHostedPhoneChallenge.findUnique({ where: { userId: id } }),
    ).toMatchObject({ attempts: 5, digest: null });
    await expect(
      identity.verifyPhone(token, phone, code),
    ).rejects.toMatchObject({ code: 'OTP_INVALID' });
    await db.selfHostedPhoneQuota.updateMany({ data: { sentAt: new Date(0) } });
    await identity.requestPhone(token, phone);
    await db.selfHostedPhoneChallenge.update({
      where: { userId: id },
      data: { expiresAt: new Date(0) },
    });
    await expect(
      identity.verifyPhone(token, phone, smsCodes.get(phone)!),
    ).rejects.toMatchObject({ code: 'OTP_INVALID' });
  });

  it('resolves only an explicitly linked active AppUser with matching verified contacts', async () => {
    const { address, id, token } = await verifiedLogin();
    const phone = '+12025550176';
    const account = await db.appUser.create({
      data: {
        issuer: 'https://legacy.test.example/auth/v1',
        providerSubject: randomUUID(),
        fullName: 'Established Account',
        emailNormalized: address,
        phoneE164: phone,
        emailVerifiedAt: new Date(),
        phoneVerifiedAt: new Date(),
      },
    });
    const organization = await db.organization.create({
      data: {
        slug: `self-hosted-fixture-${randomUUID()}`,
        publicName: 'Migration fixture',
        description: 'Private organization used in an isolated database test.',
        city: 'Test city',
        region: {
          create: {
            slug: `region-${randomUUID()}`,
            name: 'Test region',
            countryCode: 'IN',
          },
        },
      },
    });
    const membership = await db.organizationMembership.create({
      data: {
        organizationId: organization.id,
        userId: account.id,
        role: 'OWNER',
      },
    });
    const channel = await db.contactChannel.create({
      data: {
        organizationId: organization.id,
        kind: 'EMAIL',
        encryptedDestination: 'fixture',
      },
    });
    const intent = await db.contactIntent.create({
      data: {
        organizationId: organization.id,
        channelId: channel.id,
        channelUpdatedAt: channel.updatedAt,
        ownerSubject: account.providerSubject,
        ownerIssuer: account.issuer,
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    await identity.requestPhone(token, phone);
    await expect(
      identity.verifyPhone(token, phone, smsCodes.get(phone)!),
    ).rejects.toMatchObject({ code: 'PHONE_UNAVAILABLE' });
    await db.selfHostedUser.update({
      where: { id },
      data: { appUserId: account.id },
    });
    await db.selfHostedPhoneQuota.updateMany({ data: { sentAt: new Date(0) } });
    await identity.requestPhone(token, phone);
    await identity.verifyPhone(token, phone, smsCodes.get(phone)!);
    await expect(identity.account(token)).resolves.toMatchObject({
      id: account.id,
      issuer: account.issuer,
      providerSubject: account.providerSubject,
    });
    expect(
      await db.organizationMembership.findFirst({
        where: { userId: account.id },
      }),
    ).toEqual(membership);
    expect(
      await db.contactIntent.findUnique({ where: { id: intent.id } }),
    ).toEqual(intent);
    expect(
      await db.adminAccess.findUnique({ where: { userId: account.id } }),
    ).toBeNull();
    await db.appUser.update({
      where: { id: account.id },
      data: { status: 'SUSPENDED' },
    });
    await expect(identity.account(token)).rejects.toMatchObject({
      code: 'ACCOUNT_RESTRICTED',
    });
  });

  it('limits daily sends even when one account rotates destinations', async () => {
    const { token } = await verifiedLogin();
    for (let attempt = 0; attempt < 5; attempt++) {
      await identity.requestPhone(token, `+1202555018${attempt}`);
      await db.selfHostedPhoneQuota.updateMany({
        data: { sentAt: new Date(0) },
      });
    }
    await expect(
      identity.requestPhone(token, '+12025550185'),
    ).rejects.toMatchObject({ code: 'OTP_THROTTLED' });
    expect(smsCodes.has('+12025550185')).toBe(false);
  });
});
