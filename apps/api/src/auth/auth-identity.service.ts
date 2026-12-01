import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.module';
import { authConfig } from './auth.config';
import { fullNameSchema, requireVerifiedIdentity } from './identity-policy';
import type { ProviderUser } from './provider';
import { ApiProblem } from '../common/api-problem';

@Injectable()
export class AuthIdentityService {
  constructor(private readonly database: DatabaseService) {}
  async find(subject: string) {
    const account = await this.database.client.appUser.findUnique({
      where: {
        issuer_providerSubject: {
          issuer: authConfig().issuer,
          providerSubject: subject,
        },
      },
      include: { professionalProfile: true },
    });
    if (account && account.status !== 'ACTIVE')
      throw new ApiProblem(
        'ACCOUNT_RESTRICTED',
        'This account cannot perform that action. Please contact support.',
        403,
      );
    return account;
  }
  async bootstrap(user: ProviderUser, suppliedName?: string) {
    const verified = requireVerifiedIdentity(user);
    const existing = await this.find(user.id);
    const name = fullNameSchema.safeParse(
      suppliedName ?? existing?.fullName ?? user.user_metadata?.full_name,
    );
    if (!name.success)
      throw new ApiProblem(
        'ACCOUNT_INCOMPLETE',
        'Please add your full name to complete your account.',
        422,
      );
    try {
      return await this.database.client.appUser.upsert({
        where: {
          issuer_providerSubject: {
            issuer: authConfig().issuer,
            providerSubject: user.id,
          },
        },
        create: {
          issuer: authConfig().issuer,
          providerSubject: user.id,
          fullName: name.data,
          emailNormalized: verified.email,
          phoneE164: verified.phone,
          emailVerifiedAt: verified.emailVerifiedAt,
          phoneVerifiedAt: verified.phoneVerifiedAt,
        },
        update: {
          fullName: name.data,
          emailNormalized: verified.email,
          phoneE164: verified.phone,
          emailVerifiedAt: verified.emailVerifiedAt,
          phoneVerifiedAt: verified.phoneVerifiedAt,
        },
        include: { professionalProfile: true },
      });
    } catch {
      throw new ApiProblem(
        'IDENTITY_RECONCILIATION_REQUIRED',
        'This account needs a secure identity review before it can continue.',
        409,
      );
    }
  }
}
