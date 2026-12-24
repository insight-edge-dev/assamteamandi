import {
  createHmac,
  randomInt,
  randomUUID,
  timingSafeEqual,
} from 'node:crypto';
import type { Prisma, PrismaClient } from '../../generated/prisma/client';
import { ApiProblem } from '../../common/api-problem';
import { phoneSchema } from '../identity-policy';
import { phoneOtpLifetimeMinutes, type AuthSmsDelivery } from './delivery';
import type { SelfHostedAuth } from './self-hosted-auth';

const resendMs = 60_000;
const expiresMs = phoneOtpLifetimeMinutes * 60_000;
const quotaWindowMs = 24 * 60 * 60_000;
const maxDailySends = 5;
const maxAttempts = 5;

export class SelfHostedIdentity {
  constructor(
    private readonly database: PrismaClient,
    private readonly auth: SelfHostedAuth,
    private readonly sms: AuthSmsDelivery,
    private readonly otpKey: Buffer,
  ) {
    if (otpKey.length < 32) throw new Error('Invalid phone verification key.');
  }

  private async verifiedEmailSession(token: string) {
    const session = await this.auth.api.getSession({
      headers: new Headers({ authorization: `Bearer ${token}` }),
    });
    if (!session)
      throw new ApiProblem('AUTH_REQUIRED', 'Please sign in to continue.', 401);
    if (!session.user.emailVerified)
      throw new ApiProblem(
        'EMAIL_VERIFICATION_REQUIRED',
        'Verify your email first.',
        403,
      );
    return session;
  }

  async account(token: string) {
    const { user: sessionUser } = await this.verifiedEmailSession(token);
    const user = await this.database.selfHostedUser.findUniqueOrThrow({
      where: { id: sessionUser.id },
      include: { appUser: true },
    });
    if (!user.emailVerified)
      throw new ApiProblem(
        'EMAIL_VERIFICATION_REQUIRED',
        'Verify your email first.',
        403,
      );
    if (!user.phoneE164 || !user.phoneVerifiedAt)
      throw new ApiProblem(
        'PHONE_VERIFICATION_REQUIRED',
        'Verify your phone first.',
        403,
      );
    const account = user.appUser;
    if (
      !account ||
      account.emailNormalized !== user.email ||
      account.phoneE164 !== user.phoneE164
    )
      throw new ApiProblem(
        'ACCOUNT_LINK_REQUIRED',
        'An application account link is required.',
        403,
      );
    if (account.status !== 'ACTIVE')
      throw new ApiProblem(
        'ACCOUNT_RESTRICTED',
        'This account is restricted.',
        403,
      );
    return account;
  }

  private digest(...parts: string[]) {
    return createHmac('sha256', this.otpKey)
      .update(JSON.stringify(parts))
      .digest('hex');
  }

  private async lockUser(
    tx: Prisma.TransactionClient,
    userId: string,
    sessionId: string,
  ) {
    const active = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM "SelfHostedSession"
      WHERE id = ${sessionId} AND "userId" = ${userId} AND "expiresAt" > clock_timestamp()
      FOR SHARE
    `;
    if (!active.length)
      throw new ApiProblem('AUTH_REQUIRED', 'Please sign in to continue.', 401);
    await tx.$queryRaw`SELECT id FROM "SelfHostedUser" WHERE id = ${userId} FOR UPDATE`;
    const user = await tx.selfHostedUser.findUniqueOrThrow({
      where: { id: userId },
    });
    if (!user.emailVerified)
      throw new ApiProblem(
        'EMAIL_VERIFICATION_REQUIRED',
        'Verify your email first.',
        403,
      );
    return user;
  }

  /** Both quotas (account and destination) or neither; 60 s cooldown, 5 a day. */
  private async reserveSend(
    tx: Prisma.TransactionClient,
    userId: string,
    destination: string,
    now: Date,
  ) {
    const resendBefore = new Date(now.getTime() - resendMs);
    const windowBefore = new Date(now.getTime() - quotaWindowMs);
    const account = this.digest('account', userId);
    const reserved = await tx.$executeRaw`
      INSERT INTO "SelfHostedPhoneQuota" ("bucket", "windowStart", "sentAt", "sends")
      VALUES (${account}, ${now}, ${now}, 1), (${destination}, ${now}, ${now}, 1)
      ON CONFLICT ("bucket") DO UPDATE
      SET "sentAt" = ${now},
          "sends" = CASE WHEN "SelfHostedPhoneQuota"."windowStart" <= ${windowBefore}
                         THEN 1 ELSE "SelfHostedPhoneQuota"."sends" + 1 END,
          "windowStart" = CASE WHEN "SelfHostedPhoneQuota"."windowStart" <= ${windowBefore}
                               THEN ${now} ELSE "SelfHostedPhoneQuota"."windowStart" END
      WHERE "SelfHostedPhoneQuota"."sentAt" <= ${resendBefore}
        AND ("SelfHostedPhoneQuota"."windowStart" <= ${windowBefore} OR "SelfHostedPhoneQuota"."sends" < ${maxDailySends})
    `;
    if (reserved !== 2)
      throw new ApiProblem(
        'OTP_THROTTLED',
        'Wait before requesting another code.',
        429,
      );
  }

  private async deliver(
    userId: string,
    nonce: string,
    phone: string,
    code: string,
  ) {
    try {
      await this.sms.sendVerificationCode({ to: phone, code });
    } catch {
      await this.database.selfHostedPhoneChallenge.updateMany({
        where: { userId, nonce },
        data: { digest: null },
      });
      throw new ApiProblem(
        'SMS_DELIVERY_UNAVAILABLE',
        'Phone delivery is temporarily unavailable.',
        503,
      );
    }
  }

  /**
   * S82 phone change, step 1. The caller has already re-confirmed the
   * password. The verified number stays in force; only a challenge bound to
   * the new number (and to the change purpose) is stored. Whether the new
   * number belongs to someone else is only checked after its code proves the
   * caller controls it, so this step reveals nothing about other accounts.
   */
  async requestPhoneChange(token: string, suppliedPhone: string) {
    const { user, session } = await this.verifiedEmailSession(token);
    const phone = phoneSchema.parse(suppliedPhone);
    const destination = this.digest('destination', phone);
    const code = randomInt(1_000_000).toString().padStart(6, '0');
    const nonce = randomUUID();
    await this.database.$transaction(async (tx) => {
      const identity = await this.lockUser(tx, user.id, session.id);
      if (!identity.phoneVerifiedAt || !identity.appUserId)
        throw new ApiProblem(
          'PHONE_VERIFICATION_REQUIRED',
          'Verify your phone first.',
          403,
        );
      if (identity.phoneE164 === phone)
        throw new ApiProblem(
          'PHONE_UNCHANGED',
          'This is already your verified phone number.',
          409,
        );
      await this.reserveSend(tx, user.id, destination, new Date());
      const challenge = {
        nonce,
        digest: this.digest('phone-change', user.id, nonce, phone, code),
        attempts: 0,
        expiresAt: new Date(Date.now() + expiresMs),
      };
      await tx.selfHostedPhoneChallenge.upsert({
        where: { userId: user.id },
        create: { userId: user.id, ...challenge },
        update: challenge,
      });
    });
    await this.deliver(user.id, nonce, phone, code);
  }

  /**
   * S82 phone change, step 2. One transaction checks the code, consumes the
   * challenge (no replay), re-checks uniqueness under lock and replaces the
   * number on both identity records, so they never disagree. `onChanged` runs
   * inside that transaction (security event and notice).
   */
  async verifyPhoneChange(
    token: string,
    suppliedPhone: string,
    code: string,
    onChanged: (
      tx: Prisma.TransactionClient,
      appUserId: string,
    ) => Promise<void>,
  ) {
    const { user, session } = await this.verifiedEmailSession(token);
    const phone = phoneSchema.parse(suppliedPhone);
    const result = await this.database.$transaction(async (tx) => {
      const identity = await this.lockUser(tx, user.id, session.id);
      const challenge = await tx.selfHostedPhoneChallenge.findUnique({
        where: { userId: user.id },
      });
      if (
        !identity.phoneVerifiedAt ||
        !identity.appUserId ||
        !challenge?.digest ||
        challenge.expiresAt <= new Date()
      )
        return 'invalid' as const;
      const attempts = challenge.attempts + 1;
      const expected = this.digest(
        'phone-change',
        user.id,
        challenge.nonce,
        phone,
        code,
      );
      const matches =
        /^\d{6}$/.test(code) &&
        timingSafeEqual(
          Buffer.from(challenge.digest, 'hex'),
          Buffer.from(expected, 'hex'),
        );
      await tx.selfHostedPhoneChallenge.update({
        where: { userId: user.id },
        data: {
          attempts,
          digest: matches || attempts >= maxAttempts ? null : challenge.digest,
        },
      });
      if (!matches) return 'invalid' as const;
      const destination = this.digest('destination', phone);
      await tx.$queryRaw`SELECT "bucket" FROM "SelfHostedPhoneQuota" WHERE "bucket" = ${destination} FOR UPDATE`;
      const taken =
        (await tx.selfHostedUser.findFirst({
          where: { phoneE164: phone, id: { not: user.id } },
          select: { id: true },
        })) ??
        (await tx.appUser.findFirst({
          where: { phoneE164: phone, id: { not: identity.appUserId } },
          select: { id: true },
        }));
      if (taken) return 'unavailable' as const;
      const verifiedAt = new Date();
      await tx.selfHostedUser.update({
        where: { id: user.id },
        data: { phoneE164: phone, phoneVerifiedAt: verifiedAt },
      });
      await tx.appUser.update({
        where: { id: identity.appUserId, status: 'ACTIVE' },
        data: { phoneE164: phone, phoneVerifiedAt: verifiedAt },
      });
      await onChanged(tx, identity.appUserId);
      return 'changed' as const;
    });
    if (result === 'unavailable')
      throw new ApiProblem(
        'PHONE_UNAVAILABLE',
        'This phone number cannot be used.',
        409,
      );
    if (result === 'invalid')
      throw new ApiProblem(
        'OTP_INVALID',
        'The phone code is invalid or expired.',
        422,
      );
  }

  async requestPhone(token: string, suppliedPhone: string): Promise<void> {
    const { user, session } = await this.verifiedEmailSession(token);
    const phone = phoneSchema.parse(suppliedPhone);
    const destination = this.digest('destination', phone);
    const code = randomInt(1_000_000).toString().padStart(6, '0');
    const nonce = randomUUID();
    await this.database.$transaction(async (tx) => {
      const identity = await this.lockUser(tx, user.id, session.id);
      if (identity.phoneVerifiedAt)
        throw new ApiProblem(
          'PHONE_ALREADY_VERIFIED',
          'This account already has a verified phone.',
          409,
        );
      const now = new Date();
      await this.reserveSend(tx, user.id, destination, now);
      const challenge = {
        nonce,
        digest: this.digest('phone-otp', user.id, nonce, phone, code),
        attempts: 0,
        expiresAt: new Date(now.getTime() + expiresMs),
      };
      await tx.selfHostedPhoneChallenge.upsert({
        where: { userId: user.id },
        create: { userId: user.id, ...challenge },
        update: challenge,
      });
    });
    await this.deliver(user.id, nonce, phone, code);
  }

  async verifyPhone(
    token: string,
    suppliedPhone: string,
    code: string,
  ): Promise<void> {
    const { user, session } = await this.verifiedEmailSession(token);
    const phone = phoneSchema.parse(suppliedPhone);
    const result = await this.database.$transaction(async (tx) => {
      const identity = await this.lockUser(tx, user.id, session.id);
      const challenge = await tx.selfHostedPhoneChallenge.findUnique({
        where: { userId: user.id },
      });
      if (
        identity.phoneVerifiedAt ||
        !challenge?.digest ||
        challenge.expiresAt <= new Date()
      )
        return 'invalid';
      const attempts = challenge.attempts + 1;
      const expected = this.digest(
        'phone-otp',
        user.id,
        challenge.nonce,
        phone,
        code,
      );
      const matches =
        /^\d{6}$/.test(code) &&
        timingSafeEqual(
          Buffer.from(challenge.digest, 'hex'),
          Buffer.from(expected, 'hex'),
        );
      await tx.selfHostedPhoneChallenge.update({
        where: { userId: user.id },
        data: {
          attempts,
          digest: matches || attempts >= maxAttempts ? null : challenge.digest,
        },
      });
      if (!matches) return 'invalid';
      const destination = this.digest('destination', phone);
      await tx.$queryRaw`SELECT "bucket" FROM "SelfHostedPhoneQuota" WHERE "bucket" = ${destination} FOR UPDATE`;
      const current = await tx.selfHostedUser.findUnique({
        where: { phoneE164: phone },
      });
      const legacy = await tx.appUser.findFirst({
        where: {
          phoneE164: phone,
          ...(identity.appUserId ? { id: { not: identity.appUserId } } : {}),
        },
        select: { id: true },
      });
      if (current || legacy) return 'unavailable';
      await tx.selfHostedUser.update({
        where: { id: user.id },
        data: { phoneE164: phone, phoneVerifiedAt: new Date() },
      });
      return 'verified';
    });
    if (result === 'unavailable')
      throw new ApiProblem(
        'PHONE_UNAVAILABLE',
        'This phone number cannot be used.',
        409,
      );
    if (result === 'invalid')
      throw new ApiProblem(
        'OTP_INVALID',
        'The phone code is invalid or expired.',
        422,
      );
  }
}
