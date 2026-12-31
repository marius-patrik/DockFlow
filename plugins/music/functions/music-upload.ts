/**
 * Pure resumable chunked-upload logic for the server music library
 * (PLAN 68, .agents/requirements/music.md "Resumable chunked
 * upload to server library with progress/cancel"): chunk planning with
 * hash dedupe, ack-based resume/progress accounting and the session
 * state machine (start/pause/resume/cancel/fail). Transport (bytes on
 * the wire, object-store writes) stays in the server route; this module
 * decides what remains to send and refuses invalid transitions by name.
 * Shared by the panel, the server procedures (auto-MCP) and tests.
 */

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

/** Resume accounting: what the server acked versus what remains. */
export function uploadProgress(
  plan: ChunkedUploadPlan,
  ackedIndexes: Iterable<number>,
): UploadProgress {
  const planned = new Map(plan.chunks.map((chunk) => [chunk.index, chunk]));
  const received = new Set<number>();
  const unknown = new Set<number>();
  for (const index of ackedIndexes) {
    if (planned.has(index)) received.add(index);
    else if (Number.isInteger(index)) unknown.add(index);
  }
  const receivedIndexes = [...received].sort((a, b) => a - b);
  const missingIndexes = plan.chunks
    .map((chunk) => chunk.index)
    .filter((index) => !received.has(index));
  const receivedBytes = receivedIndexes.reduce(
    (sum, index) => sum + (planned.get(index)?.length ?? 0),
    0,
  );
  const complete = plan.refusal === null && missingIndexes.length === 0;
  const percent = complete
    ? 100
    : plan.sizeBytes > 0
      ? Math.round((receivedBytes / plan.sizeBytes) * 1000) / 10
      : 0;
  return {
    receivedIndexes,
    missingIndexes,
    unknownIndexes: [...unknown].sort((a, b) => a - b),
    receivedBytes,
    totalBytes: plan.sizeBytes,
    percent,
    nextIndex: missingIndexes[0] ?? null,
    complete,
  };
}

export type UploadSessionState =
  'planned' | 'uploading' | 'paused' | 'cancelled' | 'complete' | 'failed';

export interface UploadSession {
  state: UploadSessionState;
  plan: ChunkedUploadPlan;
  ackedIndexes: number[];
  failure: string | null;
}

export function createUploadSession(plan: ChunkedUploadPlan): UploadSession {
  return {
    state: plan.deduped ? 'complete' : 'planned',
    plan,
    ackedIndexes: [],
    failure: null,
  };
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

/**
 * One session step. Inputs are never mutated; invalid transitions
 * (acking a cancelled session, pausing a planned one, anything on a
 * terminal session) refuse by name instead of silently no-opping.
 */
export function transitionUploadSession(
  session: UploadSession,
  event: UploadSessionEvent,
): UploadTransition {
  const refuse = (refusal: string): UploadTransition => ({
    session,
    progress: uploadProgress(session.plan, session.ackedIndexes),
    refusal,
  });
  if (session.plan.refusal !== null) return refuse(session.plan.refusal);
  if (TERMINAL.has(session.state)) return refuse('session-terminal');
  switch (event.type) {
    case 'start':
      if (session.state !== 'planned') return refuse('not-planned');
      return {
        session: { ...session, state: 'uploading' },
        progress: uploadProgress(session.plan, session.ackedIndexes),
        refusal: null,
      };
    case 'pause':
      if (session.state !== 'uploading') return refuse('not-uploading');
      return {
        session: { ...session, state: 'paused' },
        progress: uploadProgress(session.plan, session.ackedIndexes),
        refusal: null,
      };
    case 'resume':
      if (session.state !== 'paused') return refuse('not-paused');
      return {
        session: { ...session, state: 'uploading' },
        progress: uploadProgress(session.plan, session.ackedIndexes),
        refusal: null,
      };
    case 'cancel':
      return {
        session: { ...session, state: 'cancelled' },
        progress: uploadProgress(session.plan, session.ackedIndexes),
        refusal: null,
      };
    case 'fail':
      if (session.state !== 'uploading' && session.state !== 'paused') {
        return refuse('not-active');
      }
      return {
        session: { ...session, state: 'failed', failure: event.reason || 'upload-failed' },
        progress: uploadProgress(session.plan, session.ackedIndexes),
        refusal: null,
      };
    case 'ack': {
      if (session.state !== 'uploading') return refuse('not-uploading');
      const ackedIndexes = [...new Set([...session.ackedIndexes, ...event.indexes])].sort(
        (a, b) => a - b,
      );
      const progress = uploadProgress(session.plan, ackedIndexes);
      return {
        session: {
          ...session,
          ackedIndexes,
          state: progress.complete ? 'complete' : 'uploading',
        },
        progress,
        refusal: null,
      };
    }
  }
}
