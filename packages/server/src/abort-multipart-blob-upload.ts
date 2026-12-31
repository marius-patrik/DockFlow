import { assertWorkspaceMembership } from './assert-workspace-membership';
import type { BlobStore } from './blob-store';
import { BlobUploadError, type Db } from './blob-upload';
import { isSha256 } from './is-sha256';
import { requireMultipartStore } from './require-multipart-store';

/** Abort an in-flight multipart upload (membership-gated). */
export async function abortMultipartBlobUpload(
  db: Db,
  store: BlobStore,
  input: { userId: string; workspaceId: string; sha256: string; uploadId: string },
): Promise<{ aborted: true }> {
  if (!isSha256(input.sha256)) {
    throw new BlobUploadError('BAD_REQUEST', 'sha256 must be lowercase sha256 hex');
  }
  const multipart = requireMultipartStore(store);
  await assertWorkspaceMembership(db, input);
  await multipart.abortMultipartUpload(input.sha256, input.uploadId);
  return { aborted: true };
}
