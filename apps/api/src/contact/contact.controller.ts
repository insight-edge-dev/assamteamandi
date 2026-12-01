import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Module,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCookieAuth,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { PublicRoute } from '../common/public-route';
import type { AuthRequest } from '../auth/auth.guards';
import { DatabaseModule } from '../database/database.module';
import { ActionResultDto } from '../auth/auth.dto';
import { ContactService } from './contact.service';
import {
  ContactIntentDto,
  ContactOptionsDto,
  ContactResolutionDto,
  CreateIntentDto,
} from './contact.dto';

@ApiTags('Supplier contact')
@Controller('companies')
class ContactOptionsController {
  constructor(private readonly contacts: ContactService) {}
  @Get(':companySlug/contact-options')
  @PublicRoute()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ContactOptionsDto })
  options(@Param('companySlug') slug: string) {
    return this.contacts.options(slug);
  }
}
@ApiTags('Supplier contact')
@ApiCookieAuth('web-session')
@ApiBearerAuth()
@Controller('contact')
@Throttle({ default: { limit: 30, ttl: 60000 } })
class ContactController {
  constructor(private readonly contacts: ContactService) {}
  @Post('intents')
  @HttpCode(200)
  @PublicRoute()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ContactIntentDto })
  create(@Req() req: AuthRequest, @Body() body: CreateIntentDto) {
    return this.contacts.create(req, body);
  }
  @Post('mobile-intents')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ContactIntentDto })
  createMobile(@Req() req: AuthRequest, @Body() body: CreateIntentDto) {
    return this.contacts.create(req, body, true);
  }
  @Get('intents/:id')
  @PublicRoute()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ContactIntentDto })
  get(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthRequest) {
    return this.contacts.get(id, req);
  }
  @Get('mobile-intents/:id')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ContactIntentDto })
  getMobile(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthRequest) {
    return this.contacts.get(id, req, true);
  }
  @Post('intents/:id/claim')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ContactIntentDto })
  claim(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthRequest) {
    return this.contacts.claim(id, req);
  }
  @Post('intents/:id/cancel')
  @HttpCode(200)
  @PublicRoute()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: ActionResultDto })
  cancel(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthRequest) {
    return this.contacts.cancel(id, req);
  }
  @Post('intents/:id/resolve')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @Header('Referrer-Policy', 'no-referrer')
  @ApiOkResponse({ type: ContactResolutionDto })
  resolve(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthRequest) {
    return this.contacts.resolve(id, req);
  }
  @Post('mobile-intents/:id/resolve')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @Header('Referrer-Policy', 'no-referrer')
  @ApiOkResponse({ type: ContactResolutionDto })
  resolveMobile(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: AuthRequest,
  ) {
    return this.contacts.resolve(id, req, true);
  }
}
@Module({
  imports: [DatabaseModule],
  controllers: [ContactOptionsController, ContactController],
  providers: [ContactService],
  exports: [ContactService],
})
export class ContactModule {}
