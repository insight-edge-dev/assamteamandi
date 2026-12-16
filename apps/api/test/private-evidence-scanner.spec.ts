import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import {
  CloudinaryMediaStorage,
  privateEvidencePrefix,
  stagingEvidencePrefix,
} from '../src/studio/cloudinary-media.storage';
import {
  eicarTestSample,
  evidenceScanVerdict,
  maxEvidenceBytes,
  PrivateEvidenceStore,
} from '../src/studio/private-evidence.store';

describe('private evidence scanner boundaries', () => {
  const original = process.env;
  beforeEach(() => {
    process.env = { ...original, DEPLOYMENT_ENV: 'test' };
    delete process.env.PRIVATE_EVIDENCE_CLAMSCAN_PATH;
    delete process.env.PRIVATE_EVIDENCE_STORAGE_PROVIDER;
  });
  afterEach(() => {
    process.env = original;
  });

  it('requires a ClamScan stdin verdict and matching process status', () => {
    expect(evidenceScanVerdict(0, 'stdin: OK\r\n')).toBe('ACCEPTED');
    expect(evidenceScanVerdict(1, 'stdin: Win.Test.EICAR_HDB-1 FOUND\n')).toBe(
      'REJECTED',
    );
    expect(evidenceScanVerdict(0, '')).toBe('PENDING');
    expect(evidenceScanVerdict(2, 'stdin: OK\n')).toBe('PENDING');
  });

  it('fails closed when there is no configured executable', async () => {
    const scanner = new PrivateEvidenceStore(new CloudinaryMediaStorage());
    await expect(scanner.reviewAvailable()).resolves.toBe(false);
    await expect(scanner.scan(Buffer.from('synthetic bytes'))).resolves.toBe(
      'PENDING',
    );
  });

  it('rejects empty or over-limit input before consulting the scanner', async () => {
    const scanner = new PrivateEvidenceStore(new CloudinaryMediaStorage());
    await expect(scanner.scan(Buffer.alloc(0))).resolves.toBe('REJECTED');
    await expect(
      scanner.scan(Buffer.alloc(maxEvidenceBytes + 1)),
    ).resolves.toBe('REJECTED');
  });

  it('fails closed for staging brochures when ClamScan cannot actually run', async () => {
    Object.assign(process.env, {
      DEPLOYMENT_ENV: 'staging',
      STAGING_BROCHURES: 'enabled',
      CLOUDINARY_CLOUD_NAME: 'fixture-cloud',
      CLOUDINARY_API_KEY: '1234567890',
      CLOUDINARY_API_SECRET: 'synthetic-test-only-secret',
      PRIVATE_EVIDENCE_CLAMSCAN_PATH: join(
        dirname(process.execPath),
        'nonexistent-clamscan',
      ),
      PRIVATE_EVIDENCE_CLAMAV_DATABASE_DIR: dirname(process.execPath),
    });
    const scanner = new PrivateEvidenceStore(new CloudinaryMediaStorage());
    const pdf = Buffer.from('%PDF-1.4\nSynthetic fixture\n%%EOF');
    await expect(scanner.requireSafeBrochure(pdf)).rejects.toMatchObject({
      code: 'MEDIA_SCAN_UNAVAILABLE',
    });
    process.env.PRIVATE_EVIDENCE_CLAMSCAN_PATH = process.execPath;
    await expect(scanner.requireSafeBrochure(pdf)).rejects.toMatchObject({
      code: 'MEDIA_SCAN_UNAVAILABLE',
    });
  });

  it('keeps Cloudinary evidence encrypted, scoped to its record and gated on accepted scans', async () => {
    process.env.PRIVATE_EVIDENCE_STORAGE_PROVIDER = 'cloudinary';
    process.env.AUTH_SESSION_SECRET =
      'test-only-secret-with-at-least-32-characters';
    process.env.AUTH_TOKEN_ENCRYPTION_KEY = Buffer.alloc(32, 14).toString(
      'base64',
    );
    const cloud = new CloudinaryMediaStorage();
    const put = jest.spyOn(cloud, 'putPrivateEvidence').mockResolvedValue();
    const read = jest.spyOn(cloud, 'readPrivateEvidence');
    const scanner = new PrivateEvidenceStore(cloud);
    const organizationId = '11111111-1111-4111-8111-111111111111';
    const id = '22222222-2222-4222-8222-222222222222';
    const bytes = Buffer.from('synthetic evidence fixture');
    await expect(
      scanner.put(organizationId, id, bytes, 'PENDING'),
    ).rejects.toMatchObject({ code: 'EVIDENCE_NOT_READY' });
    await expect(
      scanner.put(organizationId, id, bytes, 'REJECTED'),
    ).rejects.toMatchObject({ code: 'EVIDENCE_UNSAFE' });
    expect(put).not.toHaveBeenCalled();
    const storageKey = await scanner.put(organizationId, id, bytes, 'ACCEPTED');
    expect(storageKey).toBe(
      `${privateEvidencePrefix}${organizationId}/${id}.enc`,
    );
    const sealed = Buffer.from(put.mock.calls[0]![1]);
    expect(sealed).toHaveLength(bytes.length + 28);
    expect(sealed.includes(bytes)).toBe(false);
    const asset = {
      id,
      organizationId,
      storageKey,
      byteSize: bytes.length,
      sha256: createHash('sha256').update(bytes).digest('hex'),
    };
    await expect(
      scanner.read({ ...asset, organizationId: id }),
    ).rejects.toMatchObject({ code: 'EVIDENCE_UNAVAILABLE' });
    expect(read).not.toHaveBeenCalled();
    read.mockResolvedValue(sealed);
    await expect(scanner.read(asset)).resolves.toEqual(bytes);
    expect(read).toHaveBeenCalledWith(storageKey, sealed.length);
    const tampered = Buffer.from(sealed);
    tampered[0] = tampered[0]! ^ 1;
    read.mockResolvedValue(tampered);
    await expect(scanner.read(asset)).rejects.toMatchObject({
      code: 'EVIDENCE_UNAVAILABLE',
    });
    process.env.DEPLOYMENT_ENV = 'staging';
    await expect(
      scanner.put(organizationId, id, bytes, 'ACCEPTED'),
    ).rejects.toMatchObject({ code: 'EVIDENCE_STORAGE_UNAVAILABLE' });
    await expect(scanner.read(asset)).rejects.toMatchObject({
      code: 'EVIDENCE_UNAVAILABLE',
    });
    expect(put).toHaveBeenCalledTimes(1);
  });

  it('requires explicit staging settings, uses a distinct key and keeps production closed', async () => {
    const sessionKey = Buffer.alloc(32, 10).toString('base64');
    const evidenceKey = Buffer.alloc(32, 20).toString('base64');
    Object.assign(process.env, {
      DEPLOYMENT_ENV: 'staging',
      PRIVATE_EVIDENCE_STAGING_ENABLED: 'true',
      PRIVATE_EVIDENCE_STORAGE_PROVIDER: 'cloudinary',
      AUTH_TOKEN_ENCRYPTION_KEY: sessionKey,
      PRIVATE_EVIDENCE_ENCRYPTION_KEY: sessionKey,
      // A real executable that cannot run ClamScan. Readiness must require a successful scan.
      PRIVATE_EVIDENCE_CLAMSCAN_PATH: process.execPath,
      PRIVATE_EVIDENCE_CLAMAV_DATABASE_DIR: dirname(process.execPath),
    });
    const cloud = new CloudinaryMediaStorage();
    jest.spyOn(cloud, 'configured').mockReturnValue(true);
    const put = jest.spyOn(cloud, 'putPrivateEvidence').mockResolvedValue();
    const read = jest.spyOn(cloud, 'readPrivateEvidence');
    const store = new PrivateEvidenceStore(cloud);
    const organizationId = '11111111-1111-4111-8111-111111111111';
    const id = '22222222-2222-4222-8222-222222222222';
    const bytes = Buffer.from('isolated synthetic evidence');
    await expect(
      store.put(organizationId, id, bytes, 'ACCEPTED'),
    ).rejects.toMatchObject({ code: 'EVIDENCE_STORAGE_UNAVAILABLE' });
    process.env.PRIVATE_EVIDENCE_ENCRYPTION_KEY = evidenceKey;
    await expect(store.reviewAvailable('evidence')).resolves.toBe(false);
    await expect(store.scan(bytes, 'evidence')).resolves.toBe('PENDING');
    await expect(store.scan(bytes)).resolves.toBe('PENDING');
    await expect(
      store.put(organizationId, id, bytes, 'PENDING'),
    ).rejects.toMatchObject({ code: 'EVIDENCE_NOT_READY' });
    const storageKey = await store.put(organizationId, id, bytes, 'ACCEPTED');
    expect(storageKey).toBe(
      `${stagingEvidencePrefix}${organizationId}/${id}.enc`,
    );
    const sealed = Buffer.from(put.mock.calls[0]![1]);
    read.mockResolvedValue(sealed);
    const asset = {
      id,
      organizationId,
      storageKey,
      byteSize: bytes.length,
      sha256: createHash('sha256').update(bytes).digest('hex'),
    };
    await expect(store.read(asset)).resolves.toEqual(bytes);
    await expect(
      store.read({
        ...asset,
        storageKey: `${privateEvidencePrefix}${organizationId}/${id}.enc`,
      }),
    ).rejects.toMatchObject({ code: 'EVIDENCE_UNAVAILABLE' });
    process.env.DEPLOYMENT_ENV = 'production';
    await expect(store.read(asset)).rejects.toMatchObject({
      code: 'EVIDENCE_UNAVAILABLE',
    });
    await expect(
      store.put(organizationId, id, bytes, 'ACCEPTED'),
    ).rejects.toMatchObject({ code: 'EVIDENCE_STORAGE_UNAVAILABLE' });
    expect(put).toHaveBeenCalledTimes(1);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('never treats a scanner that cannot detect the EICAR test sample as ready', async () => {
    Object.assign(process.env, {
      DEPLOYMENT_ENV: 'staging',
      PRIVATE_EVIDENCE_STAGING_ENABLED: 'true',
      PRIVATE_EVIDENCE_STORAGE_PROVIDER: 'cloudinary',
      AUTH_TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 10).toString('base64'),
      PRIVATE_EVIDENCE_ENCRYPTION_KEY: Buffer.alloc(32, 20).toString('base64'),
      PRIVATE_EVIDENCE_CLAMSCAN_PATH: process.execPath,
      PRIVATE_EVIDENCE_CLAMAV_DATABASE_DIR: dirname(process.execPath),
    });
    const sample = eicarTestSample.toString('latin1');
    expect(sample).toHaveLength(68);
    expect(sample.startsWith('X5O!P%@AP[4')).toBe(true);
    expect(sample.endsWith('EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*')).toBe(
      true,
    );
    const ready = async (verdict: (bytes: Buffer) => string) => {
      const cloud = new CloudinaryMediaStorage();
      jest.spyOn(cloud, 'configured').mockReturnValue(true);
      const store = new PrivateEvidenceStore(cloud);
      const scans: Buffer[] = [];
      jest
        .spyOn(
          store as unknown as { runScan: () => Promise<string> },
          'runScan',
        )
        .mockImplementation(async (...args: unknown[]) => {
          const bytes = args[1] as Buffer;
          scans.push(bytes);
          return verdict(bytes);
        });
      return {
        available: await store.reviewAvailable('evidence'),
        // An upload's verdict, from the same scanner.
        upload: await store.scan(Buffer.from('synthetic upload'), 'evidence'),
        scans,
      };
    };
    // A stub that answers "OK" to everything.
    const stub = await ready(() => 'ACCEPTED');
    expect(stub.available).toBe(false);
    // Its "clean" verdict on an upload is not trusted: the file stays pending.
    expect(stub.upload).toBe('PENDING');
    expect(stub.scans).toContainEqual(eicarTestSample);
    // A broken engine that reports everything.
    expect((await ready(() => 'REJECTED')).available).toBe(false);
    // A real engine: benign accepted, EICAR reported.
    expect(
      (
        await ready((bytes) =>
          bytes.equals(eicarTestSample) ? 'REJECTED' : 'ACCEPTED',
        )
      ).available,
    ).toBe(true);
    const real = await ready((bytes) =>
      bytes.equals(eicarTestSample) ? 'REJECTED' : 'ACCEPTED',
    );
    expect(real.upload).toBe('ACCEPTED');
  });
});
