import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Patch,
  Post,
  Put,
  Req,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiBearerAuth,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { AuthIdentityService } from './auth-identity.service';
import { DatabaseService } from '../database/database.module';
import { verificationState, requireVerifiedIdentity } from './identity-policy';
import type { AuthRequest } from './auth.guards';
import { MeDto, NameDto, ProfessionalProfileDto } from './auth.dto';
import { ApiProblem } from '../common/api-problem';

export function accountView(req: AuthRequest): MeDto {
  const { user, account } = req.principal!;
  const state = verificationState(user);
  return {
    id: account?.id ?? null,
    fullName:
      account?.fullName ??
      (typeof user.user_metadata?.full_name === 'string'
        ? user.user_metadata.full_name
        : ''),
    email: user.email ?? '',
    phone:
      user.phone ??
      (req.principal!.selfHosted && req.session?.flow?.email === user.email
        ? (req.session?.flow?.phone ?? '')
        : ''),
    ...state,
    professionalProfile: account?.professionalProfile
      ? {
          purpose: account.professionalProfile.purpose,
          companyName: account.professionalProfile.companyName ?? undefined,
          city: account.professionalProfile.city ?? undefined,
        }
      : null,
    nextStep: !state.emailVerified
      ? 'verify-email'
      : !state.phoneVerified
        ? 'verify-phone'
        : !account
          ? 'complete-profile'
          : !account.professionalProfile
            ? 'professional-profile'
            : 'ready',
  };
}

@ApiTags('Own account')
@ApiCookieAuth('web-session')
@ApiBearerAuth()
@Controller('me')
export class MeController {
  constructor(
    private readonly identities: AuthIdentityService,
    private readonly database: DatabaseService,
  ) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: MeDto })
  me(@Req() req: AuthRequest): MeDto {
    return accountView(req);
  }

  private async applicationAccount(req: AuthRequest, fullName?: string) {
    const { user, account, selfHosted } = req.principal!;
    if (!selfHosted) return this.identities.bootstrap(user, fullName);
    requireVerifiedIdentity(user);
    if (!account)
      throw new ApiProblem(
        'IDENTITY_RECONCILIATION_REQUIRED',
        'This account needs a secure identity review.',
        409,
      );
    return fullName === undefined
      ? account
      : this.database.client.appUser.update({
          where: { id: account.id, status: 'ACTIVE' },
          data: { fullName },
          include: { professionalProfile: true },
        });
  }
  @HttpCode(200)
  @Post('bootstrap')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: MeDto })
  async bootstrap(@Req() req: AuthRequest, @Body() body: NameDto) {
    req.principal!.account = await this.applicationAccount(req, body.fullName);
    return this.me(req);
  }
  @Patch()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: MeDto })
  async update(@Req() req: AuthRequest, @Body() body: NameDto) {
    return this.bootstrap(req, body);
  }
  @Put('professional-profile')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: MeDto })
  async professional(
    @Req() req: AuthRequest,
    @Body() body: ProfessionalProfileDto,
  ) {
    requireVerifiedIdentity(req.principal!.user);
    const account = await this.applicationAccount(req);
    const professionalProfile =
      await this.database.client.professionalProfile.upsert({
        where: { userId: account.id },
        create: {
          userId: account.id,
          purpose: body.purpose,
          companyName: body.companyName || null,
          city: body.city || null,
        },
        update: {
          purpose: body.purpose,
          companyName: body.companyName || null,
          city: body.city || null,
        },
      });
    req.principal!.account = { ...account, professionalProfile };
    return this.me(req);
  }
}
