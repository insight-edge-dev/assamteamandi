import { Injectable } from '@nestjs/common';
import { v2 as cloudinary } from 'cloudinary';
import type { MediaPut, MediaStorage, StoredMedia } from './media.storage';
import { ApiProblem } from '../common/api-problem';
import {
  cloudinaryCredentialsConfigured,
  stagingBrochureKey,
  stagingBrochurePrefix,
} from './brochure-policy';

export const privateEvidencePrefix = 'assam-tea-mandi/private-evidence/';
export const stagingEvidencePrefix = `${privateEvidencePrefix}staging/`;
const privateEvidenceKey =
  /^assam-tea-mandi\/private-evidence\/(?:staging\/)?[0-9a-f-]{36}\/[0-9a-f-]{36}\.enc$/;
const maxMediaBytes = 10 * 1024 * 1024;

export function cloudinaryMediaKey({
  organizationId,
  assetId,
  category,
  productId,
  mimeType,
  stagingBrochureDigest,
}: Omit<MediaPut, 'bytes'>) {
  if (stagingBrochureDigest)
    return stagingBrochureKey(organizationId, assetId, stagingBrochureDigest);
  const folder =
    category === 'PRODUCT'
      ? `assam-tea-mandi/products/${organizationId}/${productId}`
      : `assam-tea-mandi/companies/${organizationId}/${{ LOGO: 'logos', COVER: 'covers', GALLERY: 'galleries', BROCHURE: 'brochures' }[category]}`;
  return `${folder}/${assetId}${mimeType === 'application/pdf' ? '.pdf' : ''}`;
}

/** Production adapter: authenticated originals and derivatives; no direct upload signature or URL is returned to clients. */
@Injectable()
export class CloudinaryMediaStorage implements MediaStorage {
  configured() {
    return cloudinaryCredentialsConfigured();
  }

  private configure() {
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME ?? '';
    const apiKey = process.env.CLOUDINARY_API_KEY ?? '';
    const apiSecret = process.env.CLOUDINARY_API_SECRET ?? '';
    if (!this.configured())
      throw new ApiProblem(
        'MEDIA_STORAGE_UNAVAILABLE',
        'Cloudinary media storage is not configured.',
        503,
      );
    cloudinary.config({
      cloud_name: cloudName,
      api_key: apiKey,
      api_secret: apiSecret,
      secure: true,
    });
    return cloudName;
  }

  async put(input: MediaPut): Promise<StoredMedia> {
    return this.putAuthenticated(
      cloudinaryMediaKey(input),
      input.mimeType === 'application/pdf' ? 'raw' : 'image',
      input.bytes,
    );
  }

  private async putAuthenticated(
    expectedKey: string,
    resourceType: 'raw' | 'image',
    bytes: Buffer,
  ): Promise<StoredMedia> {
    this.configure();
    const separator = expectedKey.lastIndexOf('/');
    const folder = expectedKey.slice(0, separator);
    const publicId = expectedKey.slice(separator + 1);
    const result = await new Promise<{
      public_id: string;
      asset_id?: string;
      resource_type: string;
      type: string;
    }>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder,
          public_id: publicId,
          resource_type: resourceType,
          type: 'authenticated',
          overwrite: false,
          unique_filename: false,
          use_filename: false,
          invalidate: false,
        },
        (error, uploaded) => {
          if (error || !uploaded)
            reject(
              new ApiProblem(
                'MEDIA_STORAGE_UNAVAILABLE',
                'Media upload failed.',
                503,
              ),
            );
          else resolve(uploaded);
        },
      );
      stream.end(bytes);
    });
    if (
      result.public_id !== expectedKey ||
      result.resource_type !== resourceType ||
      result.type !== 'authenticated' ||
      !result.asset_id
    ) {
      if (
        result.public_id === expectedKey &&
        ['authenticated', 'upload'].includes(result.type)
      )
        await cloudinary.uploader.destroy(result.public_id, {
          resource_type: resourceType,
          type: result.type as 'authenticated' | 'upload',
          invalidate: true,
        });
      throw new ApiProblem(
        'MEDIA_STORAGE_UNAVAILABLE',
        'Media provider returned an unsafe asset.',
        503,
      );
    }
    return {
      key: result.public_id,
      providerAssetId: result.asset_id,
      resourceType,
      deliveryType: 'authenticated',
    };
  }

  async read(key: string, mimeType: string): Promise<Buffer> {
    if (mimeType === 'application/pdf' && key.startsWith(stagingBrochurePrefix))
      return this.readAuthenticatedRaw(key, maxMediaBytes);
    const cloudName = this.configure();
    if (
      !key.startsWith('assam-tea-mandi/') ||
      key.startsWith(privateEvidencePrefix)
    )
      throw new ApiProblem('MEDIA_NOT_FOUND', 'Media not found.', 404);
    const url = cloudinary.url(key, {
      resource_type: mimeType === 'application/pdf' ? 'raw' : 'image',
      type: 'authenticated',
      secure: true,
      sign_url: true,
    });
    const parsed = new URL(url);
    if (
      parsed.protocol !== 'https:' ||
      parsed.hostname !== 'res.cloudinary.com' ||
      !parsed.pathname.startsWith(`/${cloudName}/`)
    )
      throw new ApiProblem(
        'MEDIA_STORAGE_UNAVAILABLE',
        'Media provider URL was rejected.',
        503,
      );
    return this.readBytes(url, maxMediaBytes);
  }

  private async readBytes(url: string, maxBytes: number) {
    const response = await fetch(url, {
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok)
      throw new ApiProblem('MEDIA_NOT_FOUND', 'Media not found.', 404);
    const length = Number(response.headers.get('content-length'));
    if (length > maxBytes) {
      await response.body?.cancel();
      throw new ApiProblem(
        'MEDIA_STORAGE_UNAVAILABLE',
        'Media response is too large.',
        503,
      );
    }
    const reader = response.body?.getReader();
    if (!reader)
      throw new ApiProblem(
        'MEDIA_STORAGE_UNAVAILABLE',
        'Media response is unavailable.',
        503,
      );
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        throw new ApiProblem(
          'MEDIA_STORAGE_UNAVAILABLE',
          'Media response is too large.',
          503,
        );
      }
      chunks.push(part.value);
    }
    return Buffer.concat(chunks, size);
  }

  async remove(key: string, mimeType: string): Promise<void> {
    this.configure();
    if (
      !key.startsWith('assam-tea-mandi/') ||
      key.startsWith(privateEvidencePrefix)
    )
      throw new ApiProblem('MEDIA_NOT_FOUND', 'Media not found.', 404);
    await this.removeAuthenticated(
      key,
      mimeType === 'application/pdf' ? 'raw' : 'image',
    );
  }

  private async removeAuthenticated(
    key: string,
    resourceType: 'raw' | 'image',
  ) {
    const result = await cloudinary.uploader.destroy(key, {
      resource_type: resourceType,
      type: 'authenticated',
      invalidate: true,
    });
    if (!['ok', 'not found'].includes(result.result))
      throw new ApiProblem(
        'MEDIA_STORAGE_UNAVAILABLE',
        'Media cleanup failed.',
        503,
      );
  }

  private assertEvidenceKey(key: string) {
    if (!privateEvidenceKey.test(key))
      throw new ApiProblem('MEDIA_NOT_FOUND', 'Private asset not found.', 404);
  }

  async putPrivateEvidence(key: string, sealed: Buffer) {
    this.assertEvidenceKey(key);
    await this.putAuthenticated(key, 'raw', sealed);
  }

  async readPrivateEvidence(key: string, maxBytes: number) {
    this.assertEvidenceKey(key);
    return this.readAuthenticatedRaw(key, maxBytes);
  }

  private async readAuthenticatedRaw(key: string, maxBytes: number) {
    const cloudName = this.configure();
    const url = cloudinary.utils.private_download_url(key, '', {
      resource_type: 'raw',
      type: 'authenticated',
      expires_at: Math.floor(Date.now() / 1000) + 60,
    });
    const parsed = new URL(url);
    if (
      parsed.origin !== 'https://api.cloudinary.com' ||
      parsed.pathname !== `/v1_1/${cloudName}/raw/download`
    )
      throw new ApiProblem(
        'MEDIA_STORAGE_UNAVAILABLE',
        'Private asset delivery was rejected.',
        503,
      );
    return this.readBytes(url, maxBytes);
  }

  async removePrivateEvidence(key: string) {
    this.assertEvidenceKey(key);
    this.configure();
    await this.removeAuthenticated(key, 'raw');
  }
}
