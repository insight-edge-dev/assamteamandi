import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Module,
  Param,
  ParseUUIDPipe,
  ParseEnumPipe,
  ParseIntPipe,
  DefaultValuePipe,
  Post,
  Query,
  Req,
  StreamableFile,
} from '@nestjs/common';
import {
  ApiNoContentResponse,
  ApiOkResponse,
  ApiProduces,
  ApiProperty,
  ApiSecurity,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { DatabaseModule } from '../database/database.module';
import { LoginDto } from '../auth/auth.dto';
import { AdminRoute } from '../common/admin-route';
import { StudioModule } from '../studio/studio.controller';
import { ApplicationReviewService } from './application-review.service';
import { ChangeReviewService } from './change-review.service';
import { MediaReviewService } from './media-review.service';
import { ProductReviewService } from './product-review.service';
import { RateReviewService } from './rate-review.service';
import { RateTakedownDto } from './rate-review.dto';
import {
  RateReviewDetailDto,
  RateReviewQueryDto,
  RateReviewQueueDto,
} from './rate-review.dto';
import {
  VerificationDecisionDto,
  VerificationDetailDto,
  VerificationQueryDto,
  VerificationQueueDto,
} from '../verification/verification.dto';
import { VerificationService } from '../verification/verification.service';
import {
  ProductReviewDecisionDto,
  ProductReviewDetailDto,
  ProductReviewQueryDto,
  ProductReviewQueueDto,
} from './product-review.dto';
import {
  MediaQueueDto,
  MediaReviewDecisionDto,
  MediaReviewDetailDto,
  MediaReviewQueryDto,
} from './media-review.dto';
import {
  ChangeDecisionDto,
  ChangeDetailDto,
  ChangeKind,
  ChangeQueueDto,
} from './change-review.dto';
import { ApiProblem } from '../common/api-problem';
import {
  ApplicationDecisionDto,
  ApplicationDetailDto,
  ApplicationQueryDto,
  ApplicationQueueDto,
} from './application-review.dto';
import {
  AdminAuthService,
  adminDelivery,
  adminToken,
  auditAdminSession,
} from './admin-auth.service';
import { AdminBridgeGuard } from './admin-bridge.guard';
import { ReferenceRateAdminController } from './reference-rate.controller';
import { ReferenceRateService } from '../rates/reference-rate.service';
import { KnowledgeController } from './knowledge.controller';
import { KnowledgeService } from './knowledge.service';
import { CompanyLifecycleService } from './company-lifecycle.service';
import { AccountDeletionService } from './account-deletion.service';
import {
  AccountDeletionDecisionDto,
  AccountDeletionDetailDto,
  AccountDeletionPageDto,
  AccountDeletionQueryDto,
  AccountDeletionVersionDto,
} from './account-deletion.dto';
import { AuthModule } from '../auth/auth.module';
import {
  CompanyLifecycleDetailDto,
  CompanyLifecycleInputDto,
  CompanyLifecyclePageDto,
  CompanyLifecycleQueryDto,
} from './company-lifecycle.dto';

export class AdminIdentityDto {
  @ApiProperty()
  id!: string;
  @ApiProperty()
  fullName!: string;
  @ApiProperty()
  email!: string;
  @ApiProperty({ type: [String] })
  permissions!: string[];
}

class AdminAuthStatusDto {
  @ApiProperty()
  ready!: boolean;
}

class AdminSessionDto {
  @ApiProperty()
  accessToken!: string;
  @ApiProperty({ format: 'date-time' })
  expiresAt!: string;
}

@ApiTags('Administration')
@Controller('admin')
@AdminRoute(AdminBridgeGuard)
export class AdminController {
  constructor(
    private readonly auth: AdminAuthService,
    private readonly applications: ApplicationReviewService,
    private readonly changes: ChangeReviewService,
    private readonly media: MediaReviewService,
    private readonly products: ProductReviewService,
    private readonly rates: RateReviewService,
    private readonly verifications: VerificationService,
    private readonly lifecycle: CompanyLifecycleService,
    private readonly deletions: AccountDeletionService,
  ) {}

  @Get('account-deletions')
  @ApiSecurity({ 'admin-bridge': [], 'admin-session': [] })
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: AccountDeletionPageDto })
  async accountDeletions(
    @Req() request: Request,
    @Query() query: AccountDeletionQueryDto,
  ) {
    await this.auth.me(adminToken(request));
    return this.deletions.list(query);
  }

  @Get('account-deletions/:id')
  @ApiSecurity({ 'admin-bridge': [], 'admin-session': [] })
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: AccountDeletionDetailDto })
  async accountDeletion(
    @Req() request: Request,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const actor = await this.auth.me(adminToken(request));
    return this.deletions.detail(id, actor.id);
  }

  @Post('account-deletions/:id/assign')
  @HttpCode(204)
  @ApiSecurity({ 'admin-bridge': [], 'admin-session': [] })
  @Header('Cache-Control', 'private, no-store')
  @ApiNoContentResponse()
  async assignAccountDeletion(
    @Req() request: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: AccountDeletionVersionDto,
  ) {
    const actor = await this.auth.me(adminToken(request));
    await this.deletions.assign(id, actor.id, input.version);
    process.stdout.write(
      `${JSON.stringify({ event: 'admin_account_deletion', account_id: actor.id, deletion_request_id: id, action: 'assign', request_id: request.res?.getHeader('x-request-id') })}\n`,
    );
  }

  @Post('account-deletions/:id/decision')
  @HttpCode(204)
  @ApiSecurity({ 'admin-bridge': [], 'admin-session': [] })
  @Header('Cache-Control', 'private, no-store')
  @ApiNoContentResponse()
  async decideAccountDeletion(
    @Req() request: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: AccountDeletionDecisionDto,
  ) {
    const actor = await this.auth.me(adminToken(request));
    await this.deletions.decide(id, actor.id, input);
    process.stdout.write(
      `${JSON.stringify({ event: 'admin_account_deletion', account_id: actor.id, deletion_request_id: id, action: input.decision, request_id: request.res?.getHeader('x-request-id') })}\n`,
    );
  }

  @Get('auth/status')
  @ApiSecurity('admin-bridge')
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: AdminAuthStatusDto })
  status(): AdminAuthStatusDto {
    return { ready: this.auth.ready };
  }

  @Post('auth/login')
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @ApiSecurity('admin-bridge')
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: AdminSessionDto })
  async login(
    @Body() input: LoginDto,
    @Req() request: Request,
  ): Promise<AdminSessionDto> {
    try {
      const { accountId, ...session } = await this.auth.login(
        input.email,
        input.password,
      );
      auditAdminSession(request, 'admin_sign_in', 'success', accountId);
      return session;
    } catch (error) {
      auditAdminSession(request, 'admin_sign_in', 'denied');
      throw error;
    }
  }

  @Get('me')
  @ApiSecurity({ 'admin-bridge': [], 'admin-session': [] })
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: AdminIdentityDto })
  me(@Req() request: Request): Promise<AdminIdentityDto> {
    return this.auth.me(adminToken(request));
  }

  @Post('auth/logout')
  @HttpCode(204)
  @ApiSecurity({ 'admin-bridge': [], 'admin-session': [] })
  @Header('Cache-Control', 'private, no-store')
  @ApiNoContentResponse()
  async logout(@Req() request: Request) {
    try {
      await this.auth.logout(adminToken(request));
      auditAdminSession(request, 'admin_sign_out', 'success');
    } catch (error) {
      auditAdminSession(request, 'admin_sign_out', 'denied');
      throw error;
    }
  }

  @Get('applications')
  @ApiSecurity({ 'admin-bridge': [], 'admin-session': [] })
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: ApplicationQueueDto })
  async queue(@Req() request: Request, @Query() query: ApplicationQueryDto) {
    await this.auth.me(adminToken(request));
    return this.applications.queue(query);
  }

  @Get('applications/:id')
  @ApiSecurity({ 'admin-bridge': [], 'admin-session': [] })
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: ApplicationDetailDto })
  async application(
    @Req() request: Request,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.auth.me(adminToken(request));
    return this.applications.detail(id);
  }

  @Get('applications/:id/evidence/:evidenceId')
  @ApiSecurity({ 'admin-bridge': [], 'admin-session': [] })
  @Header('Cache-Control', 'private, no-store')
  @Header('Content-Security-Policy', "default-src 'none'; sandbox")
  @ApiProduces('application/octet-stream')
  @ApiOkResponse({ schema: { type: 'string', format: 'binary' } })
  async evidence(
    @Req() request: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('evidenceId', ParseUUIDPipe) evidenceId: string,
  ) {
    const actor = await this.auth.me(adminToken(request));
    const bytes = await this.applications.download(id, evidenceId);
    await this.auth.me(adminToken(request));
    process.stdout.write(
      `${JSON.stringify({ event: 'admin_evidence_download', account_id: actor.id, application_id: id, request_id: request.res?.getHeader('x-request-id') })}\n`,
    );
    return new StreamableFile(bytes, {
      disposition: 'attachment; filename="private-evidence"',
    });
  }

  @Post('applications/:id/decision')
  @HttpCode(204)
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @ApiSecurity({ 'admin-bridge': [], 'admin-session': [] })
  @Header('Cache-Control', 'private, no-store')
  @ApiNoContentResponse()
  async decide(
    @Req() request: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: ApplicationDecisionDto,
  ) {
    const actor = await this.auth.me(adminToken(request));
    await this.applications.decide(id, actor.id, input);
    process.stdout.write(
      `${JSON.stringify({ event: 'admin_application_decision', account_id: actor.id, application_id: id, status: input.decision, request_id: request.res?.getHeader('x-request-id') })}\n`,
    );
  }

  @Get('changes/:kind')
  @ApiSecurity({ 'admin-bridge': [], 'admin-session': [] })
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: ChangeQueueDto })
  async changeQueue(
    @Req() request: Request,
    @Param('kind', new ParseEnumPipe(ChangeKind)) kind: ChangeKind,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
  ) {
    await this.auth.me(adminToken(request));
    if (page < 1 || page > 10_000)
      throw new ApiProblem(
        'INVALID_PAGE',
        'Choose a page from 1 to 10000.',
        422,
      );
    return this.changes.queue(kind, page);
  }

  @Get('changes/:kind/:id')
  @ApiSecurity({ 'admin-bridge': [], 'admin-session': [] })
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: ChangeDetailDto })
  async changeDetail(
    @Req() request: Request,
    @Param('kind', new ParseEnumPipe(ChangeKind)) kind: ChangeKind,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.auth.me(adminToken(request));
    return this.changes.detail(kind, id);
  }

  @Get('changes/revisions/:id/evidence/:evidenceId')
  @ApiSecurity({ 'admin-bridge': [], 'admin-session': [] })
  @Header('Cache-Control', 'private, no-store')
  @Header('Content-Security-Policy', "default-src 'none'; sandbox")
  @ApiProduces('application/octet-stream')
  @ApiOkResponse({ schema: { type: 'string', format: 'binary' } })
  async revisionEvidence(
    @Req() request: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('evidenceId', ParseUUIDPipe) evidenceId: string,
  ) {
    const actor = await this.auth.me(adminToken(request));
    const bytes = await this.changes.download(id, evidenceId);
    await this.auth.me(adminToken(request));
    process.stdout.write(
      `${JSON.stringify({ event: 'admin_revision_evidence_download', account_id: actor.id, revision_id: id, request_id: request.res?.getHeader('x-request-id') })}\n`,
    );
    return new StreamableFile(bytes, {
      disposition: 'attachment; filename="private-evidence"',
    });
  }

  @Post('changes/:kind/:id/decision')
  @HttpCode(204)
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @ApiSecurity({ 'admin-bridge': [], 'admin-session': [] })
  @Header('Cache-Control', 'private, no-store')
  @ApiNoContentResponse()
  async decideChange(
    @Req() request: Request,
    @Param('kind', new ParseEnumPipe(ChangeKind)) kind: ChangeKind,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: ChangeDecisionDto,
  ) {
    const actor = await this.auth.me(adminToken(request));
    await this.changes.decide(kind, id, actor.id, input);
    process.stdout.write(
      `${JSON.stringify({ event: 'admin_company_change_decision', account_id: actor.id, change_kind: kind, change_id: id, status: input.decision, request_id: request.res?.getHeader('x-request-id') })}\n`,
    );
  }

  @Get('media-reviews')
  @ApiSecurity({ 'admin-bridge': [], 'admin-session': [] })
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: MediaQueueDto })
  async listMediaReviews(
    @Req() request: Request,
    @Query() query: MediaReviewQueryDto,
  ) {
    await this.auth.me(adminToken(request));
    return this.media.queue(query);
  }

  @Get('media-reviews/:id')
  @ApiSecurity({ 'admin-bridge': [], 'admin-session': [] })
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: MediaReviewDetailDto })
  async mediaReview(
    @Req() request: Request,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.auth.me(adminToken(request));
    return this.media.detail(id);
  }

  @Get('media-reviews/:id/content/:target')
  @ApiSecurity({ 'admin-bridge': [], 'admin-session': [] })
  @Header('Cache-Control', 'private, no-store')
  @Header('Content-Security-Policy', "default-src 'none'; sandbox")
  @Header('X-Content-Type-Options', 'nosniff')
  @ApiProduces('image/png', 'image/jpeg', 'application/pdf')
  @ApiOkResponse({ schema: { type: 'string', format: 'binary' } })
  async mediaReviewContent(
    @Req() request: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('target') target: string,
  ) {
    await this.auth.me(adminToken(request));
    if (target !== 'current' && target !== 'proposed')
      throw new ApiProblem('MEDIA_REVIEW_NOT_FOUND', 'Preview not found.', 404);
    const file = await this.media.content(id, target);
    await this.auth.me(adminToken(request));
    return new StreamableFile(file.bytes, {
      type: file.mimeType,
      ...(file.mimeType === 'application/pdf' && {
        disposition: 'attachment; filename="brochure.pdf"',
      }),
    });
  }

  @Post('media-reviews/:id/decision')
  @HttpCode(204)
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @ApiSecurity({ 'admin-bridge': [], 'admin-session': [] })
  @Header('Cache-Control', 'private, no-store')
  @ApiNoContentResponse()
  async decideMediaReview(
    @Req() request: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: MediaReviewDecisionDto,
  ) {
    const actor = await this.auth.me(adminToken(request));
    await this.media.decide(id, actor.id, input);
    process.stdout.write(
      `${JSON.stringify({ event: 'admin_media_review_decision', account_id: actor.id, review_id: id, status: input.decision, request_id: request.res?.getHeader('x-request-id') })}\n`,
    );
  }

  @Get('verifications')
  @ApiSecurity({ 'admin-bridge': [], 'admin-session': [] })
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: VerificationQueueDto })
  async verificationQueue(
    @Req() request: Request,
    @Query() query: VerificationQueryDto,
  ) {
    await this.auth.me(adminToken(request));
    return this.verifications.queue(query);
  }

  @Get('verifications/:id')
  @ApiSecurity({ 'admin-bridge': [], 'admin-session': [] })
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: VerificationDetailDto })
  async verificationDetail(
    @Req() request: Request,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.auth.me(adminToken(request));
    return this.verifications.detail(id);
  }

  @Get('verifications/:id/evidence/:evidenceId')
  @ApiSecurity({ 'admin-bridge': [], 'admin-session': [] })
  @Header('Cache-Control', 'private, no-store')
  @Header('Content-Security-Policy', "default-src 'none'; sandbox")
  @Header('X-Content-Type-Options', 'nosniff')
  @ApiProduces('application/octet-stream')
  @ApiOkResponse({ schema: { type: 'string', format: 'binary' } })
  async verificationEvidence(
    @Req() request: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('evidenceId', ParseUUIDPipe) evidenceId: string,
  ) {
    const actor = await this.auth.me(adminToken(request));
    const bytes = await this.verifications.download(id, evidenceId);
    await this.auth.me(adminToken(request));
    process.stdout.write(
      `${JSON.stringify({ event: 'admin_verification_evidence_download', account_id: actor.id, verification_id: id, request_id: request.res?.getHeader('x-request-id') })}\n`,
    );
    return new StreamableFile(bytes, {
      disposition: 'attachment; filename="private-evidence"',
    });
  }

  @Post('verifications/:id/decision')
  @HttpCode(204)
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @ApiSecurity({ 'admin-bridge': [], 'admin-session': [] })
  @Header('Cache-Control', 'private, no-store')
  @ApiNoContentResponse()
  async decideVerification(
    @Req() request: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: VerificationDecisionDto,
  ) {
    const actor = await this.auth.me(adminToken(request));
    await this.verifications.decide(id, actor.id, input);
    process.stdout.write(
      `${JSON.stringify({ event: 'admin_business_verification_decision', account_id: actor.id, verification_id: id, version: input.version, status: input.decision, request_id: request.res?.getHeader('x-request-id') })}\n`,
    );
  }

  @Get('product-reviews')
  @ApiSecurity({ 'admin-bridge': [], 'admin-session': [] })
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: ProductReviewQueueDto })
  async listProductReviews(
    @Req() request: Request,
    @Query() query: ProductReviewQueryDto,
  ) {
    await this.auth.me(adminToken(request));
    return this.products.queue(query);
  }

  @Get('product-reviews/:id')
  @ApiSecurity({ 'admin-bridge': [], 'admin-session': [] })
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: ProductReviewDetailDto })
  async productReview(
    @Req() request: Request,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.auth.me(adminToken(request));
    return this.products.detail(id);
  }

  @Post('product-reviews/:id/decision')
  @HttpCode(204)
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @ApiSecurity({ 'admin-bridge': [], 'admin-session': [] })
  @Header('Cache-Control', 'private, no-store')
  @ApiNoContentResponse()
  async decideProductReview(
    @Req() request: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: ProductReviewDecisionDto,
  ) {
    const actor = await this.auth.me(adminToken(request));
    await this.products.decide(id, actor.id, input);
    process.stdout.write(
      `${JSON.stringify({ event: 'admin_product_review_decision', account_id: actor.id, review_id: id, version: input.version, status: input.decision, request_id: request.res?.getHeader('x-request-id') })}\n`,
    );
  }

  @Get('companies')
  @ApiSecurity({ 'admin-bridge': [], 'admin-session': [] })
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: CompanyLifecyclePageDto })
  async companies(
    @Req() request: Request,
    @Query() query: CompanyLifecycleQueryDto,
  ) {
    await this.auth.me(adminToken(request));
    return this.lifecycle.list(query);
  }

  @Get('companies/:id')
  @ApiSecurity({ 'admin-bridge': [], 'admin-session': [] })
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: CompanyLifecycleDetailDto })
  async company(
    @Req() request: Request,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.auth.me(adminToken(request));
    return this.lifecycle.detail(id);
  }

  @Post('companies/:id/suspend')
  @HttpCode(204)
  @ApiSecurity({ 'admin-bridge': [], 'admin-session': [] })
  @Header('Cache-Control', 'private, no-store')
  @ApiNoContentResponse()
  async suspendCompany(
    @Req() request: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: CompanyLifecycleInputDto,
  ) {
    return this.companyTransition(request, id, 'suspend', input);
  }

  @Post('companies/:id/reactivate')
  @HttpCode(204)
  @ApiSecurity({ 'admin-bridge': [], 'admin-session': [] })
  @Header('Cache-Control', 'private, no-store')
  @ApiNoContentResponse()
  async reactivateCompany(
    @Req() request: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: CompanyLifecycleInputDto,
  ) {
    return this.companyTransition(request, id, 'reactivate', input);
  }

  private async companyTransition(
    request: Request,
    id: string,
    action: 'suspend' | 'reactivate',
    input: CompanyLifecycleInputDto,
  ) {
    const actor = await this.auth.me(adminToken(request));
    await this.lifecycle.transition(id, actor.id, action, input);
    process.stdout.write(
      `${JSON.stringify({ event: 'admin_company_lifecycle', account_id: actor.id, organization_id: id, action, request_id: request.res?.getHeader('x-request-id') })}\n`,
    );
  }

  @Get('rate-reviews')
  @ApiSecurity({ 'admin-bridge': [], 'admin-session': [] })
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: RateReviewQueueDto })
  async listRateReviews(
    @Req() request: Request,
    @Query() query: RateReviewQueryDto,
  ) {
    await this.auth.me(adminToken(request));
    return this.rates.queue(query);
  }

  @Get('rate-reviews/:id')
  @ApiSecurity({ 'admin-bridge': [], 'admin-session': [] })
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: RateReviewDetailDto })
  async rateReview(
    @Req() request: Request,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.auth.me(adminToken(request));
    return this.rates.detail(id);
  }

  @Post('rate-reviews/:id/decision')
  @HttpCode(204)
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @ApiSecurity({ 'admin-bridge': [], 'admin-session': [] })
  @Header('Cache-Control', 'private, no-store')
  @ApiNoContentResponse()
  async decideRateReview(
    @Req() request: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: ProductReviewDecisionDto,
  ) {
    const actor = await this.auth.me(adminToken(request));
    await this.rates.decide(id, actor.id, input);
    process.stdout.write(
      `${JSON.stringify({ event: 'admin_rate_review_decision', account_id: actor.id, review_id: id, version: input.version, status: input.decision, request_id: request.res?.getHeader('x-request-id') })}\n`,
    );
  }

  @Post('rate-reviews/rates/:id/takedown')
  @HttpCode(204)
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @ApiSecurity({ 'admin-bridge': [], 'admin-session': [] })
  @Header('Cache-Control', 'private, no-store')
  @ApiNoContentResponse({
    description:
      'Published supplier quote removed from public view (archived) with an audited reason.',
  })
  async takedownRate(
    @Req() request: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: RateTakedownDto,
  ) {
    const actor = await this.auth.me(adminToken(request));
    const { organizationId } = await this.rates.takedown(
      id,
      actor.id,
      input.reason,
    );
    process.stdout.write(
      `${JSON.stringify({ event: 'admin_rate_takedown', account_id: actor.id, rate_id: id, organization_id: organizationId, request_id: request.res?.getHeader('x-request-id') })}\n`,
    );
  }
}

@Module({
  imports: [DatabaseModule, StudioModule, AuthModule],
  controllers: [
    AdminController,
    KnowledgeController,
    ReferenceRateAdminController,
  ],
  providers: [
    AdminBridgeGuard,
    AdminAuthService,
    adminDelivery,
    ApplicationReviewService,
    ChangeReviewService,
    MediaReviewService,
    ProductReviewService,
    RateReviewService,
    KnowledgeService,
    CompanyLifecycleService,
    AccountDeletionService,
    ReferenceRateService,
  ],
})
export class AdminModule {}
