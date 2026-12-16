import { readFileSync } from 'node:fs';
import { crc32 } from 'node:zlib';
import { resolve } from 'node:path';
import {
  stripImageMetadata,
  stripJpegMetadata,
  stripPngMetadata,
} from '../src/studio/image-metadata';
import { inspectMedia } from '../src/studio/media.validation';

/*
 * S81: public images lose camera metadata (GPS position, device, owner name)
 * before storage. Fixtures are synthetic 160x120 images whose EXIF holds a
 * made-up GPS position and camera fields (test/fixtures/media).
 */
const fixture = (name: string) =>
  readFileSync(resolve(__dirname, 'fixtures/media', name));
const jpeg = fixture('gps-exif.jpg');
const png = fixture('gps-exif.png');
const leaks = [
  'SyntheticCam',
  'Fixture-1',
  'Synthetic Owner Name',
  's81-fixture',
];
const expectNoLeaks = (bytes: Buffer) => {
  const text = bytes.toString('latin1');
  for (const value of leaks) expect(text).not.toContain(value);
};

/** A PNG chunk with a correct CRC. */
function pngChunk(type: string, data: Buffer) {
  const chunk = Buffer.alloc(12 + data.length);
  chunk.writeUInt32BE(data.length, 0);
  chunk.write(type, 4, 'latin1');
  data.copy(chunk, 8);
  chunk.writeUInt32BE(
    crc32(chunk.subarray(4, 8 + data.length)),
    8 + data.length,
  );
  return chunk;
}
/** Inserts chunks just before IEND. */
const beforeEnd = (bytes: Buffer, ...chunks: Buffer[]) =>
  Buffer.concat([bytes.subarray(0, -12), ...chunks, bytes.subarray(-12)]);

function segment(marker: number, payload: Buffer) {
  const header = Buffer.from([0xff, marker, 0, 0]);
  header.writeUInt16BE(payload.length + 2, 2);
  return Buffer.concat([header, payload]);
}
/** Byte offset of the first SOS marker (start of image data). */
function scanStart(bytes: Buffer) {
  let offset = 2;
  while (bytes[offset + 1] !== 0xda)
    offset += 2 + bytes.readUInt16BE(offset + 2);
  return offset;
}
/** Collects TIFF IFD0 tags from the first EXIF APP1 segment. */
function exifTags(bytes: Buffer) {
  let offset = 2;
  while (offset < bytes.length && bytes[offset + 1] !== 0xda) {
    const length = bytes.readUInt16BE(offset + 2);
    const payload = bytes.subarray(offset + 4, offset + 2 + length);
    if (
      bytes[offset + 1] === 0xe1 &&
      payload.toString('latin1', 0, 4) === 'Exif'
    ) {
      const tiff = payload.subarray(6);
      const little = tiff.toString('latin1', 0, 2) === 'II';
      const u16 = (at: number) =>
        little ? tiff.readUInt16LE(at) : tiff.readUInt16BE(at);
      const u32 = (at: number) =>
        little ? tiff.readUInt32LE(at) : tiff.readUInt32BE(at);
      const ifd = u32(4);
      const tags = new Map<number, number>();
      for (let i = 0; i < u16(ifd); i += 1)
        tags.set(u16(ifd + 2 + i * 12), u16(ifd + 2 + i * 12 + 8));
      return tags;
    }
    offset += 2 + length;
  }
  return new Map<number, number>();
}
function pngChunks(bytes: Buffer) {
  const types: string[] = [];
  for (let offset = 8; offset < bytes.length;) {
    const length = bytes.readUInt32BE(offset);
    types.push(bytes.toString('latin1', offset + 4, offset + 8));
    offset += 12 + length;
  }
  return types;
}

describe('public image metadata stripping', () => {
  it('starts from fixtures that really carry GPS and camera EXIF', () => {
    const tags = exifTags(jpeg);
    expect(tags.has(0x8825)).toBe(true); // GPSInfo IFD pointer
    expect(tags.get(0x0112)).toBe(6); // Orientation: rotate 90
    expect(jpeg.toString('latin1')).toContain('SyntheticCam');
    expect(pngChunks(png)).toContain('eXIf');
    expect(png.toString('latin1')).toContain('SyntheticCam');
  });

  it('removes JPEG GPS/camera EXIF but keeps orientation and the exact image data', () => {
    const clean = stripJpegMetadata(jpeg);
    expectNoLeaks(clean);
    const tags = exifTags(clean);
    expect([...tags.keys()]).toEqual([0x0112]);
    expect(tags.get(0x0112)).toBe(6);
    // Entropy-coded scan data is byte-identical: nothing is re-encoded.
    expect(clean.subarray(scanStart(clean))).toEqual(
      jpeg.subarray(scanStart(jpeg)),
    );
    expect(stripJpegMetadata(clean)).toEqual(clean);
  });

  it('drops XMP, IPTC, comments and images appended after the primary image', () => {
    const start = scanStart(jpeg);
    const xmp = segment(
      0xe1,
      Buffer.from(
        'http://ns.adobe.com/xap/1.0/\0<x:xmpmeta><exif:GPSLatitude>27,28N</exif:GPSLatitude><dc:creator>Synthetic Owner Name</dc:creator></x:xmpmeta>',
        'latin1',
      ),
    );
    const iptc = segment(
      0xed,
      Buffer.from('Photoshop 3.0\0SyntheticCam IPTC', 'latin1'),
    );
    const comment = segment(0xfe, Buffer.from('Fixture-1 comment', 'latin1'));
    const tampered = Buffer.concat([
      jpeg.subarray(0, start),
      xmp,
      iptc,
      comment,
      jpeg.subarray(start),
      // A secondary (MPF-style) image after EOI, with its own GPS EXIF.
      jpeg,
    ]);
    const clean = stripJpegMetadata(tampered);
    expectNoLeaks(clean);
    expect(clean.toString('latin1')).not.toContain('xmpmeta');
    expect(clean.toString('latin1')).not.toContain('GPSLatitude');
    expect(clean).toEqual(stripJpegMetadata(jpeg));
    expect(clean.subarray(-2)).toEqual(Buffer.from([0xff, 0xd9]));
  });

  it('removes PNG eXIf and text chunks but keeps pixel chunks', () => {
    const withText = beforeEnd(
      png,
      pngChunk('tEXt', Buffer.from('Author\0Synthetic Owner Name', 'latin1')),
    );
    const clean = stripPngMetadata(withText);
    expectNoLeaks(clean);
    const chunks = pngChunks(clean);
    expect(chunks).not.toContain('eXIf');
    expect(chunks).not.toContain('tEXt');
    expect(chunks[0]).toBe('IHDR');
    expect(chunks.at(-1)).toBe('IEND');
    expect(chunks).toContain('IDAT');
    expect(stripPngMetadata(clean)).toEqual(clean);
  });

  it('rebuilds JFIF without its thumbnail and keeps only a standard Adobe segment', () => {
    const start = scanStart(jpeg);
    // JFIF 1.02 with a 2x1 RGB thumbnail (an unedited preview can leak).
    const jfif = Buffer.concat([
      Buffer.from('JFIF\0', 'latin1'),
      Buffer.from([1, 2, 1, 0, 72, 0, 72, 2, 1]),
      Buffer.from('THUMBPIXELS!', 'latin1').subarray(0, 6),
    ]);
    const jfxx = Buffer.from('JFXX\0\x10EXTENSION-THUMB', 'latin1');
    const adobe = Buffer.concat([
      Buffer.from('Adobe', 'latin1'),
      Buffer.from([0, 100, 0, 0, 0, 0, 1]),
    ]);
    const oversizedAdobe = Buffer.concat([adobe, Buffer.from('HIDDEN-NOTE')]);
    const source = Buffer.concat([
      jpeg.subarray(0, 2),
      segment(0xe0, jfif),
      segment(0xe0, jfxx),
      segment(0xee, adobe),
      segment(0xee, oversizedAdobe),
      jpeg.subarray(2, start),
      jpeg.subarray(start),
    ]);
    const clean = stripJpegMetadata(source);
    const text = clean.toString('latin1');
    for (const leak of ['THUMBP', 'EXTENSION-THUMB', 'HIDDEN-NOTE', 'JFXX'])
      expect(text).not.toContain(leak);
    // JFIF stays, with a zero-size thumbnail; the standard Adobe segment stays.
    const jfifAt = clean.indexOf('JFIF\0');
    expect(jfifAt).toBeGreaterThan(0);
    expect(clean.readUInt16BE(jfifAt - 2)).toBe(16);
    expect([clean[jfifAt + 12], clean[jfifAt + 13]]).toEqual([0, 0]);
    expect(clean.indexOf('Adobe')).toBeGreaterThan(0);
    expect(stripJpegMetadata(clean)).toEqual(clean);
  });

  it('accepts only well-formed PNGs and drops animation chunks', () => {
    const unknownCritical = beforeEnd(png, pngChunk('ZZZZ', Buffer.from('x')));
    const badCrc = beforeEnd(png, pngChunk('tEXt', Buffer.from('a\0b')));
    badCrc.writeUInt32BE(0, badCrc.length - 16);
    const chunksOf = pngChunks(png);
    expect(chunksOf).toContain('IDAT');
    // Remove every IDAT: header and end only.
    let offset = 8;
    const parts: Buffer[] = [png.subarray(0, 8)];
    while (offset < png.length) {
      const length = png.readUInt32BE(offset);
      const type = png.toString('latin1', offset + 4, offset + 8);
      if (type !== 'IDAT')
        parts.push(png.subarray(offset, offset + 12 + length));
      offset += 12 + length;
    }
    const noData = Buffer.concat(parts);
    const ihdrNotFirst = Buffer.concat([
      png.subarray(0, 8),
      pngChunk('gAMA', Buffer.from([0, 0, 0xb1, 0x8f])),
      png.subarray(8),
    ]);
    for (const bytes of [unknownCritical, badCrc, noData, ihdrNotFirst])
      expect(() => stripPngMetadata(bytes)).toThrow();
    const actl = Buffer.alloc(8);
    actl.writeUInt32BE(1_000_000, 0);
    const animated = Buffer.concat([
      png.subarray(0, 33),
      pngChunk('acTL', actl),
      png.subarray(33),
    ]);
    const still = pngChunks(stripPngMetadata(animated));
    expect(still).not.toContain('acTL');
    expect(still).toContain('IDAT');
  });

  it('applies to uploads through inspectMedia; stored-byte checks stay unchanged', () => {
    for (const [bytes, mimetype] of [
      [jpeg, 'image/jpeg'],
      [png, 'image/png'],
    ] as const) {
      const file = {
        buffer: bytes,
        size: bytes.length,
        mimetype,
        originalname: 'phone.jpg',
      };
      const upload = inspectMedia(file, 'GALLERY');
      expectNoLeaks(upload.bytes);
      expect(upload).toMatchObject({
        width: 160,
        height: 120,
        byteSize: upload.bytes.length,
      });
      expect(upload.bytes.length).toBeLessThan(bytes.length);
      const stored = inspectMedia(file, 'GALLERY', { sanitize: false });
      expect(stored.bytes).toBe(bytes);
    }
    expect(
      stripImageMetadata(Buffer.from('%PDF-1.4'), 'application/pdf'),
    ).toEqual(Buffer.from('%PDF-1.4'));
  });

  it('accepts a phone JPEG with a vendor trailer and drops the trailer', () => {
    const trailer = Buffer.from(
      'VENDOR-TRAILER Synthetic Owner Name',
      'latin1',
    );
    const upload = inspectMedia(
      {
        buffer: Buffer.concat([jpeg, trailer]),
        size: jpeg.length + trailer.length,
        mimetype: 'image/jpeg',
        originalname: 'phone.jpg',
      },
      'GALLERY',
    );
    expectNoLeaks(upload.bytes);
    expect(upload.bytes.subarray(-2)).toEqual(Buffer.from([0xff, 0xd9]));
    expect(upload.bytes.toString('latin1')).not.toContain('VENDOR-TRAILER');
  });

  it('rejects damaged images instead of storing them unstripped', () => {
    const start = scanStart(jpeg);
    const truncatedSegment = Buffer.concat([
      jpeg.subarray(0, 4),
      Buffer.from([0xff, 0xe1, 0xff, 0xff]),
      jpeg.subarray(-2),
    ]);
    const noEnd = jpeg.subarray(0, start + 20);
    for (const bytes of [
      truncatedSegment,
      Buffer.concat([noEnd, Buffer.from([0xff, 0xd9])]).subarray(0, -2),
    ])
      expect(() => stripJpegMetadata(bytes)).toThrow();
    expect(() =>
      inspectMedia(
        {
          buffer: Buffer.concat([
            jpeg.subarray(0, 2),
            Buffer.from([0xff, 0xe1, 0xff, 0xff]),
            jpeg.subarray(-2),
          ]),
          size: 8,
          mimetype: 'image/jpeg',
          originalname: 'x.jpg',
        },
        'GALLERY',
      ),
    ).toThrow(expect.objectContaining({ code: 'INVALID_MEDIA_FILE' }));
  });
});
