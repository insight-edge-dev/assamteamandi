import type { PrismaClient } from '../../generated/prisma/client';
import { randomUUID } from 'node:crypto';
import type { AuthEmailDelivery } from './delivery';

export const adminSessionPrefix = 'admin_';
/** Sessions issued to native clients (POST /v1/auth/token) for bearer use. */
export const nativeSessionPrefix = 'native_';

export async function createSelfHostedAuth(
  database: PrismaClient,
  email: AuthEmailDelivery,
  {
    baseURL,
    secret,
    admin = false,
    native = false,
    onPasswordReset,
    onExistingUnverifiedSignUp,
  }: {
    baseURL: string;
    secret: string;
    admin?: boolean;
    native?: boolean;
    /** Runs after a successful reset, to revoke credentials kept outside Better Auth. */
    onPasswordReset?: (userId: string) => Promise<void>;
    /** A second sign-up for an email whose owner never verified it. */
    onExistingUnverifiedSignUp?: (email: string) => Promise<void>;
  },
) {
  const [{ betterAuth }, { prismaAdapter }, { bearer }] = await Promise.all([
    import('better-auth'),
    import('better-auth/adapters/prisma'),
    import('better-auth/plugins/bearer'),
  ]);
  return betterAuth({
    baseURL,
    secret,
    basePath: admin ? '/v1/admin/auth' : '/v1/auth',
    database: prismaAdapter(database, {
      provider: 'postgresql',
      transaction: true,
    }),
    logger: { disabled: true },
    user: { modelName: 'selfHostedUser' },
    account: {
      modelName: 'selfHostedAccount',
      accountLinking: { enabled: false },
    },
    verification: {
      modelName: 'selfHostedVerification',
      storeIdentifier: 'hashed',
    },
    session: {
      modelName: 'selfHostedSession',
      expiresIn: (admin ? 1 : 8) * 60 * 60,
      disableSessionRefresh: true,
      cookieCache: { enabled: false },
    },
    advanced: {
      cookiePrefix: admin ? 'atm_self_hosted_admin' : 'atm_self_hosted',
      database: {
        generateId: ({ model }) =>
          model !== 'session'
            ? randomUUID()
            : admin
              ? `${adminSessionPrefix}${randomUUID()}`
              : native
                ? `${nativeSessionPrefix}${randomUUID()}`
                : randomUUID(),
      },
    },
    plugins: [bearer({ requireSignature: true })],
    emailAndPassword: {
      enabled: true,
      disableSignUp: admin,
      minPasswordLength: 12,
      maxPasswordLength: 128,
      requireEmailVerification: true,
      resetPasswordTokenExpiresIn: 15 * 60,
      revokeSessionsOnPasswordReset: true,
      onPasswordReset: onPasswordReset
        ? ({ user }) => onPasswordReset(user.id)
        : undefined,
      onExistingUserSignUp: onExistingUnverifiedSignUp
        ? async ({ user }) => {
            if (!user.emailVerified)
              await onExistingUnverifiedSignUp(user.email);
          }
        : undefined,
      sendResetPassword: async ({ user, url }) =>
        email.sendLink({
          to: user.email,
          link: url,
          purpose: 'reset-password',
        }),
    },
    emailVerification: {
      sendOnSignUp: true,
      expiresIn: 15 * 60,
      autoSignInAfterVerification: false,
      sendVerificationEmail: async ({ user, url }) =>
        email.sendLink({ to: user.email, link: url, purpose: 'verify-email' }),
    },
  });
}

export type SelfHostedAuth = Awaited<ReturnType<typeof createSelfHostedAuth>>;
