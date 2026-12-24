import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Module,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Req,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import {
  ApiBearerAuth,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiBody,
  ApiConsumes,
  ApiOkResponse,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { DatabaseModule } from '../database/database.module';
import type { AuthRequest } from '../auth/auth.guards';
import {
  CreateOrganizationDraftDto,
  OrganizationDraftDto,
  StudioTeaDto,
  StudioTeaInputDto,
  StudioContactDto,
  StudioContactInputDto,
  StudioContactAvailabilityDto,
  StudioClassificationsDto,
  SaveOrganizationRevisionDto,
  OrganizationRevisionDto,
  OrganizationRevisionResponseDto,
  StudioEvidenceDto,
  StudioSubmissionDto,
  UpdateOrganizationDraftDto,
} from './studio.dto';
import { StudioService } from './studio.service';
import {
  StudioEvidenceService,
  type EvidenceUpload,
} from './studio-evidence.service';
import { PrivateEvidenceStore } from './private-evidence.store';
import { LocalMediaStorage, MediaStorageRouter } from './media.storage';
import { CloudinaryMediaStorage } from './cloudinary-media.storage';
import { StudioMediaService } from './studio-media.service';
import { StudioMediaController } from './studio-media.controller';
import { StudioProductService } from './studio-product.service';
import { StudioRateController } from './studio-rate.controller';
import { StudioRateService } from './studio-rate.service';
import {
  StudioVerificationDto,
  VerificationSubmitDto,
} from '../verification/verification.dto';
import { VerificationService } from '../verification/verification.service';
@ApiTags('Manufacturer Studio')
@ApiBearerAuth()
@ApiCookieAuth('web-session')
@Controller('studio/organizations')
class StudioController {
  constructor(
    private readonly studio: StudioService,
    private readonly evidence: StudioEvidenceService,
    private readonly product: StudioProductService,
    private readonly verification: VerificationService,
  ) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: [OrganizationDraftDto] })
  list(@Req() req: AuthRequest) {
    return this.studio.list(req.principal!);
  }
  @Post()
  @Header('Cache-Control', 'no-store')
  @ApiCreatedResponse({ type: OrganizationDraftDto })
  create(@Req() req: AuthRequest, @Body() body: CreateOrganizationDraftDto) {
    return this.studio.create(req.principal!, body);
  }
  @Get(':id')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: OrganizationDraftDto })
  detail(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.studio.detail(req.principal!, id);
  }
  @Patch(':id')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: OrganizationDraftDto })
  update(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateOrganizationDraftDto,
  ) {
    return this.studio.update(req.principal!, id, body);
  }
  @Get(':id/verification')
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: StudioVerificationDto })
  verificationStatus(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.verification.status(req.principal!, id);
  }

  @Post(':id/verification')
  @Header('Cache-Control', 'private, no-store')
  @ApiCreatedResponse({ type: StudioVerificationDto })
  submitVerification(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: VerificationSubmitDto,
  ) {
    return this.verification.submit(req.principal!, id, input.evidenceIds);
  }

  @Get(':id/products')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: [StudioTeaDto] })
  products(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.product.list(req.principal!, id);
  }
  @Post(':id/products')
  @Header('Cache-Control', 'no-store')
  @ApiCreatedResponse({ type: StudioTeaDto })
  createProduct(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: StudioTeaInputDto,
  ) {
    return this.product.create(req.principal!, id, body);
  }
  @Patch(':id/products/:productId')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: StudioTeaDto })
  updateProduct(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() body: StudioTeaInputDto,
  ) {
    return this.product.update(req.principal!, id, productId, body);
  }
  @Post(':id/products/:productId/submit')
  @Header('Cache-Control', 'no-store')
  @ApiCreatedResponse({ type: StudioTeaDto })
  submitProduct(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('productId', ParseUUIDPipe) productId: string,
  ) {
    return this.product.submit(req.principal!, id, productId);
  }
  @Delete(':id/products/:productId')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: StudioTeaDto })
  archiveProduct(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('productId', ParseUUIDPipe) productId: string,
  ) {
    return this.product.archive(req.principal!, id, productId);
  }
  @Get(':id/contacts')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: [StudioContactDto] })
  contacts(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.studio.listContacts(req.principal!, id);
  }
  @Put(':id/contacts/:kind')
  @Header('Cache-Control', 'no-store')
  @ApiParam({ name: 'kind', enum: ['WHATSAPP', 'PHONE', 'EMAIL', 'WEBSITE'] })
  @ApiOkResponse({ type: StudioContactDto })
  saveContact(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('kind') kind: string,
    @Body() body: StudioContactInputDto,
  ) {
    return this.studio.saveContact(req.principal!, id, kind, body);
  }
  @Put(':id/contacts/:kind/availability')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @Header('Cache-Control', 'no-store')
  @ApiParam({ name: 'kind', enum: ['WHATSAPP', 'PHONE', 'EMAIL', 'WEBSITE'] })
  @ApiOkResponse({ type: StudioContactDto })
  contactAvailability(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('kind') kind: string,
    @Body() body: StudioContactAvailabilityDto,
  ) {
    return this.studio.setContactAvailability(
      req.principal!,
      id,
      kind,
      body.enabled,
    );
  }
  @Get(':id/classifications')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: StudioClassificationsDto })
  classifications(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.studio.classifications(req.principal!, id);
  }
  @Put(':id/classifications')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: StudioClassificationsDto })
  saveClassifications(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: StudioClassificationsDto,
  ) {
    return this.studio.saveClassifications(req.principal!, id, body);
  }
  @Get(':id/revision')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: OrganizationRevisionResponseDto })
  revision(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.studio.revision(req.principal!, id);
  }
  @Put(':id/revision')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: OrganizationRevisionDto })
  saveRevision(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: SaveOrganizationRevisionDto,
  ) {
    return this.studio.saveRevision(req.principal!, id, body);
  }

  @Get(':id/evidence')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: [StudioEvidenceDto] })
  evidenceList(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.evidence.list(req.principal!, id);
  }
  @Post(':id/evidence')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 10 * 1024 * 1024, files: 1 },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['kind', 'file'],
      properties: {
        kind: {
          type: 'string',
          enum: ['BUSINESS_IDENTITY', 'REPRESENTATIVE_AUTHORITY'],
        },
        file: { type: 'string', format: 'binary' },
      },
    },
  })
  @Header('Cache-Control', 'no-store')
  @ApiCreatedResponse({ type: StudioEvidenceDto })
  evidenceUpload(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body('kind') kind: string,
    @UploadedFile() file: EvidenceUpload | undefined,
  ) {
    return this.evidence.upload(req.principal!, id, kind, file);
  }
  @Post(':id/submit')
  @Header('Cache-Control', 'no-store')
  @ApiCreatedResponse({ type: StudioSubmissionDto })
  submit(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.evidence.submit(req.principal!, id);
  }
}
@Module({
  imports: [DatabaseModule],
  controllers: [StudioController, StudioMediaController, StudioRateController],
  providers: [
    StudioService,
    StudioEvidenceService,
    PrivateEvidenceStore,
    LocalMediaStorage,
    CloudinaryMediaStorage,
    MediaStorageRouter,
    StudioMediaService,
    StudioProductService,
    StudioRateService,
    VerificationService,
  ],
  exports: [PrivateEvidenceStore, MediaStorageRouter, VerificationService],
})
export class StudioModule {}
