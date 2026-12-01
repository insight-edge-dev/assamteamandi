import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  ParseEnumPipe,
  ParseIntPipe,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiOkResponse,
  ApiParam,
  ApiSecurity,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { AdminRoute } from '../common/admin-route';
import { AdminAuthService, adminToken } from './admin-auth.service';
import { AdminBridgeGuard } from './admin-bridge.guard';
import {
  KnowledgeCreateDto,
  KnowledgeDecisionDto,
  KnowledgeDetailDto,
  KnowledgeEditDto,
  KnowledgeIdDto,
  KnowledgeListDto,
  KnowledgeQueryDto,
  KnowledgeTermDto,
  KnowledgeTermEditDto,
  KnowledgeTermInputDto,
  KnowledgeTermKind,
  KnowledgeVersionDto,
} from './knowledge.dto';
import { KnowledgeService } from './knowledge.service';

@ApiTags('Administration')
@ApiSecurity({ 'admin-bridge': [], 'admin-session': [] })
@AdminRoute(AdminBridgeGuard)
@Controller('admin/knowledge')
export class KnowledgeController {
  constructor(
    private readonly auth: AdminAuthService,
    private readonly knowledge: KnowledgeService,
  ) {}

  private async actor(request: Request) {
    return (await this.auth.me(adminToken(request))).id;
  }

  @Get('articles')
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: KnowledgeListDto })
  async list(@Req() req: Request, @Query() query: KnowledgeQueryDto) {
    await this.actor(req);
    return this.knowledge.list(query);
  }

  @Get('articles/:id')
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: KnowledgeDetailDto })
  async detail(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string) {
    return this.knowledge.detail(id, await this.actor(req));
  }

  @Get('articles/:id/revisions/:version')
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: KnowledgeDetailDto })
  async revision(
    @Req() req: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('version', ParseIntPipe) version: number,
  ) {
    return this.knowledge.detail(id, await this.actor(req), version);
  }

  @Post('articles')
  @Header('Cache-Control', 'private, no-store')
  @ApiCreatedResponse({ type: KnowledgeIdDto })
  async create(@Req() req: Request, @Body() input: KnowledgeCreateDto) {
    return this.knowledge.create(await this.actor(req), input);
  }

  @Post('articles/:id/edit')
  @Header('Cache-Control', 'private, no-store')
  @HttpCode(200)
  @ApiOkResponse({ type: KnowledgeIdDto })
  async edit(
    @Req() req: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: KnowledgeEditDto,
  ) {
    return this.knowledge.edit(id, await this.actor(req), input);
  }

  @Post('articles/:id/submit')
  @Header('Cache-Control', 'private, no-store')
  @HttpCode(200)
  @ApiOkResponse({ type: KnowledgeIdDto })
  async submit(
    @Req() req: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: KnowledgeVersionDto,
  ) {
    return this.transition(req, id, input, 'submit');
  }

  @Post('articles/:id/decision')
  @Header('Cache-Control', 'private, no-store')
  @HttpCode(200)
  @ApiOkResponse({ type: KnowledgeIdDto })
  async decide(
    @Req() req: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: KnowledgeDecisionDto,
  ) {
    return this.transition(req, id, input, input.decision, input.reason);
  }

  @Post('articles/:id/archive')
  @Header('Cache-Control', 'private, no-store')
  @HttpCode(200)
  @ApiOkResponse({ type: KnowledgeIdDto })
  async archive(
    @Req() req: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: KnowledgeVersionDto,
  ) {
    return this.transition(req, id, input, 'archive');
  }

  @Get('taxonomy/:kind')
  @Header('Cache-Control', 'private, no-store')
  @ApiParam({ name: 'kind', enum: KnowledgeTermKind })
  @ApiOkResponse({ type: [KnowledgeTermDto] })
  async terms(
    @Req() req: Request,
    @Param('kind', new ParseEnumPipe(KnowledgeTermKind))
    kind: KnowledgeTermKind,
  ) {
    await this.actor(req);
    return this.knowledge.terms(kind);
  }

  @Post('taxonomy/:kind')
  @Header('Cache-Control', 'private, no-store')
  @ApiParam({ name: 'kind', enum: KnowledgeTermKind })
  @ApiCreatedResponse({ type: KnowledgeTermDto })
  async createTerm(
    @Req() req: Request,
    @Param('kind', new ParseEnumPipe(KnowledgeTermKind))
    kind: KnowledgeTermKind,
    @Body() input: KnowledgeTermInputDto,
  ) {
    return this.knowledge.createTerm(await this.actor(req), kind, input);
  }

  @Post('taxonomy/:kind/:id/edit')
  @Header('Cache-Control', 'private, no-store')
  @ApiParam({ name: 'kind', enum: KnowledgeTermKind })
  @HttpCode(200)
  @ApiOkResponse({ type: KnowledgeTermDto })
  async editTerm(
    @Req() req: Request,
    @Param('kind', new ParseEnumPipe(KnowledgeTermKind))
    kind: KnowledgeTermKind,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: KnowledgeTermEditDto,
  ) {
    return this.knowledge.editTerm(await this.actor(req), kind, id, input);
  }

  private async transition(
    req: Request,
    id: string,
    input: KnowledgeVersionDto,
    action: 'submit' | 'archive' | KnowledgeDecisionDto['decision'],
    reason?: string,
  ) {
    const actor = await this.actor(req);
    const result = await this.knowledge.transition(
      id,
      actor,
      input,
      action,
      reason,
    );
    process.stdout.write(
      `${JSON.stringify({ event: 'admin_knowledge_transition', account_id: actor, article_id: id, version: input.version, action, request_id: req.res?.getHeader('x-request-id') })}\n`,
    );
    return result;
  }
}
