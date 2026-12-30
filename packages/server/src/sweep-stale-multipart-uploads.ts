import type { BlobStore } from './blob-store';
import { MULTIPART_ABORT_GRACE_MS } from './blob-upload';

/**
 * Incomplete-multipart lifecycle (row 28): abort uploads initiated
 * before the grace cutoff so abandoned parts stop billing/storage.
 * Foreign keys (no sha in the key) and unknown initiation times are
 * left alone and counted, never guessed at. Bounded per pass.
 */
export async function sweepStaleMultipartUploads(
  store: BlobStore,
  options: { now?: Date; graceMs?: number; limit?: number } = {},
): Promise<{ listed: number; aborted: number; kept: number }> {
  if (!store.listMultipartUploads || !store.abortMultipartUpload) {
    return { listed: 0, aborted: 0, kept: 0 };
  }
  const now = options.now ?? new Date();
  const graceMs = options.graceMs ?? MULTIPART_ABORT_GRACE_MS;
  const limit = options.limit ?? 500;
  const listings = await store.listMultipartUploads();
  let aborted = 0;
  let kept = 0;
  for (const listing of listings) {
    const stale =
      listing.sha256 !== null &&
      listing.initiatedAt !== null &&
      listing.initiatedAt.getTime() <= now.getTime() - graceMs;
    if (!stale || aborted >= limit) {
      kept += 1;
      continue;
    }
    await store.abortMultipartUpload(listing.sha256 as string, listing.uploadId);
    aborted += 1;
  }
  return { listed: listings.length, aborted, kept };
}
