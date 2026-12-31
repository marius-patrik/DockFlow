import {
  BlobUploadError,
  MULTIPART_MAX_BYTES,
  MULTIPART_MIN_PART_BYTES,
  MULTIPART_PART_BYTES,
  type MultipartUploadInput,
} from './blob-upload';
import { isSha256 } from './is-sha256';

export function assertMultipartShape(input: MultipartUploadInput): {
  partSizeBytes: number;
  partCount: number;
} {
  if (!input.userId.trim()) throw new BlobUploadError('BAD_REQUEST', 'userId must not be empty');
  if (!isSha256(input.sha256)) {
    throw new BlobUploadError('BAD_REQUEST', 'sha256 must be lowercase sha256 hex');
  }
  const maxBytes = input.maxBytes ?? MULTIPART_MAX_BYTES;
  if (!Number.isSafeInteger(input.sizeBytes) || input.sizeBytes < 1) {
    throw new BlobUploadError('BAD_REQUEST', `sizeBytes must be a positive integer`);
  }
  if (input.sizeBytes > maxBytes) {
    throw new BlobUploadError(
      'BAD_REQUEST',
      `sizeBytes ${input.sizeBytes} exceeds multipart cap ${maxBytes}`,
    );
  }
  const partSizeBytes = input.partSizeBytes ?? MULTIPART_PART_BYTES;
  if (
    !Number.isSafeInteger(partSizeBytes) ||
    partSizeBytes < MULTIPART_MIN_PART_BYTES ||
    partSizeBytes > 100 * 1024 * 1024
  ) {
    throw new BlobUploadError(
      'BAD_REQUEST',
      `partSizeBytes must be ${MULTIPART_MIN_PART_BYTES}..${100 * 1024 * 1024}`,
    );
  }
  const partCount = Math.ceil(input.sizeBytes / partSizeBytes);
  if (partCount > 10_000) {
    throw new BlobUploadError(
      'BAD_REQUEST',
      `multipart upload needs ${partCount} parts, over 10000`,
    );
  }
  return { partSizeBytes, partCount };
}
