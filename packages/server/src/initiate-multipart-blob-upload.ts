import { assertMultipartShape } from './assert-multipart-shape';
import { assertUploadNode } from './assert-upload-node';
import { assertUploadQuota } from './assert-upload-quota';
import { assertWorkspaceMembership } from './assert-workspace-membership';
import type { BlobStore } from './blob-store';
import {
  BlobUploadError,
  type Db,
  type MultipartInitiateResult,
  type MultipartUploadInput,
} from './blob-upload';
import { requireMultipartStore } from './require-multipart-store';

/**
 * Initiate a presigned multipart upload (row 27): membership, node
 * and quota gates run before any URL is minted; an object that
 * already exists dedupes with no transfer. Part URLs are short-lived
 * grants scoped to (sha, uploadId, partNumber).
 */
export async function initiateMultipartBlobUpload(
  db: Db,
  store: BlobStore,
  input: MultipartUploadInput,
): Promise<MultipartInitiateResult> {
  const { partSizeBytes, partCount } = assertMultipartShape(input);
  const multipart = requireMultipartStore(store);
  await assertWorkspaceMembership(db, input);
  if (input.nodeId) await assertUploadNode(db, { ...input, nodeId: input.nodeId });
  await assertUploadQuota(db, {
    workspaceId: input.workspaceId,
    addBytes: input.sizeBytes,
    quotaBytes: input.quotaBytes,
  });
  const existing = await store.head(input.sha256);
  if (existing) {
    if (existing.sizeBytes !== input.sizeBytes) {
      throw new BlobUploadError(
        'CONFLICT',
        `blob ${input.sha256} exists with size ${existing.sizeBytes}, refusing ${input.sizeBytes}`,
      );
    }
    return {
      sha256: input.sha256,
      sizeBytes: input.sizeBytes,
      partSizeBytes,
      deduped: true,
      uploadId: null,
      parts: [],
    };
  }
  const created = await multipart.createMultipartUpload(input.sha256, input.contentType);
  const parts: MultipartInitiateResult['parts'] = [];
  for (let partNumber = 1; partNumber <= partCount; partNumber += 1) {
    const presigned = await multipart.presignUploadPart(input.sha256, created.uploadId, partNumber);
    parts.push({ partNumber, url: presigned.url, expiresAt: presigned.expiresAt });
  }
  return {
    sha256: input.sha256,
    sizeBytes: input.sizeBytes,
    partSizeBytes,
    deduped: false,
    uploadId: created.uploadId,
    parts,
  };
}
