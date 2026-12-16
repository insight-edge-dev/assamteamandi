import {
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Res,
} from '@nestjs/common';
import { ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { DatabaseService } from '../database/database.module';
import { PublicRoute } from '../common/public-route';
import {
  publicMediaWhere,
  publicOrganizationWhere,
  publicProductWhere,
} from './public-policy';
import { MediaStorageRouter } from '../studio/media.storage';
import { servablePublicImage } from '../studio/image-metadata';
import { brochureRelease } from '../studio/brochure-policy';
import { PrivateEvidenceStore } from '../studio/private-evidence.store';

function publicImage(id: string, mimeType: string, bytes: Buffer): Buffer {
  const servable = servablePublicImage(id, mimeType, bytes);
  if (!servable) throw new NotFoundException();
  return servable;
}

@ApiTags('Public media')
@Controller('media')
@PublicRoute()
export class MediaController {
  constructor(
    private readonly database: DatabaseService,
    private readonly storage: MediaStorageRouter,
    private readonly scanner: PrivateEvidenceStore,
  ) {}

  @Get(':id')
  @ApiProduces('image/svg+xml', 'image/jpeg', 'image/png', 'application/pdf')
  @ApiOperation({
    operationId: 'getPublicMedia',
    description:
      'Approved supplier media only. Private or unpublished media returns 404.',
  })
  async media(
    @Param('id', new ParseUUIDPipe({ errorHttpStatusCode: 422 })) id: string,
    @Res() response: Response,
  ) {
    response.setHeader('Cache-Control', 'private, no-store');
    const where = () => ({
      id,
      AND: [
        publicMediaWhere(),
        { organization: publicOrganizationWhere() },
        {
          OR: [
            { organizationMedia: { some: {} } },
            { productMedia: { some: { product: publicProductWhere() } } },
          ],
        },
      ],
    });
    const asset = await this.database.client.mediaAsset.findFirst({
      where: where(),
      select: {
        storageKey: true,
        provider: true,
        mimeType: true,
        id: true,
        organizationId: true,
        category: true,
        providerAssetId: true,
        resourceType: true,
        deliveryType: true,
        sha256: true,
        byteSize: true,
        updatedAt: true,
        organization: { select: { publicName: true, isDemo: true } },
      },
    });
    if (!asset) throw new NotFoundException();
    if (
      asset.provider &&
      ['image/png', 'image/jpeg', 'application/pdf'].includes(asset.mimeType)
    ) {
      const bytes =
        asset.mimeType === 'application/pdf'
          ? (await this.storage.readVerified(asset)).bytes
          : publicImage(
              asset.id,
              asset.mimeType,
              await this.storage.read(
                asset.provider,
                asset.storageKey,
                asset.mimeType,
              ),
            );
      if (
        asset.mimeType === 'application/pdf' &&
        brochureRelease() === 'staging'
      )
        await this.scanner.requireSafeBrochure(bytes);
      if (
        !(await this.database.client.mediaAsset.count({
          where: {
            ...where(),
            updatedAt: asset.updatedAt,
            sha256: asset.sha256,
            storageKey: asset.storageKey,
          },
        }))
      )
        throw new NotFoundException();
      if (asset.mimeType !== 'application/pdf')
        response.setHeader(
          'Cache-Control',
          'public, max-age=0, must-revalidate',
        );
      response.setHeader('X-Content-Type-Options', 'nosniff');
      response.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      if (asset.mimeType === 'application/pdf') {
        response.setHeader(
          'Content-Disposition',
          'attachment; filename="brochure.pdf"',
        );
        response.setHeader(
          'Content-Security-Policy',
          "default-src 'none'; sandbox",
        );
      }
      response.type(asset.mimeType).send(bytes);
      return;
    }
    if (
      !asset.organization.isDemo ||
      asset.mimeType !== 'image/svg+xml' ||
      !asset.storageKey.startsWith('demo/')
    )
      throw new NotFoundException();
    const letters = asset.organization.publicName
      .split(' ')
      .slice(0, 2)
      .map((x) => x[0])
      .join('')
      .toUpperCase()
      .replace(/[^A-Z]/g, '');
    response.setHeader('Cache-Control', 'private, no-store');
    response.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    response
      .type('image/svg+xml')
      .send(
        `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240"><rect width="240" height="240" rx="8" fill="#E1EBDD"/><text x="120" y="144" text-anchor="middle" font-family="Arial,sans-serif" font-size="72" font-weight="600" fill="#183F35">${letters}</text></svg>`,
      );
  }
}
