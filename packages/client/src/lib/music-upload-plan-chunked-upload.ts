import {
  type ChunkedUploadInput,
  type ChunkedUploadPlan,
  DEFAULT_UPLOAD_CHUNK_BYTES,
  MAX_UPLOAD_CHUNK_BYTES,
  MAX_UPLOAD_CHUNKS,
  MIN_UPLOAD_CHUNK_BYTES,
  type UploadChunk,
} from './music-upload';

function clampChunkBytes(chunkBytes: number | undefined): number {
  if (chunkBytes === undefined || !Number.isFinite(chunkBytes)) {
    return DEFAULT_UPLOAD_CHUNK_BYTES;
  }
  return Math.min(MAX_UPLOAD_CHUNK_BYTES, Math.max(MIN_UPLOAD_CHUNK_BYTES, Math.floor(chunkBytes)));
}

export function planChunkedUpload(input: ChunkedUploadInput): ChunkedUploadPlan {
  const chunkBytes = clampChunkBytes(input.chunkBytes);
  const hash = (input.hash ?? '').trim().toLowerCase();
  const base: ChunkedUploadPlan = {
    sizeBytes: 0,
    chunkBytes,
    chunkCount: 0,
    chunks: [],
    hash,
    deduped: false,
    refusal: null,
  };
  if (!Number.isFinite(input.sizeBytes) || input.sizeBytes <= 0) {
    return { ...base, refusal: 'invalid-size' };
  }
  const sizeBytes = Math.floor(input.sizeBytes);
  const chunkCount = Math.ceil(sizeBytes / chunkBytes);
  if (chunkCount > MAX_UPLOAD_CHUNKS) {
    return { ...base, sizeBytes, chunkCount, refusal: 'too-many-chunks' };
  }
  const deduped =
    hash !== '' &&
    (input.existingHashes ?? []).some((existing) => existing.trim().toLowerCase() === hash);
  if (deduped) return { ...base, sizeBytes, chunkCount, deduped: true };
  const chunks: UploadChunk[] = [];
  for (let index = 0; index < chunkCount; index += 1) {
    const offset = index * chunkBytes;
    chunks.push({ index, offset, length: Math.min(chunkBytes, sizeBytes - offset) });
  }
  return { ...base, sizeBytes, chunkCount, chunks };
}
