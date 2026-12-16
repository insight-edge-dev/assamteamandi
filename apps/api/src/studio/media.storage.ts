import { Injectable } from '@nestjs/common';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { mkdir, open, unlink, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { authConfig } from '../auth/auth.config';
import { ApiProblem } from '../common/api-problem';
import {
  CloudinaryMediaStorage,
  cloudinaryMediaKey,
} from './cloudinary-media.storage';
import { inspectMedia } from './media.validation';
import type { MediaAsset } from '../generated/prisma/client';
import { brochureRelease } from './brochure-policy';

export type StoredMedia = {
  key: string;
  providerAssetId: string;
  resourceType: 'image' | 'raw';
  deliveryType: 'authenticated';
};

export type MediaPut = {
  organizationId: string;
  assetId: string;
  category: 'LOGO' | 'COVER' | 'GALLERY' | 'PRODUCT' | 'BROCHURE';
  productId?: string;
  bytes: Buffer;
  mimeType: string;
  stagingBrochureDigest?: string;
};

export interface MediaStorage {
  put(input: MediaPut): Promise<StoredMedia>;
  read(key: string, mimeType: string): Promise<Buffer>;
  remove(key: string, mimeType: string): Promise<void>;
}

/** Local-only encrypted adapter. Nothing under this directory is served statically. */
@Injectable()
export class LocalMediaStorage implements MediaStorage {
  private root() {
    if (
      !['development', 'test'].includes(
        process.env.DEPLOYMENT_ENV ?? process.env.NODE_ENV ?? '',
      )
    )
      throw new ApiProblem(
        'MEDIA_STORAGE_UNAVAILABLE',
        'Local media storage is unavailable in this environment.',
        503,
      );
    return resolve(process.env.PRIVATE_MEDIA_DIR ?? 'uploads/private-media');
  }

  private path(key: string) {
    if (!/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.enc$/.test(key))
      throw new ApiProblem('MEDIA_NOT_FOUND', 'Media not found.', 404);
    return resolve(this.root(), key);
  }

  private secret() {
    const key = authConfig().encryptionKey;
    if (key.length !== 32)
      throw new ApiProblem(
        'MEDIA_STORAGE_UNAVAILABLE',
        'Media storage encryption is not configured.',
        503,
      );
    return key;
  }

  async put(input: MediaPut): Promise<StoredMedia> {
    const { organizationId, assetId, bytes, mimeType } = input;
    const key = `${organizationId}/${assetId}.enc`;
    const destination = this.path(key);
    const nonce = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.secret(), nonce);
    cipher.setAAD(Buffer.from(`media:${key}`));
    const contents = Buffer.concat([
      nonce,
      cipher.update(bytes),
      cipher.final(),
      cipher.getAuthTag(),
    ]);
    await mkdir(dirname(destination), { recursive: true, mode: 0o700 });
    await writeFile(destination, contents, { flag: 'wx', mode: 0o600 });
    return {
      key,
      providerAssetId: key,
      resourceType: mimeType === 'application/pdf' ? 'raw' : 'image',
      deliveryType: 'authenticated' as const,
    };
  }

  async read(key: string) {
    const file = await open(this.path(key), 'r');
    let contents: Buffer;
    try {
      const metadata = await file.stat();
      if (
        !metadata.isFile() ||
        metadata.size < 29 ||
        metadata.size > 10 * 1048576 + 28
      )
        throw new ApiProblem('MEDIA_NOT_FOUND', 'Media not found.', 404);
      contents = Buffer.alloc(metadata.size);
      if (
        (await file.read(contents, 0, contents.length, 0)).bytesRead !==
        contents.length
      )
        throw new ApiProblem(
          'MEDIA_STORAGE_UNAVAILABLE',
          'Media response is incomplete.',
          503,
        );
    } finally {
      await file.close();
    }
    if (contents.length < 29)
      throw new ApiProblem('MEDIA_NOT_FOUND', 'Media not found.', 404);
    const nonce = contents.subarray(0, 12);
    const tag = contents.subarray(contents.length - 16);
    const decipher = createDecipheriv('aes-256-gcm', this.secret(), nonce);
    decipher.setAAD(Buffer.from(`media:${key}`));
    decipher.setAuthTag(tag);
    return Buffer.concat([
      decipher.update(contents.subarray(12, -16)),
      decipher.final(),
    ]);
  }

  async remove(key: string) {
    try {
      await unlink(this.path(key));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  }
}

@Injectable()
export class MediaStorageRouter {
  constructor(
    private readonly local: LocalMediaStorage,
    private readonly cloudinary: CloudinaryMediaStorage,
  ) {}

  private current() {
    const environment =
      process.env.DEPLOYMENT_ENV ?? process.env.NODE_ENV ?? '';
    if (environment === 'development' || environment === 'test')
      return { provider: 'LOCAL' as const, store: this.local };
    return { provider: 'CLOUDINARY' as const, store: this.cloudinary };
  }

  async put(input: MediaPut) {
    const selected = this.current();
    return {
      provider: selected.provider,
      ...(await selected.store.put(input)),
    };
  }

  read(provider: 'LOCAL' | 'CLOUDINARY', key: string, mimeType: string) {
    return (provider === 'LOCAL' ? this.local : this.cloudinary).read(
      key,
      mimeType,
    );
  }

  async readVerified(
    asset: Pick<
      MediaAsset,
      | 'id'
      | 'organizationId'
      | 'category'
      | 'provider'
      | 'providerAssetId'
      | 'storageKey'
      | 'resourceType'
      | 'deliveryType'
      | 'sha256'
      | 'byteSize'
      | 'mimeType'
    >,
    productId?: string,
  ) {
    const unavailable = () =>
      new ApiProblem(
        'MEDIA_STORAGE_UNAVAILABLE',
        'The stored media could not be verified.',
        503,
      );
    const { id: assetId, organizationId, provider, category, mimeType } = asset;
    const pdf = mimeType === 'application/pdf';
    const release = pdf ? brochureRelease() : null;
    if (
      !provider ||
      !category ||
      !asset.providerAssetId ||
      !asset.sha256 ||
      (pdf &&
        (!release || (release === 'staging' && provider !== 'CLOUDINARY'))) ||
      asset.deliveryType !== 'authenticated' ||
      (category === 'PRODUCT') !== Boolean(productId) ||
      asset.resourceType !== (mimeType === 'application/pdf' ? 'raw' : 'image')
    )
      throw unavailable();
    const expected =
      provider === 'LOCAL'
        ? `${organizationId}/${assetId}.enc`
        : cloudinaryMediaKey({
            organizationId,
            assetId,
            category,
            productId,
            mimeType,
            ...(release === 'staging' && {
              stagingBrochureDigest: asset.sha256,
            }),
          });
    if (
      asset.storageKey !== expected ||
      (provider === 'LOCAL' && asset.providerAssetId !== expected)
    )
      throw unavailable();
    let bytes: Buffer;
    try {
      bytes = await this.read(provider, expected, mimeType);
    } catch {
      throw unavailable();
    }
    if (bytes.length !== asset.byteSize) throw unavailable();
    const normalized = inspectMedia(
      {
        buffer: bytes,
        size: bytes.length,
        mimetype: mimeType,
        originalname: 'review-file',
      },
      category,
      { sanitize: false },
    );
    if (normalized.sha256 !== asset.sha256) throw unavailable();
    return { bytes, mimeType: normalized.mimeType };
  }

  remove(provider: 'LOCAL' | 'CLOUDINARY', key: string, mimeType: string) {
    return (provider === 'LOCAL' ? this.local : this.cloudinary).remove(
      key,
      mimeType,
    );
  }
}
