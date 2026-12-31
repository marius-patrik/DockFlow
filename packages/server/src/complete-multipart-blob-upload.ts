import { assertMultipartShape } from './assert-multipart-shape';
import { assertUploadNode } from './assert-upload-node';
import { assertUploadQuota } from './assert-upload-quota';
import { assertWorkspaceMembership } from './assert-workspace-membership';
import type { BlobMultipartPart, BlobStore } from './blob-store';
import {
  BlobUploadError,
  type BlobUploadResult,
  type Db,
  type MultipartUploadInput,
} from './blob-upload';
import { commitBlobVersion } from './commit-blob-version';
import { requireMultipartStore } from './require-multipart-store';

/**
 * Complete a presigned multipart upload: gates re-run, parts must be
 * contiguous, the bucket assembles the object, then the server
 * verifies size and streaming SHA-256 against the declared digest
 * before the catalogue/version/outbox commit. A digest mismatch
 * deletes the poisoned object so dedup can never serve it.
 */
export async function completeMultipartBlobUpload(
  db: Db,
  store: BlobStore,
  input: MultipartUploadInput & {
    uploadId?: string | null | undefined;
    parts?: readonly BlobMultipartPart[] | undefined;
  },
): Promise<BlobUploadResult> {
  assertMultipartShape(input);
  const multipart = requireMultipartStore(store);
  await assertWorkspaceMembership(db, input);
  const existingNodeName = input.nodeId
    ? await assertUploadNode(db, { ...input, nodeId: input.nodeId })
    : null;
  await assertUploadQuota(db, {
    workspaceId: input.workspaceId,
    addBytes: input.sizeBytes,
    quotaBytes: input.quotaBytes,
  });
  const uploadId = input.uploadId?.trim() ? input.uploadId.trim() : null;
  if (uploadId) {
    const parts = [...(input.parts ?? [])].sort((a, b) => a.partNumber - b.partNumber);
    if (parts.length === 0) {
      throw new BlobUploadError('BAD_REQUEST', 'multipart complete needs the uploaded parts');
    }
    for (const [index, part] of parts.entries()) {
      if (part.partNumber !== index + 1 || !part.etag.trim()) {
        throw new BlobUploadError(
          'BAD_REQUEST',
          'multipart parts must be contiguous from 1 with ETags',
        );
      }
    }
    await multipart.completeMultipartUpload(input.sha256, uploadId, parts);
  }
  const head = await store.head(input.sha256);
  if (!head) {
    throw new BlobUploadError('NOT_FOUND', `blob ${input.sha256} not in store after completion`);
  }
  if (head.sizeBytes !== input.sizeBytes) {
    throw new BlobUploadError(
      'CONFLICT',
      `blob ${input.sha256} size ${head.sizeBytes} does not match declared ${input.sizeBytes}`,
    );
  }
  const hashed = await multipart.hashObject(input.sha256);
  if (!hashed || hashed.sha256 !== input.sha256 || hashed.sizeBytes !== input.sizeBytes) {
    await store.delete(input.sha256);
    throw new BlobUploadError(
      'CONFLICT',
      `blob bytes hash to ${hashed?.sha256 ?? 'nothing'}, not declared ${input.sha256}; object deleted`,
    );
  }
  return commitBlobVersion(db, {
    userId: input.userId,
    workspaceId: input.workspaceId,
    nodeId: input.nodeId,
    name: input.name,
    existingNodeName,
    versionName: input.versionName,
    contentType: input.contentType,
    sha256: input.sha256,
    sizeBytes: head.sizeBytes,
    storageKey: head.storageKey,
    deduped: uploadId === null,
    requestId: input.requestId,
  });
}
