import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Module,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCookieAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { DatabaseModule } from '../database/database.module';
import { AuthModule } from '../auth/auth.module';
import { AuthSessions } from '../auth/auth-sessions';
import { authConfig } from '../auth/auth.config';
import { requireVerifiedIdentity } from '../auth/identity-policy';
import type { AuthRequest } from '../auth/auth.guards';
import { ActionResultDto, EmailLinkDto } from '../auth/auth.dto';
import { PublicRoute } from '../common/public-route';
import { AccountService } from './account.service';
import { AccountSecurityService } from './account-security.service';
import { NotificationService } from './notifications';
import {
  AccountOverviewDto,
  ChangePasswordDto,
  ContactActivityPageDto,
  DeletionRequestDto,
  DeletionStatusDto,
  EmailChangeRequestDto,
  NotificationPageDto,
  NotificationPreferencesDto,
  NotificationPreferencesInputDto,
  PageQueryDto,
  PhoneChangeRequestDto,
  PhoneChangeVerifyDto,
  SavedFlagDto,
  SavedStateDto,
  SavedStateQueryDto,
  SavedSupplierPageDto,
  SavedTeaPageDto,
  SecurityOverviewDto,
  SupplierSlugParam,
  TeaSlugParams,
  UnreadCountDto,
} from './account.dto';

/** The verified application account behind this request. */
function owner(req: AuthRequest) {
  requireVerifiedIdentity(req.principal!.user);
  return AccountSecurityService.account(req.principal!);
}

@ApiTags('Own account')
@ApiCookieAuth('web-session')
@ApiBearerAuth()
@Controller('me')
export class AccountController {
  constructor(
    private readonly account: AccountService,
    private readonly security: AccountSecurityService,
    private readonly notifications: NotificationService,
    private readonly sessions: AuthSessions,
  ) {}

  @Get('overview')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: AccountOverviewDto })
  overview(@Req() req: AuthRequest) {
    return this.account.overview(owner(req).id);
  }

  @Get('saved/state')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: SavedStateDto })
  savedState(@Req() req: AuthRequest, @Query() query: SavedStateQueryDto) {
    return this.account.savedState(
      owner(req).id,
      query.suppliers?.split(',') ?? [],
      (query.teas?.split(',') ?? []).map((pair) => {
        const [company, tea] = pair.split('/') as [string, string];
        return { company, tea };
      }),
    );
  }

  @Get('saved/suppliers')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: SavedSupplierPageDto })
  savedSuppliers(@Req() req: AuthRequest, @Query() query: PageQueryDto) {
    return this.account.savedSuppliers(owner(req).id, query.page);
  }

  @Put('saved/suppliers/:company')
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: SavedFlagDto })
  saveSupplier(@Req() req: AuthRequest, @Param() params: SupplierSlugParam) {
    return this.account.saveSupplier(owner(req).id, params.company);
  }

  @Delete('saved/suppliers/:company')
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: SavedFlagDto })
  unsaveSupplier(@Req() req: AuthRequest, @Param() params: SupplierSlugParam) {
    return this.account.unsaveSupplier(owner(req).id, params.company);
  }

  @Get('saved/teas')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: SavedTeaPageDto })
  savedTeas(@Req() req: AuthRequest, @Query() query: PageQueryDto) {
    return this.account.savedTeas(owner(req).id, query.page);
  }

  @Put('saved/teas/:company/:tea')
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: SavedFlagDto })
  saveTea(@Req() req: AuthRequest, @Param() params: TeaSlugParams) {
    return this.account.saveTea(owner(req).id, params.company, params.tea);
  }

  @Delete('saved/teas/:company/:tea')
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: SavedFlagDto })
  unsaveTea(@Req() req: AuthRequest, @Param() params: TeaSlugParams) {
    return this.account.unsaveTea(owner(req).id, params.company, params.tea);
  }

  @Get('contact-activity')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    description:
      'Contact clicks made by this account. A click is not a message, enquiry or sale; destinations are never returned.',
  })
  @ApiOkResponse({ type: ContactActivityPageDto })
  activity(@Req() req: AuthRequest, @Query() query: PageQueryDto) {
    return this.account.contactActivity(owner(req).id, query.page);
  }

  @Get('notifications')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: NotificationPageDto })
  notificationList(@Req() req: AuthRequest, @Query() query: PageQueryDto) {
    return this.notifications.list(owner(req).id, query.page ?? 1);
  }

  @Get('notifications/unread-count')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: UnreadCountDto })
  unread(@Req() req: AuthRequest) {
    return this.notifications.unreadCount(owner(req).id);
  }

  @HttpCode(200)
  @Post('notifications/read-all')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: UnreadCountDto })
  readAll(@Req() req: AuthRequest) {
    return this.notifications.markAllRead(owner(req).id);
  }

  @HttpCode(200)
  @Post('notifications/:id/read')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: UnreadCountDto })
  read(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.notifications.markRead(owner(req).id, id);
  }

  @Get('notification-preferences')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: NotificationPreferencesDto })
  preferences(@Req() req: AuthRequest) {
    return this.notifications.preferences(owner(req).id);
  }

  @Put('notification-preferences')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: NotificationPreferencesDto })
  savePreferences(
    @Req() req: AuthRequest,
    @Body() body: NotificationPreferencesInputDto,
  ) {
    return this.notifications.savePreferences(owner(req).id, body);
  }

  @Get('security')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: SecurityOverviewDto })
  securityOverview(@Req() req: AuthRequest) {
    owner(req);
    return this.security.overview(req.principal!);
  }

  @HttpCode(200)
  @Post('security/password')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ActionResultDto })
  changePassword(@Req() req: AuthRequest, @Body() body: ChangePasswordDto) {
    owner(req);
    return this.security.changePassword(req.principal!, body);
  }

  @HttpCode(200)
  @Post('security/email/request')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ActionResultDto })
  requestEmail(@Req() req: AuthRequest, @Body() body: EmailChangeRequestDto) {
    owner(req);
    return this.security.requestEmailChange(req.principal!, body);
  }

  @HttpCode(200)
  @Post('security/email/cancel')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ActionResultDto })
  cancelEmail(@Req() req: AuthRequest) {
    owner(req);
    return this.security.cancelEmailChange(req.principal!);
  }

  @HttpCode(200)
  @Post('security/phone/request')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ActionResultDto })
  requestPhone(@Req() req: AuthRequest, @Body() body: PhoneChangeRequestDto) {
    owner(req);
    return this.security.requestPhoneChange(req.principal!, body);
  }

  @HttpCode(200)
  @Post('security/phone/verify')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ActionResultDto })
  verifyPhone(@Req() req: AuthRequest, @Body() body: PhoneChangeVerifyDto) {
    owner(req);
    return this.security.verifyPhoneChange(req.principal!, body);
  }

  @HttpCode(200)
  @Post('security/sessions/revoke-others')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ActionResultDto })
  revokeOthers(@Req() req: AuthRequest) {
    owner(req);
    return this.security.revokeOtherSessions(req.principal!);
  }

  @HttpCode(200)
  @Post('security/sessions/:id/revoke')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ActionResultDto })
  revoke(@Req() req: AuthRequest, @Param('id') id: string) {
    owner(req);
    // Unknown, malformed and other accounts' ids all answer SESSION_NOT_FOUND.
    return this.security.revokeSession(req.principal!, id.slice(0, 120));
  }

  @Get('deletion')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: DeletionStatusDto })
  deletionStatus(@Req() req: AuthRequest) {
    owner(req);
    return this.security.deletionStatus(req.principal!);
  }

  @HttpCode(200)
  @Post('deletion')
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ActionResultDto })
  async requestDeletion(
    @Req() req: AuthRequest,
    @Body() body: DeletionRequestDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    owner(req);
    const result = await this.security.requestDeletion(req.principal!, body);
    // Access has ended: drop this browser's session and cookie too.
    if (req.session) {
      await this.sessions.destroy(req);
      const config = authConfig();
      response.clearCookie(config.cookieName, {
        path: '/',
        httpOnly: true,
        secure: config.production,
        sameSite: 'lax',
      });
    }
    return result;
  }
}

/**
 * The link sent to a new sign-in address (S82). Public, because the new
 * inbox may be opened anywhere; still CSRF-checked like every POST. The
 * token travels in the body, never in a URL the server logs.
 */
@ApiTags('Authentication')
@Controller('auth/email-change')
export class EmailChangeLinkController {
  constructor(private readonly security: AccountSecurityService) {}

  @HttpCode(200)
  @Post('confirm-link')
  @PublicRoute()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ActionResultDto })
  confirm(@Body() body: EmailLinkDto) {
    return this.security.confirmEmailChange(body.token);
  }
}

@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [AccountController, EmailChangeLinkController],
  providers: [AccountService, AccountSecurityService, NotificationService],
  exports: [NotificationService],
})
export class AccountModule {}
