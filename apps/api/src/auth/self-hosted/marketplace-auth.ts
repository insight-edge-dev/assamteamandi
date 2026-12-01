import { Inject, Injectable } from '@nestjs/common';
import { DatabaseService } from '../../database/database.module';
import { ApiProblem } from '../../common/api-problem';
import { Prisma } from '../../generated/prisma/client';
import { authConfig, authUnavailable } from '../auth.config';
import type { Principal } from '../auth.guards';
import type { RegisterDto } from '../auth.dto';
import { liveDelivery, type SelfHostedDelivery } from './live-delivery';
import { adminSessionPrefix, createSelfHostedAuth } from './self-hosted-auth';
import { SelfHostedIdentity } from './self-hosted-identity';

export const SELF_HOSTED_DELIVERY = Symbol('SELF_HOSTED_DELIVERY');
export const marketplaceDelivery = {
  provide: SELF_HOSTED_DELIVERY,
  useFactory: () =>
    authConfig().selfHostedMarketplace ? liveDelivery('marketplace') : null,
};

const issuer = 'urn:assam-tea-mandi:marketplace';
const unavailableIdentity = () =>
  new ApiProblem(
    'IDENTITY_RECONCILIATION_REQUIRED',
    'This account needs a secure identity review before it can continue.',
    409,
  );
const invalidCredentials = () =>
  new ApiProblem('AUTH_REQUIRED', 'Please sign in to continue.', 401);
const tokenHeaders = (token: string) =>
  new Headers({ authorization: `Bearer ${token}` });
const userInclude = {
  appUser: { include: { professionalProfile: true } },
} as const;

export type SelfHostedTokens = {
  kind: 'better-auth';
  accessToken: string;
  expiresAt: number;
  subject: string;
};

@Injectable()
export class MarketplaceAuth {
  private runtime?: ReturnType<MarketplaceAuth['initialize']>;

  constructor(
    private readonly db: DatabaseService,
    @Inject(SELF_HOSTED_DELIVERY)
    private readonly delivery: SelfHostedDelivery | null,
  ) {}

  get ready() {
    return authConfig().selfHostedMarketplace && this.delivery !== null;
  }

  get phoneReady() {
    return this.ready && Boolean(this.delivery?.sms);
  }

  private async initialize(delivery: SelfHostedDelivery) {
    const db = this.db.client;
    const auth = await createSelfHostedAuth(db, delivery.email, delivery);
    return {
      auth,
      identity: delivery.sms
        ? new SelfHostedIdentity(db, auth, delivery.sms, delivery.otpKey)
        : null,
    };
  }

  private client() {
    if (!this.ready || !this.delivery) authUnavailable();
    return (this.runtime ??= this.initialize(this.delivery));
  }

  private async authAction<T>(action: () => Promise<T>) {
    try {
      return await action();
    } catch (error) {
      const status = (error as { status?: string } | null)?.status;
      if (status === 'FORBIDDEN')
        throw new ApiProblem(
          'EMAIL_VERIFICATION_REQUIRED',
          'Verify your email first.',
          403,
        );
      if (
        status === 'BAD_REQUEST' ||
        status === 'UNAUTHORIZED' ||
        status === 'UNPROCESSABLE_ENTITY'
      )
        throw new ApiProblem(
          'AUTH_REJECTED',
          'Those details could not be confirmed.',
          400,
        );
      throw new ApiProblem(
        'AUTH_PROVIDER_UNAVAILABLE',
        'Account services are temporarily unavailable.',
        503,
      );
    }
  }

  async signUp(input: RegisterDto) {
    const { auth } = await this.client();
    if (
      this.delivery?.emailOnlyRecipient &&
      input.email.toLowerCase() !== this.delivery.emailOnlyRecipient
    )
      return;
    await this.authAction(() =>
      auth.api.signUpEmail({
        body: {
          name: input.fullName,
          email: input.email.toLowerCase(),
          password: input.password,
        },
      }),
    );
  }

  async signIn(email: string, password: string): Promise<SelfHostedTokens> {
    const { auth } = await this.client();
    if (
      this.delivery?.emailOnlyRecipient &&
      email !== this.delivery.emailOnlyRecipient
    )
      throw invalidCredentials();
    const reply = await this.authAction(() =>
      auth.api.signInEmail({ body: { email, password }, returnHeaders: true }),
    );
    const token = reply.headers.get('set-auth-token');
    if (!token) throw invalidCredentials();
    const session = await auth.api.getSession({ headers: tokenHeaders(token) });
    if (
      !session ||
      session.session.id.startsWith(adminSessionPrefix) ||
      session.user.id !== reply.response.user.id
    )
      throw invalidCredentials();
    return {
      kind: 'better-auth',
      accessToken: token,
      subject: session.user.id,
      expiresAt: Math.floor(session.session.expiresAt.getTime() / 1000),
    };
  }

  async signOut(token: string) {
    const { auth } = await this.client();
    await this.authAction(() =>
      auth.api.signOut({ headers: tokenHeaders(token) }),
    );
  }

  async resendEmail(email: string) {
    const { auth } = await this.client();
    if (
      this.delivery?.emailOnlyRecipient &&
      email.toLowerCase() !== this.delivery.emailOnlyRecipient
    )
      return;
    await this.authAction(() =>
      auth.api.sendVerificationEmail({ body: { email: email.toLowerCase() } }),
    );
  }

  async confirmEmail(token: string) {
    const { auth } = await this.client();
    await this.authAction(() => auth.api.verifyEmail({ query: { token } }));
  }

  async requestRecovery(email: string) {
    const { auth } = await this.client();
    if (
      this.delivery?.emailOnlyRecipient &&
      email.toLowerCase() !== this.delivery.emailOnlyRecipient
    )
      return;
    await this.authAction(() =>
      auth.api.requestPasswordReset({ body: { email: email.toLowerCase() } }),
    );
  }

  async resetPassword(token: string, newPassword: string) {
    const { auth } = await this.client();
    await this.authAction(() =>
      auth.api.resetPassword({ body: { token, newPassword } }),
    );
  }

  async requestPhone(token: string, phone: string) {
    const { identity } = await this.client();
    if (!identity) authUnavailable();
    const principal = await this.principal(token);
    const db = this.db.client;
    const legacy = await db.appUser.findUnique({
      where: { emailNormalized: principal.user.email! },
    });
    if (
      legacy &&
      (legacy.id !== principal.linkedAccountId || legacy.phoneE164 !== phone)
    )
      throw unavailableIdentity();
    await identity.requestPhone(token, phone);
  }

  async verifyPhone(token: string, phone: string, code: string) {
    const { identity } = await this.client();
    if (!identity) authUnavailable();
    await identity.verifyPhone(token, phone, code);
    return this.principal(token, undefined, true);
  }

  async principal(
    token: string,
    expectedSubject?: string,
    provision = false,
  ): Promise<Principal> {
    const { auth } = await this.client();
    const session = await auth.api.getSession({ headers: tokenHeaders(token) });
    if (
      !session ||
      session.session.id.startsWith(adminSessionPrefix) ||
      (expectedSubject && session.user.id !== expectedSubject)
    )
      throw invalidCredentials();
    const db = this.db.client;
    let user = await db.selfHostedUser.findUniqueOrThrow({
      where: { id: session.user.id },
      include: userInclude,
    });
    if (!user.emailVerified)
      throw new ApiProblem(
        'EMAIL_VERIFICATION_REQUIRED',
        'Verify your email first.',
        403,
      );
    if (provision && user.phoneVerifiedAt && !user.appUserId) {
      await this.provisionAccount(user.id, session.session.id);
      user = await db.selfHostedUser.findUniqueOrThrow({
        where: { id: user.id },
        include: userInclude,
      });
    }
    const linked = user.appUser;
    if (linked?.status && linked.status !== 'ACTIVE')
      throw new ApiProblem(
        'ACCOUNT_RESTRICTED',
        'This account is restricted.',
        403,
      );
    if (
      linked &&
      (linked.emailNormalized !== user.email ||
        (user.phoneE164 && linked.phoneE164 !== user.phoneE164))
    )
      throw unavailableIdentity();
    return {
      selfHosted: true,
      linkedAccountId: linked?.id,
      issuer: linked?.issuer ?? issuer,
      accessToken: token,
      account: linked && user.phoneVerifiedAt && user.phoneE164 ? linked : null,
      user: {
        id: linked?.providerSubject ?? user.id,
        email: user.email,
        email_confirmed_at: (
          linked?.emailVerifiedAt ?? user.createdAt
        ).toISOString(),
        phone: user.phoneE164 ?? undefined,
        phone_confirmed_at: user.phoneVerifiedAt?.toISOString(),
        user_metadata: { full_name: user.name },
      },
    };
  }

  private async provisionAccount(id: string, sessionId: string) {
    try {
      await this.db.client.$transaction(async (tx) => {
        const live = await tx.$queryRaw<{ id: string }[]>`
          SELECT id FROM "SelfHostedSession"
          WHERE id = ${sessionId} AND "userId" = ${id} AND "expiresAt" > clock_timestamp()
          FOR SHARE
        `;
        if (!live.length) throw invalidCredentials();
        await tx.$queryRaw`SELECT id FROM "SelfHostedUser" WHERE id = ${id} FOR UPDATE`;
        const user = await tx.selfHostedUser.findUniqueOrThrow({
          where: { id },
        });
        if (user.appUserId) return;
        if (!user.emailVerified || !user.phoneVerifiedAt || !user.phoneE164)
          throw unavailableIdentity();
        const existing = await tx.appUser.findFirst({
          where: {
            OR: [
              { emailNormalized: user.email },
              { phoneE164: user.phoneE164 },
            ],
          },
          select: { id: true },
        });
        if (existing) throw unavailableIdentity();
        const account = await tx.appUser.create({
          data: {
            issuer,
            providerSubject: id,
            fullName: user.name,
            emailNormalized: user.email,
            phoneE164: user.phoneE164,
            emailVerifiedAt: user.phoneVerifiedAt,
            phoneVerifiedAt: user.phoneVerifiedAt,
          },
        });
        await tx.selfHostedUser.update({
          where: { id },
          data: { appUserId: account.id },
        });
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      )
        throw unavailableIdentity();
      throw error;
    }
  }
}
