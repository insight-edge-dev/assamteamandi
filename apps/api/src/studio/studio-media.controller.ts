import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import type { AuthRequest } from '../auth/auth.guards';
import { StudioMediaDto, StudioMediaOrderDto } from './studio-media.dto';
import { StudioMediaService } from './studio-media.service';
import type { MediaUploadFile } from './media.validation';

@ApiTags('Manufacturer media')
@ApiBearerAuth()
@ApiCookieAuth('web-session')
@Controller('studio/organizations/:id/media')
export class StudioMediaController {
  constructor(private readonly media: StudioMediaService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: [StudioMediaDto] })
  list(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.media.list(req.principal!, id);
  }

  @Post()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 6 },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['category', 'altText', 'license', 'file'],
      properties: {
        category: {
          type: 'string',
          enum: ['LOGO', 'COVER', 'GALLERY', 'PRODUCT', 'BROCHURE'],
        },
        productId: { type: 'string', format: 'uuid' },
        replaceAssetId: { type: 'string', format: 'uuid' },
        altText: { type: 'string' },
        license: { type: 'string' },
        file: { type: 'string', format: 'binary' },
      },
    },
  })
  @Header('Cache-Control', 'no-store')
  @ApiCreatedResponse({ type: StudioMediaDto })
  upload(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body()
    fields: {
      category?: string;
      productId?: string;
      replaceAssetId?: string;
      altText?: string;
      license?: string;
    },
    @UploadedFile() file: MediaUploadFile | undefined,
  ) {
    return this.media.upload(req.principal!, id, fields, file);
  }

  @Get(':assetId/content')
  @ApiProduces('image/jpeg', 'image/png', 'application/pdf')
  @Header('Cache-Control', 'private, no-store')
  async content(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('assetId', ParseUUIDPipe) assetId: string,
    @Res() response: Response,
  ) {
    const media = await this.media.content(req.principal!, id, assetId);
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; sandbox",
    );
    if (media.mimeType === 'application/pdf')
      response.setHeader(
        'Content-Disposition',
        'attachment; filename="brochure.pdf"',
      );
    response.type(media.mimeType).send(media.bytes);
  }

  @Delete(':assetId')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: StudioMediaDto })
  remove(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('assetId', ParseUUIDPipe) assetId: string,
  ) {
    return this.media.remove(req.principal!, id, assetId);
  }

  @Post(':assetId/submit')
  @Header('Cache-Control', 'private, no-store')
  @ApiCreatedResponse({ type: StudioMediaDto })
  submit(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('assetId', ParseUUIDPipe) assetId: string,
  ) {
    return this.media.submit(req.principal!, id, assetId);
  }

  @Patch(':assetId/order')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: StudioMediaDto })
  order(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('assetId', ParseUUIDPipe) assetId: string,
    @Body() input: StudioMediaOrderDto,
  ) {
    return this.media.order(req.principal!, id, assetId, input);
  }
}
