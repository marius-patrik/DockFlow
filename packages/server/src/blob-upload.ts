import type { requireDb } from './require-db';
import type { DerivativeKind } from './jobs/derivative-plan';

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
