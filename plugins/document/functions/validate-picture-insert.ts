import { detectPictureFormat } from './detect-picture-format';
import { MAX_PICTURE_BYTES, PICTURE_FORMATS, type PictureInsertValidation } from './picture-format';

export function validatePictureInsert(input: {
  name?: string | undefined;
  mime?: string;
  sizeBytes: number;
  bytes?: Uint8Array;
}): PictureInsertValidation {
  if (!Number.isFinite(input.sizeBytes) || input.sizeBytes <= 0) {
    return { ok: false, format: null, error: 'The picture file is empty.' };
  }
  if (input.sizeBytes > MAX_PICTURE_BYTES) {
    return {
      ok: false,
      format: null,
      error: `Pictures up to ${MAX_PICTURE_BYTES / (1024 * 1024)} MB can be inserted.`,
    };
  }
  const format =
    (input.bytes ? detectPictureFormat(input.bytes, input.name ?? '') : null) ??
    PICTURE_FORMATS.find((entry) => entry.mime === input.mime) ??
    detectPictureFormat(new Uint8Array(), input.name ?? '');
  if (!format) {
    return { ok: false, format: null, error: 'That file is not a supported picture.' };
  }
  if (!format.supported) {
    return {
      ok: false,
      format,
      error: `${format.id.toUpperCase()} pictures cannot be decoded here; convert to PNG or SVG first.`,
    };
  }
  return { ok: true, format, error: null };
}
