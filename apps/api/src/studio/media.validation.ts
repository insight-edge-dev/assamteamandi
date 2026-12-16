import { createHash } from 'node:crypto';
import { ApiProblem } from '../common/api-problem';
import type { MediaCategory } from '../generated/prisma/enums';
import { stripImageMetadata } from './image-metadata';

export type MediaUploadFile = {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
  size: number;
};

function jpegDimensions(bytes: Buffer) {
  let offset = 2;
  while (offset + 9 < bytes.length) {
    if (bytes[offset] !== 0xff) break;
    const marker = bytes[offset + 1]!;
    offset += 2;
    if (marker === 0xd9 || marker === 0xda) break;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    const length = bytes.readUInt16BE(offset);
    if (length < 2 || offset + length > bytes.length) break;
    if ([0xc0, 0xc1, 0xc2, 0xc3].includes(marker))
      return {
        width: bytes.readUInt16BE(offset + 5),
        height: bytes.readUInt16BE(offset + 3),
      };
    offset += length;
  }
  return null;
}

/**
 * Validates an upload by its content. With `sanitize` (uploads), JPEG/PNG
 * metadata such as EXIF GPS is stripped and the returned `bytes`, size and
 * checksum describe the stripped file. Re-validation of stored bytes passes
 * `sanitize: false` so earlier uploads keep verifying.
 */
function stripped(bytes: Buffer, mimeType: string) {
  try {
    return stripImageMetadata(bytes, mimeType);
  } catch {
    throw new ApiProblem(
      'INVALID_MEDIA_FILE',
      'The image file is damaged or uses an unsupported structure.',
      422,
    );
  }
}

export function inspectMedia(
  file: MediaUploadFile | undefined,
  category: MediaCategory,
  { sanitize = true }: { sanitize?: boolean } = {},
) {
  const image = category !== 'BROCHURE';
  const limit = image ? 8 * 1024 * 1024 : 10 * 1024 * 1024;
  if (
    !file ||
    !Buffer.isBuffer(file.buffer) ||
    file.size < 1 ||
    file.size > limit ||
    file.size !== file.buffer.length
  )
    throw new ApiProblem(
      'INVALID_MEDIA_FILE',
      `Choose a file up to ${limit / 1048576} MB.`,
      422,
    );
  let bytes = file.buffer;
  let mimeType: string;
  let dimensions: { width: number; height: number } | null = null;
  if (
    bytes.length >= 24 &&
    bytes
      .subarray(0, 8)
      .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) &&
    bytes.subarray(12, 16).toString('ascii') === 'IHDR'
  ) {
    mimeType = 'image/png';
    if (sanitize) bytes = stripped(bytes, mimeType);
    dimensions = {
      width: bytes.readUInt32BE(16),
      height: bytes.readUInt32BE(20),
    };
  } else if (
    bytes.length > 10 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff &&
    // New uploads may carry vendor trailers: sanitizing cuts the file at the
    // primary end-of-image (and fails if there is none). Stored bytes were
    // already cut, so they must still end exactly there.
    (sanitize ||
      (bytes[bytes.length - 2] === 0xff && bytes[bytes.length - 1] === 0xd9))
  ) {
    mimeType = 'image/jpeg';
    if (sanitize) bytes = stripped(bytes, mimeType);
    dimensions = jpegDimensions(bytes);
  } else if (
    /^%PDF-(?:1\.[0-7]|2\.0)[\r\n]/.test(
      bytes.subarray(0, 12).toString('ascii'),
    ) &&
    /%%EOF[\t\n\r ]*$/.test(bytes.subarray(-1024).toString('latin1'))
  ) {
    const tokens = bytes
      .toString('latin1')
      .replace(/#([a-f0-9]{2})/gi, (_, hex: string) =>
        String.fromCharCode(Number.parseInt(hex, 16)),
      );
    if (
      /\/(?:AA|OpenAction|JS|JavaScript|Launch|RichMedia|EmbeddedFile|Encrypt|XFA|ObjStm)\b/.test(
        tokens,
      )
    )
      throw new ApiProblem(
        'UNSAFE_BROCHURE',
        'Use a static, unencrypted PDF without embedded files or actions.',
        422,
      );
    mimeType = 'application/pdf';
  } else
    throw new ApiProblem(
      'INVALID_MEDIA_FILE',
      'Use a JPEG or PNG image, or a PDF brochure.',
      422,
    );
  if (
    mimeType !== file.mimetype ||
    (image && mimeType === 'application/pdf') ||
    (!image && mimeType !== 'application/pdf')
  )
    throw new ApiProblem(
      'INVALID_MEDIA_FILE',
      'The file type does not match this media category.',
      422,
    );
  if (
    image &&
    (!dimensions ||
      dimensions.width < 100 ||
      dimensions.height < 100 ||
      dimensions.width * dimensions.height > 25_000_000)
  )
    throw new ApiProblem(
      'INVALID_MEDIA_FILE',
      'Image dimensions must be at least 100 pixels and at most 25 megapixels.',
      422,
    );
  const originalFileName = file.originalname
    .replaceAll('\\', '/')
    .split('/')
    .at(-1)
    ?.split('')
    .filter((char) => char.charCodeAt(0) >= 32 && char.charCodeAt(0) !== 127)
    .join('')
    .trim();
  if (!originalFileName || originalFileName.length > 180)
    throw new ApiProblem(
      'INVALID_MEDIA_FILE',
      'Choose a file with a valid name.',
      422,
    );
  return {
    bytes,
    mimeType,
    byteSize: bytes.length,
    width: dimensions?.width ?? null,
    height: dimensions?.height ?? null,
    originalFileName,
    sha256: createHash('sha256').update(bytes).digest('hex'),
  };
}
