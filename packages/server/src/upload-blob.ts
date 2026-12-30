import { assertUploadNode } from './assert-upload-node';
import { assertUploadQuota } from './assert-upload-quota';
import { assertWorkspaceMembership } from './assert-workspace-membership';
import type { BlobStore } from './blob-store';
import {
  BlobUploadError,
  type BlobUploadInput,
  type BlobUploadResult,
  type Db,
} from './blob-upload';
import { commitBlobVersion } from './commit-blob-version';
import { sha256Hex } from './sha256-hex';

export async function uploadBlob(
  db: Db,
  store: BlobStore,
  input: BlobUploadInput,
): Promise<BlobUploadResult> {
  if (!input.userId.trim()) throw new BlobUploadError('BAD_REQUEST', 'userId must not be empty');
  const sha256 = sha256Hex(input.bytes);
  if (input.expectedSha256 && input.expectedSha256 !== sha256) {
    throw new BlobUploadError(
      'BAD_REQUEST',
      `declared sha256 ${input.expectedSha256} does not match uploaded bytes ${sha256}`,
    );
  }
  await assertWorkspaceMembership(db, input);
  const existingNodeName = input.nodeId
    ? await assertUploadNode(db, { ...input, nodeId: input.nodeId })
    : null;
  await assertUploadQuota(db, {
    workspaceId: input.workspaceId,
    addBytes: input.bytes.byteLength,
    quotaBytes: input.quotaBytes,
  });
  const put = await store.put(input.bytes);
  if (put.sha256 !== sha256) {
    throw new BlobUploadError('CONFLICT', `blob store returned ${put.sha256} for ${sha256}`);
  }
  return commitBlobVersion(db, {
    userId: input.userId,
    workspaceId: input.workspaceId,
    nodeId: input.nodeId,
    name: input.name,
    existingNodeName,
    versionName: input.versionName,
    contentType: input.contentType,
    sha256,
    sizeBytes: put.sizeBytes,
    storageKey: put.storageKey,
    deduped: put.deduped,
    requestId: input.requestId,
  });
}
