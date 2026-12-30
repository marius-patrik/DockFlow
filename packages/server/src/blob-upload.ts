import type { DerivativeKind } from './jobs/derivative-plan';
import type { requireDb } from './require-db';

export type Db = ReturnType<typeof requireDb>;

export class BlobUploadError extends Error {
  readonly code: 'FORBIDDEN' | 'NOT_FOUND' | 'CONFLICT' | 'BAD_REQUEST';
  constructor(code: BlobUploadError['code'], message: string) {
    super(message);
    this.code = code;
  }
}

export interface BlobUploadInput {
  userId: string;
  workspaceId: string;
  /** Existing node to version; omitted creates a `file` node. */
  nodeId?: string | undefined;
  name?: string | undefined;
  /** Named version label (§10); null/omitted = ordinary upload version. */
  versionName?: string | undefined;
  contentType?: string | null | undefined;
  bytes: Uint8Array;
  /** Client-declared digest; verified against the bytes before storing. */
  expectedSha256?: string | undefined;
  /** Logical quota for the workspace; null/omitted = counted, not enforced. */
  quotaBytes?: number | null | undefined;
  /** Correlates the audit row and queued derivative jobs to the request. */
  requestId?: string | null | undefined;
}

export interface BlobUploadResult {
  sha256: string;
  sizeBytes: number;
  storageKey: string;
  deduped: boolean;
  nodeId: string;
  versionNo: number;
  /** Derivative jobs queued in the upload transaction (empty for non-media). */
  derivativeJobs: { kind: DerivativeKind; jobId: number; deduped: boolean }[];
}

export interface BlobGcResult {
  candidates: number;
  deletedRows: number;
  deletedBytes: number;
  keptReferenced: number;
}

/** Default multipart part size; S3 minimum part (except last) is 5 MiB. */
export const MULTIPART_PART_BYTES = 8 * 1024 * 1024;
export const MULTIPART_MIN_PART_BYTES = 5 * 1024 * 1024;
/** Default large-file cap for presigned multipart (env-tunable in router). */
export const MULTIPART_MAX_BYTES = 2 * 1024 * 1024 * 1024;

export interface MultipartUploadInput {
  userId: string;
  workspaceId: string;
  nodeId?: string | undefined;
  name?: string | undefined;
  versionName?: string | undefined;
  contentType?: string | null | undefined;
  /** Client-declared digest; verified server-side at completion. */
  sha256: string;
  sizeBytes: number;
  partSizeBytes?: number | undefined;
  maxBytes?: number | undefined;
  quotaBytes?: number | null | undefined;
  requestId?: string | null | undefined;
}

export interface MultipartInitiateResult {
  sha256: string;
  sizeBytes: number;
  partSizeBytes: number;
  /** True when the object already exists: skip transfer, call complete. */
  deduped: boolean;
  uploadId: string | null;
  parts: { partNumber: number; url: string; expiresAt: string }[];
}

/** Default incomplete-multipart lifetime before the sweep aborts it. */
export const MULTIPART_ABORT_GRACE_MS = 7 * 24 * 60 * 60 * 1000;

export { abortMultipartBlobUpload } from './abort-multipart-blob-upload';
export { completeMultipartBlobUpload } from './complete-multipart-blob-upload';
export { initiateMultipartBlobUpload } from './initiate-multipart-blob-upload';
export { sweepStaleMultipartUploads } from './sweep-stale-multipart-uploads';
