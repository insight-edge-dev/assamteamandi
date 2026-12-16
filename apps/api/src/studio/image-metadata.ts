/*
 * Lossless removal of embedded image metadata before public media is stored
 * (S81). Camera EXIF (including GPS position, device serials and timestamps),
 * XMP, IPTC/Photoshop blocks, comments and PNG text chunks are dropped. Pixel
 * data is copied byte for byte; nothing is re-encoded.
 *
 * Kept: JPEG JFIF (APP0, rebuilt without its thumbnail), ICC colour profile
 * (APP2 ICC_PROFILE) and a standard 12-byte Adobe colour transform (APP14),
 * plus PNG colour/rendering chunks. ICC profiles are kept for colour
 * fidelity; their description tags are the one residual free-text field.
 * PNG animation chunks are dropped, leaving the static image. JPEG orientation
 * is preserved in a freshly built EXIF block that holds only that one tag, so
 * phone photos still display upright. The result is idempotent.
 */

import { crc32 } from 'node:zlib';

const exifHeader = Buffer.from('Exif\0\0', 'latin1');
const jfifHeader = Buffer.from('JFIF\0', 'latin1');
const adobeHeader = Buffer.from('Adobe', 'latin1');
const iccHeader = Buffer.from('ICC_PROFILE\0', 'latin1');

/** Reads the EXIF Orientation (1-8) from an APP1 payload, if present. */
function exifOrientation(payload: Buffer): number | null {
  if (!payload.subarray(0, 6).equals(exifHeader)) return null;
  const tiff = payload.subarray(6);
  if (tiff.length < 8) return null;
  const order = tiff.toString('latin1', 0, 2);
  const little = order === 'II';
  if (!little && order !== 'MM') return null;
  const u16 = (at: number) =>
    little ? tiff.readUInt16LE(at) : tiff.readUInt16BE(at);
  const u32 = (at: number) =>
    little ? tiff.readUInt32LE(at) : tiff.readUInt32BE(at);
  if (u16(2) !== 42) return null;
  const ifd = u32(4);
  if (ifd + 2 > tiff.length) return null;
  const count = u16(ifd);
  for (let index = 0; index < count; index += 1) {
    const entry = ifd + 2 + index * 12;
    if (entry + 12 > tiff.length) return null;
    // Tag 0x0112 Orientation, type SHORT (3), count 1, value inline.
    if (u16(entry) === 0x0112 && u16(entry + 2) === 3 && u32(entry + 4) === 1) {
      const value = u16(entry + 8);
      return value >= 1 && value <= 8 ? value : null;
    }
  }
  return null;
}

/** A minimal big-endian EXIF APP1 segment containing only Orientation. */
function orientationSegment(orientation: number) {
  const tiff = Buffer.alloc(26);
  tiff.write('MM', 0, 'latin1');
  tiff.writeUInt16BE(42, 2);
  tiff.writeUInt32BE(8, 4); // IFD0 offset
  tiff.writeUInt16BE(1, 8); // one entry
  tiff.writeUInt16BE(0x0112, 10);
  tiff.writeUInt16BE(3, 12);
  tiff.writeUInt32BE(1, 14);
  tiff.writeUInt16BE(orientation, 18);
  tiff.writeUInt16BE(0, 20);
  tiff.writeUInt32BE(0, 22); // no next IFD
  const payload = Buffer.concat([exifHeader, tiff]);
  const header = Buffer.from([0xff, 0xe1, 0, 0]);
  header.writeUInt16BE(payload.length + 2, 2);
  return Buffer.concat([header, payload]);
}

/**
 * Returns the offset just past the primary image's EOI, starting at an SOS
 * marker. Metadata segments between progressive scans are not allowed.
 */
function endOfImage(bytes: Buffer, sos: number): number {
  let offset = sos;
  while (offset + 2 <= bytes.length) {
    if (bytes[offset] !== 0xff) throw new Error('Malformed JPEG marker.');
    const marker = bytes[offset + 1]!;
    // Fill bytes before a marker between scans.
    if (marker === 0xff) {
      offset += 1;
      continue;
    }
    if (marker === 0xd9) return offset + 2;
    if (offset + 4 > bytes.length) break;
    // A marker segment (SOS, DHT, DQT, DRI ...): skip its header.
    if ((marker >= 0xe0 && marker <= 0xef) || marker === 0xfe)
      throw new Error('Metadata between JPEG scans.');
    const length = bytes.readUInt16BE(offset + 2);
    if (length < 2) throw new Error('Malformed JPEG segment.');
    offset += 2 + length;
    if (marker !== 0xda) continue;
    // Entropy-coded data runs until a real marker: FF00 is a stuffed byte,
    // FFD0-FFD7 are restart markers and FFFF is fill.
    for (;;) {
      if (offset + 1 >= bytes.length) throw new Error('Truncated JPEG scan.');
      if (bytes[offset] !== 0xff) {
        offset += 1;
        continue;
      }
      const next = bytes[offset + 1]!;
      if (next === 0x00 || (next >= 0xd0 && next <= 0xd7)) offset += 2;
      else if (next === 0xff) offset += 1;
      else if (next === 0xd9) return offset + 2;
      else break;
    }
  }
  throw new Error('JPEG has no end of image.');
}

export function stripJpegMetadata(bytes: Buffer): Buffer {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8)
    throw new Error('Not a JPEG.');
  const kept: Buffer[] = [bytes.subarray(0, 2)];
  let orientation: number | null = null;
  let offset = 2;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) throw new Error('Malformed JPEG segment.');
    const marker = bytes[offset + 1]!;
    // Fill bytes before a marker.
    if (marker === 0xff) {
      offset += 1;
      continue;
    }
    // Start of scan: copy scans and the tables between them up to the first
    // end-of-image marker. Anything appended after it (MPF secondary images,
    // vendor trailers) can carry its own EXIF and is dropped.
    if (marker === 0xda) {
      const end = endOfImage(bytes, offset);
      kept.push(bytes.subarray(offset, end));
      const head = kept.shift()!;
      return Buffer.concat([
        head,
        ...(orientation && orientation !== 1
          ? [orientationSegment(orientation)]
          : []),
        ...kept,
      ]);
    }
    if (
      marker === 0xd8 ||
      marker === 0xd9 ||
      (marker >= 0xd0 && marker <= 0xd7)
    )
      throw new Error('Unexpected JPEG marker before scan.');
    const length = bytes.readUInt16BE(offset + 2);
    const end = offset + 2 + length;
    if (length < 2 || end > bytes.length)
      throw new Error('Truncated JPEG segment.');
    const segment = bytes.subarray(offset, end);
    const payload = bytes.subarray(offset + 4, end);
    const app = marker >= 0xe0 && marker <= 0xef;
    if (marker === 0xe1) orientation ??= exifOrientation(payload);
    if (marker === 0xe0) {
      // JFIF only (never JFXX extensions), rebuilt with a zero-size thumbnail.
      if (payload.length >= 14 && payload.subarray(0, 5).equals(jfifHeader)) {
        const jfif = Buffer.from(payload.subarray(0, 14));
        jfif[12] = 0;
        jfif[13] = 0;
        const header = Buffer.from([0xff, 0xe0, 0, 16]);
        kept.push(Buffer.concat([header, jfif]));
      }
      offset = end;
      continue;
    }
    const keep =
      // Adobe colour transform, standard form only.
      (marker === 0xee &&
        payload.length === 12 &&
        payload.subarray(0, 5).equals(adobeHeader)) ||
      (marker === 0xe2 && payload.subarray(0, 12).equals(iccHeader)) ||
      (!app && marker !== 0xfe); // tables and frame headers; never comments
    if (keep) kept.push(segment);
    offset = end;
  }
  throw new Error('JPEG has no image data.');
}

const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const pngCritical = new Set(['IHDR', 'PLTE', 'IDAT', 'IEND']);
// Ancillary chunks that affect how a still image renders; all others go,
// including animation (acTL/fcTL/fdAT), which leaves the default image.
const pngRender = new Set([
  'tRNS',
  'gAMA',
  'cHRM',
  'sRGB',
  'iCCP',
  'sBIT',
  'bKGD',
  'pHYs',
]);

export function stripPngMetadata(bytes: Buffer): Buffer {
  if (!bytes.subarray(0, 8).equals(pngSignature)) throw new Error('Not a PNG.');
  const kept: Buffer[] = [pngSignature];
  let offset = 8;
  let first = true;
  let imageData = false;
  while (offset + 12 <= bytes.length) {
    const length = bytes.readUInt32BE(offset);
    const end = offset + 12 + length;
    if (end > bytes.length) throw new Error('Truncated PNG chunk.');
    const type = bytes.toString('latin1', offset + 4, offset + 8);
    if (!/^[A-Za-z]{4}$/.test(type)) throw new Error('Malformed PNG chunk.');
    if (first && type !== 'IHDR') throw new Error('PNG must start with IHDR.');
    first = false;
    if (
      crc32(bytes.subarray(offset + 4, end - 4)) !== bytes.readUInt32BE(end - 4)
    )
      throw new Error('PNG chunk checksum mismatch.');
    // Unknown critical chunks change decoding; refuse rather than copy them.
    if (/^[A-Z]/.test(type) && !pngCritical.has(type))
      throw new Error('Unsupported critical PNG chunk.');
    if (type === 'IDAT') imageData = true;
    if (pngCritical.has(type) || pngRender.has(type))
      kept.push(bytes.subarray(offset, end));
    offset = end;
    if (type === 'IEND') {
      if (!imageData) throw new Error('PNG has no image data.');
      return Buffer.concat(kept);
    }
  }
  throw new Error('PNG has no end chunk.');
}

/** Strips metadata from a JPEG or PNG; other types are returned unchanged. */
export function stripImageMetadata(bytes: Buffer, mimeType: string): Buffer {
  if (mimeType === 'image/jpeg') return stripJpegMetadata(bytes);
  if (mimeType === 'image/png') return stripPngMetadata(bytes);
  return bytes;
}

/**
 * Bytes for a public image response. Uploads are stripped since S81, but
 * images stored earlier may still carry EXIF/GPS, so every served image is
 * stripped again. One that cannot be parsed is withheld (the caller gets
 * null) rather than served with its metadata.
 */
export function servablePublicImage(
  assetId: string,
  mimeType: string,
  bytes: Buffer,
): Buffer | null {
  try {
    return stripImageMetadata(bytes, mimeType);
  } catch {
    process.stdout.write(
      `${JSON.stringify({ event: 'public_media_withheld', asset_id: assetId, reason: 'unparseable_image' })}\n`,
    );
    return null;
  }
}
