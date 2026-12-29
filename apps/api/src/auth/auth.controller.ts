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
import {
  clientNetwork,
  publicLimit,
  WindowCounter,
} from '../common/client-throttle';
import { authConfig, authUnavailable, registrationOpen } from './auth.config';
import { AuthSessions, type MarketplaceTokens } from './auth-sessions';
import { AccountContextDto } from '../contact/contact.dto';
import { ContactService } from '../contact/contact.service';
import {
  bearerPattern,
  hasSessionCookie,
  type AuthRequest,
} from './auth.guards';
import {
  MarketplaceAuth,
  type SessionChannel,
} from './self-hosted/marketplace-auth';
import { accountView } from './me.controller';
import {
  ActionResultDto,
  AuthStatusDto,
  CsrfDto,
  EmailDto,
  EmailLinkDto,
  LoginDto,
  MeDto,
  NativeTokenDto,
  PhoneCodeDto,
  PhoneDto,
  RegisterDto,
  ResetPasswordLinkDto,
} from './auth.dto';

/** Sign-in requests per client network and minute, successful or not. */
const signInRequests = 120;

@ApiTags('Accounts')
@ApiResponse({
  status: 503,
  type: ErrorDto,
  description: 'Authentication or safe phone verification is not configured.',
})
@Controller('auth')
@Throttle({ default: { limit: 20, ttl: 60000 } })
export class AuthController {
  private readonly failedSignIns = new WindowCounter(20, 60_000);
  private readonly accountEmails = new WindowCounter(5, 15 * 60_000);
  constructor(
    private readonly sessions: AuthSessions,
    private readonly contacts: ContactService,
    private readonly marketplace: MarketplaceAuth,
  ) {}
  @Get('status')
  @Throttle({ default: { limit: publicLimit, ttl: 60000 } })
  @PublicRoute()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: AuthStatusDto })
  status(): AuthStatusDto {
    const config = authConfig();
    return {
      authenticationAvailable: config.sessionReady && this.marketplace.ready,
      sessionAvailable: config.sessionReady,
      phoneVerificationAvailable:
        config.sessionReady && this.marketplace.phoneReady,
      emailLinks: true,
      // The owner's switch only: an outage must not read as "not open yet".
      registrationAvailable: registrationOpen(),
    };
  }
  @Get('csrf')
  @Throttle({ default: { limit: 300, ttl: 60000 } })
  @PublicRoute()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: CsrfDto })
  csrf(@Req() req: AuthRequest): CsrfDto {
    if (!req.session) authUnavailable();
    req.session.csrf ??= randomBytes(32).toString('base64url');
    // Every state change needs this token first, so the contact proof exists
    // before any selection and concurrent selections share it (finding D).
    if (!req.session.flow?.contactProof)
      req.session.flow = {
        ...req.session.flow,
        contactProof: randomBytes(32).toString('base64url'),
      };
    return { ...this.status(), csrfToken: req.session.csrf };
  }
  // Read by every account form, so it uses the public budget.
  @Get('context')
  @Throttle({ default: { limit: publicLimit, ttl: 60000 } })
  @PublicRoute()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: AccountContextDto })
  async context(@Req() req: AuthRequest): Promise<AccountContextDto> {
    const flow = req.session?.flow;
    const intentIds = await this.contacts.sessionIntentIds(req);
    return {
      email: flow?.email,
      phone: flow?.phone,
      intentId:
        flow?.intentId && intentIds.includes(flow.intentId)
          ? flow.intentId
          : undefined,
      intentIds,
    };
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
    if (!registrationOpen())
      throw new ApiProblem(
        'REGISTRATION_CLOSED',
        'New accounts are not open yet. Browsing needs no account.',
        403,
      );
    if (!req.session) authUnavailable();
    await this.marketplace.signUp(body);
    const email = body.email.toLowerCase();
    const proof = await this.marketplace.registrationProof(
      email,
      body.password,
    );
    req.session.flow = {
      ...req.session.flow,
      registeredIdentities: [
        ...(req.session.flow?.registeredIdentities ?? []).filter(
          (item) => item !== proof,
        ),
        ...(proof ? [proof] : []),
      ].slice(-5),
      email,
      fullName: body.fullName,
      phone: body.phone,
    };
    return {
      ok: true,
      message:
        'If registration can proceed, check your email for a verification link.',
    };
  }
  @HttpCode(200)
  @Post('login')
  @Throttle({ default: { limit: signInRequests, ttl: 60000 } })
  @PublicRoute()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: MeDto })
  async login(@Req() req: AuthRequest, @Body() body: LoginDto) {
    const tokens = await this.signIn(req, body, 'web');
    return this.establish(req, tokens);
  }
  /**
   * Only failed sign-ins count towards the strict per-network limit, so many
   * people behind one carrier address can sign in while guessing stays as
   * limited as before. The per-account lock (10 failures in 15 minutes) is
   * separate and unchanged.
   */
  private async signIn(
    req: AuthRequest,
    body: LoginDto,
    channel: SessionChannel,
  ) {
    const release = this.failedSignIns.take(clientNetwork(req.ip));
    if (!release)
      throw new ApiProblem(
        'AUTH_RATE_LIMITED',
        'Too many sign-in attempts. Wait a few minutes or reset your password.',
        429,
      );
    try {
      const tokens = await this.marketplace.signIn(
        body.email.toLowerCase(),
        body.password,
        channel,
      );
      release();
      return tokens;
    } catch (error) {
      // An outage is not a guess; every client error stays counted.
      if (!(error instanceof ApiProblem) || error.getStatus() >= 500) release();
      throw error;
    }
  }
  private async establish(
    req: AuthRequest,
    tokens: MarketplaceTokens,
  ): Promise<MeDto> {
    const principal = await this.marketplace.principal(
      tokens.accessToken,
      tokens.subject,
      true,
      'web',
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
  /**
   * Native sign-in (future Flutter app). Returns a Better Auth session token
   * for `Authorization: Bearer`; no cookie or browser session is created, so
   * CSRF does not apply (see CsrfGuard). Email and phone verification rules
   * are unchanged: an unverified email is refused here, and protected routes
   * still require a verified phone.
   */
  @HttpCode(200)
  @Post('token')
  @Throttle({ default: { limit: signInRequests, ttl: 60000 } })
  @PublicRoute()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: NativeTokenDto })
  async nativeToken(
    @Req() req: AuthRequest,
    @Body() body: LoginDto,
  ): Promise<NativeTokenDto> {
    if (hasSessionCookie(req.headers.cookie))
      throw new ApiProblem(
        'AMBIGUOUS_CREDENTIALS',
        'Browser sessions sign in with /v1/auth/login.',
        400,
      );
    const tokens = await this.signIn(req, body, 'native');
    await this.marketplace.principal(
      tokens.accessToken,
      tokens.subject,
      true,
      'native',
    );
    return {
      accessToken: tokens.accessToken,
      tokenType: 'Bearer',
      expiresAt: new Date(tokens.expiresAt * 1000).toISOString(),
    };
  }
  @HttpCode(200)
  @Post('token/revoke')
  // Public so a restricted or unverified account can still sign a device out;
  // only a valid native session token is accepted.
  @PublicRoute()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ActionResultDto })
  async revokeNativeToken(@Req() req: AuthRequest): Promise<ActionResultDto> {
    if (hasSessionCookie(req.headers.cookie))
      throw new ApiProblem(
        'AMBIGUOUS_CREDENTIALS',
        'Use /v1/auth/logout for browser sessions.',
        400,
      );
    const match = bearerPattern.exec(req.headers.authorization ?? '');
    if (!match)
      throw new ApiProblem('AUTH_REQUIRED', 'Please sign in to continue.', 401);
    await this.marketplace.revokeNative(match[1]!);
    return { ok: true, message: 'This device has been signed out.' };
  }
  @HttpCode(200)
  @Post('email/resend')
  @PublicRoute()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ActionResultDto })
  async resendEmail(@Body() body: EmailDto) {
    // Same answer either way: the limit must not reveal or spam an address.
    if (this.accountEmails.take(body.email.toLowerCase()))
      await this.marketplace.detachedEmailAction('resend', body.email);
    return {
      ok: true,
      message: 'If verification is pending, check your email for a link.',
    };
  }
  @HttpCode(200)
  @Post('email/confirm-link')
  @PublicRoute()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ActionResultDto })
  async confirmEmailLink(
    @Req() req: AuthRequest,
    @Body() body: EmailLinkDto,
  ): Promise<ActionResultDto> {
    const outcome = await this.marketplace.confirmEmail(
      body.token,
      req.session?.flow?.registeredIdentities,
    );
    return outcome === 'verified'
      ? { ok: true, message: 'Email verified. Sign in to continue.' }
      : {
          ok: true,
          message:
            'Email verified. For your security, set your password from the reset link we just emailed.',
          nextStep: 'reset-password',
        };
  }
  @HttpCode(200)
  @Post('phone/request')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ActionResultDto })
  async requestPhone(@Req() req: AuthRequest, @Body() body: PhoneDto) {
    await this.marketplace.requestPhone(req.principal!.accessToken, body.phone);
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
  @HttpCode(200)
  @Post('recovery/request')
  @PublicRoute()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ActionResultDto })
  async recovery(@Req() req: AuthRequest, @Body() body: EmailDto) {
    if (!req.session) authUnavailable();
    if (this.accountEmails.take(body.email.toLowerCase()))
      await this.marketplace.detachedEmailAction('recovery', body.email);
    return {
      ok: true,
      message: 'If an account matches, check your email for a recovery link.',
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
    if (tokens) {
      try {
        await this.marketplace.signOut(tokens.accessToken);
      } catch {
        /* The local session is destroyed below either way. */
      }
    }
    await this.sessions.destroy(req);
    const config = authConfig();
    response.clearCookie(config.cookieName, {
      path: '/',
      httpOnly: true,
      secure: config.production,
      sameSite: 'lax',
    });
    return { ok: true, message: 'Signed out of this browser.' };
  }
}
