import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { randomBytes } from 'node:crypto';
import { Throttle } from '@nestjs/throttler';
import { PublicRoute } from '../common/public-route';
import { ErrorDto } from '../common/error.dto';
import { ApiProblem } from '../common/api-problem';
import { authConfig, authUnavailable } from './auth.config';
import { AuthProvider } from './provider';
import { AuthSessions, type MarketplaceTokens } from './auth-sessions';
import { JwtVerifier } from './jwt-verifier';
import { AuthIdentityService } from './auth-identity.service';
import { verificationState } from './identity-policy';
import { AccountContextDto } from '../contact/contact.dto';
import { ContactService } from '../contact/contact.service';
import type { AuthRequest } from './auth.guards';
import { MarketplaceAuth } from './self-hosted/marketplace-auth';
import { accountView } from './me.controller';
import {
  ActionResultDto,
  AuthStatusDto,
  CsrfDto,
  EmailCodeDto,
  EmailDto,
  EmailLinkDto,
  LoginDto,
  MeDto,
  PhoneCodeDto,
  PhoneDto,
  RegisterDto,
  ResetPasswordDto,
  ResetPasswordLinkDto,
} from './auth.dto';

@ApiTags('Accounts')
@ApiResponse({
  status: 503,
  type: ErrorDto,
  description: 'Authentication or safe phone verification is not configured.',
})
@Controller('auth')
@Throttle({ default: { limit: 20, ttl: 60000 } })
export class AuthController {
  constructor(
    private readonly provider: AuthProvider,
    private readonly sessions: AuthSessions,
    private readonly verifier: JwtVerifier,
    private readonly identities: AuthIdentityService,
    private readonly contacts: ContactService,
    private readonly marketplace: MarketplaceAuth,
  ) {}
  @Get('status')
  @Throttle({ default: { limit: 300, ttl: 60000 } })
  @PublicRoute()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: AuthStatusDto })
  status(): AuthStatusDto {
    const config = authConfig();
    return {
      authenticationAvailable:
        config.sessionReady &&
        (config.selfHostedMarketplace
          ? this.marketplace.ready
          : this.provider.ready),
      sessionAvailable: config.sessionReady,
      phoneVerificationAvailable:
        config.sessionReady && this.marketplace.phoneReady,
      ...(config.selfHostedMarketplace && { emailLinks: true }),
    };
  }
  @Get('csrf')
  @Throttle({ default: { limit: 120, ttl: 60000 } })
  @PublicRoute()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: CsrfDto })
  csrf(@Req() req: AuthRequest): CsrfDto {
    if (!req.session) authUnavailable();
    req.session.csrf ??= randomBytes(32).toString('base64url');
    return { ...this.status(), csrfToken: req.session.csrf };
  }
  @Get('context')
  @PublicRoute()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: AccountContextDto })
  context(@Req() req: AuthRequest): AccountContextDto {
    const flow = req.session?.flow;
    return { email: flow?.email, phone: flow?.phone, intentId: flow?.intentId };
  }
  @HttpCode(200)
  @Post('register')
  @PublicRoute()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ActionResultDto })
  async register(
    @Req() req: AuthRequest,
    @Body() body: RegisterDto,
  ): Promise<ActionResultDto> {
    if (!req.session) authUnavailable();
    const local = authConfig().selfHostedMarketplace;
    await (local ? this.marketplace : this.provider).signUp(body);
    req.session.flow = {
      ...req.session.flow,
      email: body.email.toLowerCase(),
      fullName: body.fullName,
      phone: body.phone,
    };
    return {
      ok: true,
      message: local
        ? 'If registration can proceed, check your email for a verification link.'
        : 'If registration can proceed, check your email for a confirmation code.',
    };
  }
  @HttpCode(200)
  @Post('login')
  @PublicRoute()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: MeDto })
  async login(@Req() req: AuthRequest, @Body() body: LoginDto) {
    const service = authConfig().selfHostedMarketplace
      ? this.marketplace
      : this.provider;
    const tokens = await service.signIn(
      body.email.toLowerCase(),
      body.password,
    );
    return this.establish(req, tokens);
  }
  private async establish(
    req: AuthRequest,
    tokens: MarketplaceTokens,
  ): Promise<MeDto> {
    if ('kind' in tokens) {
      const principal = await this.marketplace.principal(
        tokens.accessToken,
        tokens.subject,
        true,
      );
      if (!req.session) authUnavailable();
      const flow = req.session.flow;
      if (flow?.email !== principal.user.email) {
        req.session.flow = {
          contactProof: flow?.contactProof,
          intentId: flow?.intentId,
        };
      }
      await this.sessions.establish(req, tokens);
      req.principal = principal;
      if (principal.account)
        await this.contacts.bindAuthenticated(
          req,
          principal.user.id,
          principal.issuer,
        );
      return accountView(req);
    }
    const verified = await this.verifier.verify(tokens.accessToken);
    const user = await this.provider.getUser(tokens.accessToken);
    if (user.id !== tokens.subject || user.id !== verified.subject)
      throw new ApiProblem('AUTH_REQUIRED', 'Please sign in again.', 401);
    let account = await this.identities.find(user.id);
    await this.contacts.bindAuthenticated(req, user.id, verified.issuer);
    await this.sessions.establish(req, tokens);
    const state = verificationState(user);
    if (
      state.emailVerified &&
      state.phoneVerified &&
      (account?.fullName || typeof user.user_metadata?.full_name === 'string')
    )
      account = await this.identities.bootstrap(user);
    return {
      id: account?.id ?? null,
      fullName:
        account?.fullName ??
        (typeof user.user_metadata?.full_name === 'string'
          ? user.user_metadata.full_name
          : ''),
      email: user.email ?? '',
      phone: user.phone ?? req.session.flow?.phone ?? '',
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
  @HttpCode(200)
  @Post('email/resend')
  @PublicRoute()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ActionResultDto })
  async resendEmail(@Body() body: EmailDto) {
    const local = authConfig().selfHostedMarketplace;
    await (local ? this.marketplace : this.provider).resendEmail(body.email);
    return {
      ok: true,
      message: local
        ? 'If verification is pending, check your email for a link.'
        : 'If an email is pending, a new confirmation code has been requested.',
    };
  }
  @HttpCode(200)
  @Post('email/confirm')
  @PublicRoute()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: MeDto })
  async confirmEmail(@Req() req: AuthRequest, @Body() body: EmailCodeDto) {
    if (authConfig().selfHostedMarketplace) authUnavailable();
    return this.establish(
      req,
      await this.provider.confirmEmail(body.email.toLowerCase(), body.code),
    );
  }
  @HttpCode(200)
  @Post('email/confirm-link')
  @PublicRoute()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ActionResultDto })
  async confirmEmailLink(@Body() body: EmailLinkDto) {
    await this.marketplace.confirmEmail(body.token);
    return { ok: true, message: 'Email verified. Sign in to continue.' };
  }
  @HttpCode(200)
  @Post('phone/request')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ActionResultDto })
  async requestPhone(@Req() req: AuthRequest, @Body() body: PhoneDto) {
    const service = req.principal!.selfHosted
      ? this.marketplace
      : this.provider;
    await service.requestPhone(req.principal!.accessToken, body.phone);
    return { ok: true, message: 'A phone confirmation code was requested.' };
  }
  @HttpCode(200)
  @Post('phone/resend')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ActionResultDto })
  async resendPhone(@Req() req: AuthRequest, @Body() body: PhoneDto) {
    return this.requestPhone(req, body);
  }
  @HttpCode(200)
  @Post('phone/verify')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: MeDto })
  async verifyPhone(@Req() req: AuthRequest, @Body() body: PhoneCodeDto) {
    if (req.principal!.selfHosted) {
      const principal = await this.marketplace.verifyPhone(
        req.principal!.accessToken,
        body.phone,
        body.code,
      );
      req.principal = principal;
      if (principal.account)
        await this.contacts.bindAuthenticated(
          req,
          principal.user.id,
          principal.issuer,
        );
      return accountView(req);
    }
    const tokens = await this.provider.verifyPhone(
      req.principal!.accessToken,
      body.phone,
      body.code,
    );
    if (tokens.subject !== req.principal!.user.id)
      throw new ApiProblem('AUTH_REQUIRED', 'Please sign in again.', 401);
    return this.establish(req, tokens);
  }
  @HttpCode(200)
  @Post('recovery/request')
  @PublicRoute()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ActionResultDto })
  async recovery(@Req() req: AuthRequest, @Body() body: EmailDto) {
    if (!req.session) authUnavailable();
    if (authConfig().selfHostedMarketplace) {
      await this.marketplace.requestRecovery(body.email);
      return {
        ok: true,
        message: 'If an account matches, check your email for a recovery link.',
      };
    }
    await this.provider.requestRecovery(body.email);
    req.session.flow = {
      ...req.session.flow,
      recoveryEmail: body.email.toLowerCase(),
    };
    return {
      ok: true,
      message: 'If an account matches, check your email for a recovery code.',
    };
  }
  @HttpCode(200)
  @Post('recovery/confirm')
  @PublicRoute()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ActionResultDto })
  async reset(@Req() req: AuthRequest, @Body() body: ResetPasswordDto) {
    if (authConfig().selfHostedMarketplace) authUnavailable();
    if (req.session?.flow?.recoveryEmail !== body.email.toLowerCase())
      throw new ApiProblem(
        'RECOVERY_CONTEXT_REQUIRED',
        'Request a recovery code in this browser before continuing.',
        403,
      );
    const subject = await this.provider.resetPassword(
      body.email.toLowerCase(),
      body.code,
      body.password,
    );
    await this.sessions.revokeSubject(subject);
    await this.contacts.bindAuthenticated(req, subject, authConfig().issuer);
    await this.sessions.restartAnonymous(req);
    return {
      ok: true,
      message: 'Password updated. Sign in with your new password.',
    };
  }
  @HttpCode(200)
  @Post('recovery/confirm-link')
  @PublicRoute()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ActionResultDto })
  async resetFromLink(
    @Req() req: AuthRequest,
    @Body() body: ResetPasswordLinkDto,
  ) {
    await this.marketplace.resetPassword(body.token, body.password);
    await this.sessions.restartAnonymous(req);
    return {
      ok: true,
      message: 'Password updated. Sign in with your new password.',
    };
  }
  @HttpCode(200)
  @Post('logout')
  @PublicRoute()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ActionResultDto })
  @ApiOperation({
    description:
      'Revokes the selected marketplace session and clears the opaque browser cookie.',
  })
  async logout(
    @Req() req: AuthRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    const tokens = await this.sessions.forLogout(req);
    if (tokens && 'kind' in tokens)
      await this.marketplace.signOut(tokens.accessToken);
    await this.sessions.destroy(req);
    const config = authConfig();
    response.clearCookie(config.cookieName, {
      path: '/',
      httpOnly: true,
      secure: config.production,
      sameSite: 'lax',
    });
    if (tokens && !('kind' in tokens)) {
      try {
        await this.provider.signOut(tokens.accessToken, tokens.refreshToken);
      } catch {
        /* Local access is revoked; do not restore it on provider failure. */
      }
    }
    return { ok: true, message: 'Signed out of this browser.' };
  }
}
