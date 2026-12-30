import { BLOB_GC_GRACE_MS, type BlobCatalogueEntry } from './blob-store';

/**
 * GC selection: catalogue blobs with zero references (derived
 * refcount — file_versions + media_derivatives + node_versions
 * snapshots) whose grace period has elapsed. Pure selection; the GC
 * job deletes store bytes and catalogue rows for exactly these.
 */
export function blobGcCandidates(input: {
  catalogue: readonly BlobCatalogueEntry[];
  referencedShas: ReadonlySet<string>;
  now: Date;
  graceMs?: number;
}): string[] {
  const graceMs = input.graceMs ?? BLOB_GC_GRACE_MS;
  if (!Number.isFinite(graceMs) || graceMs < 0) throw new Error(`invalid graceMs: ${graceMs}`);
  const cutoff = input.now.getTime() - graceMs;
  return input.catalogue
    .filter((entry) => !input.referencedShas.has(entry.sha256))
    .filter((entry) => entry.createdAt.getTime() <= cutoff)
    .map((entry) => entry.sha256)
    .sort();
}
