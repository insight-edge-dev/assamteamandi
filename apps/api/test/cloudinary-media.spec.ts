import { Writable } from 'node:stream';
import { v2 as cloudinary } from 'cloudinary';
import { CloudinaryMediaStorage } from '../src/studio/cloudinary-media.storage';

describe('Cloudinary authenticated media adapter (SDK mocked; no provider calls)', () => {
  const original = { ...process.env };
  afterEach(() => {
    jest.restoreAllMocks();
    for (const key of Object.keys(process.env))
      if (!(key in original)) delete process.env[key];
    Object.assign(process.env, original);
  });

  it('fails closed without server-side credentials', async () => {
    delete process.env.CLOUDINARY_CLOUD_NAME;
    delete process.env.CLOUDINARY_API_KEY;
    delete process.env.CLOUDINARY_API_SECRET;
    await expect(
      new CloudinaryMediaStorage().put({
        organizationId: '11111111-1111-4111-8111-111111111111',
        assetId: '22222222-2222-4222-8222-222222222222',
        category: 'LOGO',
        bytes: Buffer.from('fixture'),
        mimeType: 'image/png',
      }),
    ).rejects.toMatchObject({ code: 'MEDIA_STORAGE_UNAVAILABLE' });
  });

  it('uses an authenticated, non-overwriting namespace and accepts only a matching provider result', async () => {
    process.env.CLOUDINARY_CLOUD_NAME = 'fixture-cloud';
    process.env.CLOUDINARY_API_KEY = '1234567890';
    process.env.CLOUDINARY_API_SECRET = 'synthetic-test-only-secret';
    const organizationId = '11111111-1111-4111-8111-111111111111';
    const assetId = '22222222-2222-4222-8222-222222222222';
    let options: Record<string, unknown> | undefined;
    const upload = jest
      .spyOn(cloudinary.uploader, 'upload_stream')
      .mockImplementation((...args: unknown[]) => {
        options = args[0] as Record<string, unknown>;
        const callback = args[1] as (error: undefined, result: unknown) => void;
        const stream = new Writable({
          write(_chunk, _encoding, done) {
            done();
          },
          final(done) {
            callback(undefined, {
              public_id: `assam-tea-mandi/companies/${organizationId}/logos/${assetId}`,
              asset_id: 'cloudinary-immutable-id',
              resource_type: 'image',
              type: 'authenticated',
            });
            done();
          },
        });
        return stream as ReturnType<typeof cloudinary.uploader.upload_stream>;
      });
    const saved = await new CloudinaryMediaStorage().put({
      organizationId,
      assetId,
      category: 'LOGO',
      bytes: Buffer.from('synthetic image bytes'),
      mimeType: 'image/png',
    });
    expect(upload).toHaveBeenCalledTimes(1);
    expect(options).toMatchObject({
      folder: `assam-tea-mandi/companies/${organizationId}/logos`,
      public_id: assetId,
      resource_type: 'image',
      type: 'authenticated',
      overwrite: false,
    });
    expect(saved).toMatchObject({
      key: `assam-tea-mandi/companies/${organizationId}/logos/${assetId}`,
      providerAssetId: 'cloudinary-immutable-id',
      deliveryType: 'authenticated',
    });
  });

  it('fetches authenticated media only through a signed Cloudinary URL and uses authenticated deletion', async () => {
    process.env.CLOUDINARY_CLOUD_NAME = 'fixture-cloud';
    process.env.CLOUDINARY_API_KEY = '1234567890';
    process.env.CLOUDINARY_API_SECRET = 'synthetic-test-only-secret';
    const key =
      'assam-tea-mandi/companies/11111111-1111-4111-8111-111111111111/logos/22222222-2222-4222-8222-222222222222';
    const signed = jest
      .spyOn(cloudinary, 'url')
      .mockReturnValue(
        `https://res.cloudinary.com/fixture-cloud/image/authenticated/s--fixture--/${key}`,
      );
    const fetcher = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(new Response(Buffer.from('synthetic preview')));
    const destroyed = jest
      .spyOn(cloudinary.uploader, 'destroy')
      .mockResolvedValue({ result: 'ok' });
    const adapter = new CloudinaryMediaStorage();
    expect(await adapter.read(key, 'image/png')).toEqual(
      Buffer.from('synthetic preview'),
    );
    expect(signed).toHaveBeenCalledWith(
      key,
      expect.objectContaining({
        type: 'authenticated',
        secure: true,
        sign_url: true,
      }),
    );
    expect(fetcher).toHaveBeenCalledTimes(1);
    await adapter.remove(key, 'image/png');
    expect(destroyed).toHaveBeenCalledWith(
      key,
      expect.objectContaining({ type: 'authenticated', invalidate: true }),
    );
    signed.mockReturnValue('https://untrusted.example.invalid/media');
    await expect(adapter.read(key, 'image/png')).rejects.toMatchObject({
      code: 'MEDIA_STORAGE_UNAVAILABLE',
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('streams an expiring private download only from the expected authenticated API endpoint', async () => {
    process.env.CLOUDINARY_CLOUD_NAME = 'fixture-cloud';
    process.env.CLOUDINARY_API_KEY = '1234567890';
    process.env.CLOUDINARY_API_SECRET = 'synthetic-test-only-secret';
    const key =
      'assam-tea-mandi/private-evidence/11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222.enc';
    const signer = jest
      .spyOn(cloudinary.utils, 'private_download_url')
      .mockReturnValue(
        'https://api.cloudinary.com/v1_1/fixture-cloud/raw/download?signature=fixture',
      );
    const fetcher = jest
      .spyOn(global, 'fetch')
      .mockImplementation(async () => new Response(Buffer.from('sealed')));
    const adapter = new CloudinaryMediaStorage();
    await expect(adapter.readPrivateEvidence(key, 6)).resolves.toEqual(
      Buffer.from('sealed'),
    );
    expect(signer).toHaveBeenCalledWith(
      key,
      '',
      expect.objectContaining({ resource_type: 'raw', type: 'authenticated' }),
    );
    const expiresAt = signer.mock.calls[0]?.[2].expires_at;
    const now = Math.floor(Date.now() / 1000);
    expect(expiresAt).toBeGreaterThan(now);
    expect(expiresAt).toBeLessThanOrEqual(now + 60);
    expect(fetcher).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ redirect: 'error', cache: 'no-store' }),
    );
    await expect(adapter.readPrivateEvidence(key, 5)).rejects.toMatchObject({
      code: 'MEDIA_STORAGE_UNAVAILABLE',
    });
    await expect(adapter.read(key, 'application/pdf')).rejects.toMatchObject({
      code: 'MEDIA_NOT_FOUND',
    });
    signer.mockReturnValue('https://res.cloudinary.com/fixture-cloud/media');
    await expect(adapter.readPrivateEvidence(key, 6)).rejects.toMatchObject({
      code: 'MEDIA_STORAGE_UNAVAILABLE',
    });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('uses the private raw endpoint for staged brochures and denies provider authentication failures', async () => {
    process.env.CLOUDINARY_CLOUD_NAME = 'fixture-cloud';
    process.env.CLOUDINARY_API_KEY = '1234567890';
    process.env.CLOUDINARY_API_SECRET = 'synthetic-test-only-secret';
    const key = `assam-tea-mandi/staging-brochures/11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222-${'a'.repeat(64)}.pdf`;
    const signed = jest
      .spyOn(cloudinary.utils, 'private_download_url')
      .mockReturnValue(
        'https://api.cloudinary.com/v1_1/fixture-cloud/raw/download?signature=fixture',
      );
    const fetcher = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(new Response(null, { status: 401 }));
    await expect(
      new CloudinaryMediaStorage().read(key, 'application/pdf'),
    ).rejects.toMatchObject({
      code: 'MEDIA_NOT_FOUND',
    });
    expect(signed).toHaveBeenCalledWith(
      key,
      '',
      expect.objectContaining({
        type: 'authenticated',
        resource_type: 'raw',
        expires_at: expect.any(Number),
      }),
    );
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
