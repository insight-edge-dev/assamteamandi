import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { crc32, deflateSync } from 'node:zlib';
import { v2 as cloudinary } from 'cloudinary';
import {
  CloudinaryMediaStorage,
  cloudinaryMediaKey,
} from '../src/studio/cloudinary-media.storage';
import type { MediaPut } from '../src/studio/media.storage';

function fixturePdf() {
  const stream = 'BT /F1 12 Tf 16 64 Td (Synthetic storage checkpoint) Tj ET\n';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 220 150] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}endstream`,
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((object, index) => {
    const offset = pdf.length;
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  return Buffer.from(
    pdf +
      `xref\n0 6\n0000000000 65535 f \n${offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Root 1 0 R /Size 6 >>\nstartxref\n${pdf.length}\n%%EOF\n`,
  );
}

function fixturePng() {
  const chunk = (type: string, bytes: Buffer) => {
    const data = Buffer.concat([Buffer.from(type), bytes]);
    const result = Buffer.alloc(data.length + 8);
    result.writeUInt32BE(bytes.length);
    data.copy(result, 4);
    result.writeUInt32BE(crc32(data), result.length - 4);
    return result;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(4, 0);
  header.writeUInt32BE(4, 4);
  header[8] = 8;
  header[9] = 2;
  const pixels = Buffer.from(
    Array.from({ length: 52 }, (_, index) =>
      index % 13 ? (index * 15) % 256 : 0,
    ),
  );
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(pixels)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function sanitizedError(error: unknown) {
  const candidates = [error, (error as { error?: unknown } | undefined)?.error];
  for (const candidate of candidates) {
    if (!candidate || typeof candidate !== 'object') continue;
    const { http_code, code, name } = candidate as {
      http_code?: number;
      code?: string;
      name?: string;
    };
    if (http_code) return `HTTP ${http_code}`;
    if (code && /^(?:E[A-Z0-9_]+|UND_ERR_[A-Z_]+|MEDIA_[A-Z_]+)$/.test(code))
      return code;
    if (name === 'TimeoutError') return name;
  }
  return 'check failed';
}

async function run() {
  const {
    CLOUDINARY_CLOUD_NAME: cloudName,
    CLOUDINARY_API_KEY: key,
    CLOUDINARY_API_SECRET: secret,
  } = process.env;
  if (
    !cloudName ||
    !key ||
    !secret ||
    !/^[A-Za-z0-9_-]{1,100}$/.test(cloudName)
  )
    throw new Error('Server credentials are unavailable.');
  cloudinary.config({
    cloud_name: cloudName,
    api_key: key,
    api_secret: secret,
    secure: true,
    timeout: 12000,
  });

  const runId = `provider-checkpoint-${randomUUID()}`;
  const adapter = new CloudinaryMediaStorage();
  const check = (name: string, result: string | number) =>
    console.log(JSON.stringify({ check: name, result }));
  const status = async (name: string, url: string, allowed: number[]) => {
    const parsed = new URL(url);
    assert.equal(parsed.hostname, 'res.cloudinary.com');
    assert.equal(parsed.protocol, 'https:');
    const response = await fetch(url, {
      redirect: 'manual',
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    });
    await response.body?.cancel();
    check(name, response.status);
    assert(allowed.includes(response.status));
  };
  let step = 'Cloudinary authentication';
  const uploaded: MediaPut[] = [];
  try {
    const ping = await cloudinary.api.ping();
    assert.equal(ping.status, 'ok');
    check(step, 'passed');
    check('synthetic namespace', runId);
    const fixtures: MediaPut[] = [
      {
        organizationId: runId,
        assetId: randomUUID(),
        category: 'BROCHURE',
        mimeType: 'application/pdf',
        bytes: fixturePdf(),
      },
      {
        organizationId: runId,
        assetId: randomUUID(),
        category: 'GALLERY',
        mimeType: 'image/png',
        bytes: fixturePng(),
      },
    ];
    for (const fixture of fixtures) {
      const pdf = fixture.mimeType === 'application/pdf';
      const label = pdf ? 'PDF' : 'image';
      const resource = pdf ? 'raw' : 'image';
      const format = pdf ? {} : { format: 'png' };
      step = `${label} authenticated upload`;
      const saved = await adapter.put(fixture);
      uploaded.push(fixture);
      check(step, 'passed');
      step = `${label} provider metadata`;
      const metadata = await cloudinary.api.resource(saved.key, {
        resource_type: resource,
        type: 'authenticated',
      });
      assert.deepEqual(
        [
          metadata.public_id,
          metadata.asset_id,
          metadata.resource_type,
          metadata.type,
        ],
        [saved.key, saved.providerAssetId, resource, 'authenticated'],
      );
      if (pdf) assert.equal(metadata.bytes, fixture.bytes.length);
      else
        assert(
          metadata.format === 'png' &&
            metadata.width === 4 &&
            metadata.height === 4,
        );
      check(step, 'passed');
      step = `${label} unsigned delivery`;
      const options = {
        resource_type: resource,
        type: 'authenticated',
        secure: true,
        ...format,
      };
      for (const [name, variant] of [
        ['unsigned original', {}],
        ['unsigned versioned original', { version: metadata.version }],
        [
          'alternate public delivery route',
          { type: 'upload', version: metadata.version },
        ],
        [
          'alternate private delivery route',
          { type: 'private', version: metadata.version },
        ],
      ] as const)
        await status(
          `${label} ${name}`,
          cloudinary.url(saved.key, { ...options, ...variant }),
          [401, 403, 404],
        );
      step = `${label} signed retrieval and byte integrity`;
      const retrieved = await adapter.read(saved.key, fixture.mimeType);
      if (pdf) assert.deepEqual(retrieved, fixture.bytes);
      else {
        assert.equal(retrieved.length, metadata.bytes);
        assert(retrieved.subarray(0, 8).equals(fixture.bytes.subarray(0, 8)));
        check(
          'image original bytes unchanged by provider',
          retrieved.equals(fixture.bytes) ? 'yes' : 'no',
        );
      }
      check(step, 'passed');
      if (pdf) {
        step = 'PDF expiring server-side download';
        const url = cloudinary.utils.private_download_url(saved.key, '', {
          resource_type: 'raw',
          type: 'authenticated',
          expires_at: Math.floor(Date.now() / 1000) + 60,
        });
        const parsed = new URL(url);
        assert.equal(parsed.origin, 'https://api.cloudinary.com');
        assert.equal(parsed.pathname, `/v1_1/${cloudName}/raw/download`);
        const response = await fetch(url, {
          redirect: 'error',
          cache: 'no-store',
          signal: AbortSignal.timeout(10000),
        });
        check(step, response.status);
        assert(response.ok);
        assert.deepEqual(
          Buffer.from(await response.arrayBuffer()),
          fixture.bytes,
        );
      }
      const transformation = [{ width: 2, crop: 'scale' }];
      const derivative = {
        ...options,
        transformation,
        version: metadata.version,
      };
      step = `${label} unsigned transformation`;
      await status(
        step,
        cloudinary.url(saved.key, derivative),
        [400, 401, 403, 404],
      );
      if (!pdf) {
        step = 'eager authenticated derivative';
        await cloudinary.uploader.explicit(saved.key, {
          resource_type: resource,
          type: 'authenticated',
          eager: transformation,
          eager_async: false,
        });
        await status(
          'signed pre-generated derivative',
          cloudinary.url(saved.key, { ...derivative, sign_url: true }),
          [200],
        );
        await status(
          'unsigned pre-generated derivative',
          cloudinary.url(saved.key, derivative),
          [401, 403, 404],
        );
        await status(
          'pre-generated derivative on public route',
          cloudinary.url(saved.key, { ...derivative, type: 'upload' }),
          [401, 403, 404],
        );
      }
    }
  } catch (error) {
    check(step, sanitizedError(error));
    process.exitCode = 1;
  } finally {
    for (const fixture of uploaded) {
      const id = cloudinaryMediaKey(fixture);
      try {
        await adapter.remove(id, fixture.mimeType);
        check('cleanup', `${id} deleted`);
      } catch (error) {
        check('cleanup failed', `${id} (${sanitizedError(error)})`);
        process.exitCode = 1;
      }
    }
  }
}

if (!process.argv.includes('--live')) {
  console.error('Pass --live to run the synthetic provider checkpoint.');
  process.exitCode = 1;
} else {
  run().catch(() => {
    console.error('The private Cloudinary checkpoint could not start.');
    process.exitCode = 1;
  });
}
