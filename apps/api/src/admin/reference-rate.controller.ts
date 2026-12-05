import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiOkResponse,
  ApiSecurity,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { AdminRoute } from '../common/admin-route';
import {
  AdminReferenceQueryDto,
  ReferenceImportDto,
  ReferenceImportPublishDto,
  ReferenceImportPublishResultDto,
  ReferenceImportResultDto,
  ReferenceRateDetailDto,
  ReferenceRateEditDto,
  ReferenceRateIdDto,
  ReferenceRateInputDto,
  ReferenceRateListDto,
  ReferenceRateOptionsDto,
  ReferenceRateTransitionDto,
} from '../rates/reference-rate.dto';
import { ReferenceRateService } from '../rates/reference-rate.service';
import { AdminAuthService, adminToken } from './admin-auth.service';
import { AdminBridgeGuard } from './admin-bridge.guard';

type Action = 'publish' | 'unpublish' | 'archive' | 'restore';

/**
 * Administrator management of external wholesale reference prices. Every
 * route re-verifies the explicit administrator grant; every write is
 * validated in the service and recorded in the append-only event table.
 */
@ApiTags('Administration')
@ApiSecurity({ 'admin-bridge': [], 'admin-session': [] })
@AdminRoute(AdminBridgeGuard)
@Controller('admin/reference-rates')
export class ReferenceRateAdminController {
  constructor(
    private readonly auth: AdminAuthService,
    private readonly rates: ReferenceRateService,
  ) {}

  private async actor(request: Request) {
    return (await this.auth.me(adminToken(request))).id;
  }

  private log(
    request: Request,
    actor: string,
    event: string,
    detail: Record<string, unknown>,
  ) {
    process.stdout.write(
      `${JSON.stringify({ event, account_id: actor, ...detail, request_id: request.res?.getHeader('x-request-id') })}\n`,
    );
  }

  @Get()
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: ReferenceRateListDto })
  async list(@Req() req: Request, @Query() query: AdminReferenceQueryDto) {
    await this.actor(req);
    return this.rates.list(query);
  }

  @Get('options')
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: ReferenceRateOptionsDto })
  async options(@Req() req: Request) {
    await this.actor(req);
    return this.rates.options();
  }

  @Get(':id')
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: ReferenceRateDetailDto })
  async detail(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string) {
    await this.actor(req);
    return this.rates.detail(id);
  }

  @Post()
  @Throttle({ default: { ttl: 60_000, limit: 60 } })
  @Header('Cache-Control', 'private, no-store')
  @ApiCreatedResponse({ type: ReferenceRateIdDto })
  async create(@Req() req: Request, @Body() input: ReferenceRateInputDto) {
    const actor = await this.actor(req);
    const result = await this.rates.create(actor, input);
    this.log(req, actor, 'admin_reference_rate_created', {
      rate_id: result.id,
    });
    return result;
  }

  @Post(':id/edit')
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 60 } })
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: ReferenceRateIdDto })
  async edit(
    @Req() req: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: ReferenceRateEditDto,
  ) {
    const actor = await this.actor(req);
    const result = await this.rates.edit(id, actor, input);
    this.log(req, actor, 'admin_reference_rate_updated', { rate_id: id });
    return result;
  }

  @Post(':id/publish')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: ReferenceRateIdDto })
  publish(
    @Req() req: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: ReferenceRateTransitionDto,
  ) {
    return this.move(req, id, input, 'publish');
  }

  @Post(':id/unpublish')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: ReferenceRateIdDto })
  unpublish(
    @Req() req: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: ReferenceRateTransitionDto,
  ) {
    return this.move(req, id, input, 'unpublish');
  }

  @Post(':id/archive')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: ReferenceRateIdDto })
  archive(
    @Req() req: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: ReferenceRateTransitionDto,
  ) {
    return this.move(req, id, input, 'archive');
  }

  @Post(':id/restore')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: ReferenceRateIdDto })
  restore(
    @Req() req: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: ReferenceRateTransitionDto,
  ) {
    return this.move(req, id, input, 'restore');
  }

  @Post('imports')
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: ReferenceImportResultDto })
  async import(@Req() req: Request, @Body() input: ReferenceImportDto) {
    const actor = await this.actor(req);
    const result = await this.rates.import(actor, input);
    if (result.committed)
      this.log(req, actor, 'admin_reference_rate_import', {
        import_id: result.importId,
        created: result.newCount,
        skipped: result.duplicateCount,
      });
    return result;
  }

  @Post('imports/:id/publish')
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: ReferenceImportPublishResultDto })
  async publishImport(
    @Req() req: Request,
    @Param('id', ParseUUIDPipe) id: string,
    // Validated confirmation flag; the body carries no other data.
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    @Body() _input: ReferenceImportPublishDto,
  ) {
    const actor = await this.actor(req);
    const result = await this.rates.publishImport(id, actor);
    this.log(req, actor, 'admin_reference_import_published', {
      import_id: id,
      published: result.published,
    });
    return result;
  }

  private async move(
    req: Request,
    id: string,
    input: ReferenceRateTransitionDto,
    action: Action,
  ) {
    const actor = await this.actor(req);
    const result = await this.rates.transition(
      id,
      actor,
      input.lockVersion,
      action,
    );
    this.log(req, actor, 'admin_reference_rate_transition', {
      rate_id: id,
      action,
    });
    return result;
  }
}
