export const DEFAULT_UPLOAD_CHUNK_BYTES = 8 * 1024 * 1024;

export const MIN_UPLOAD_CHUNK_BYTES = 64 * 1024;

export const MAX_UPLOAD_CHUNK_BYTES = 64 * 1024 * 1024;

export const MAX_UPLOAD_CHUNKS = 100_000;

export interface UploadChunk {
  index: number;
  offset: number;
  length: number;
}

export interface ChunkedUploadPlan {
  sizeBytes: number;
  /** Effective chunk size after clamping into the supported range. */
  chunkBytes: number;
  chunkCount: number;
  /** Chunks still to send; empty when deduped or refused. */
  chunks: UploadChunk[];
  hash: string;
  /** The server already holds these exact bytes; nothing to upload. */
  deduped: boolean;
  /** Named refusal (`invalid-size`, `too-many-chunks`); null when usable. */
  refusal: string | null;
}

export interface ChunkedUploadInput {
  sizeBytes: number;
  chunkBytes?: number | undefined;
  /** Content hash of the file, when the client computed one. */
  hash?: string | undefined;
  /** Hashes the server library already holds (dedupe short-circuit). */
  existingHashes?: readonly string[] | undefined;
}

export interface UploadProgress {
  receivedIndexes: number[];
  missingIndexes: number[];
  /** Acked indexes outside the plan; reported, never counted. */
  unknownIndexes: number[];
  receivedBytes: number;
  totalBytes: number;
  /** 0..100, one decimal; 100 exactly when complete or deduped. */
  percent: number;
  /** First chunk to (re)send on resume; null when nothing is missing. */
  nextIndex: number | null;
  complete: boolean;
}

export type UploadSessionState =
  'planned' | 'uploading' | 'paused' | 'cancelled' | 'complete' | 'failed';

export interface UploadSession {
  state: UploadSessionState;
  plan: ChunkedUploadPlan;
  ackedIndexes: number[];
  failure: string | null;
}

export type UploadSessionEvent =
  | { type: 'start' }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'cancel' }
  | { type: 'ack'; indexes: readonly number[] }
  | { type: 'fail'; reason: string };

export interface UploadTransition {
  session: UploadSession;
  progress: UploadProgress;
  /** Named refusal; the session is returned unchanged when set. */
  refusal: string | null;
}

export const TERMINAL: ReadonlySet<UploadSessionState> = new Set([
  'cancelled',
  'complete',
  'failed',
]);
