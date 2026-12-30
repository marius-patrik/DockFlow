import { createHash } from 'node:crypto';

/** Deterministic UUID (RFC 9562 v8 layout) for a file-backed node. */
export function fileNodeId(ownerId: string, kind: string, fileKey: string): string {
  if (!ownerId.trim() || !kind.trim() || !fileKey.trim()) {
    throw new Error('nodes-backfill: ownerId, kind and fileKey must not be empty');
  }
  const bytes = createHash('sha256')
    .update(`dockflow-node-file:${ownerId}:${kind}:${fileKey}`)
    .digest()
    .subarray(0, 16);
  bytes[6] = 0x80 | ((bytes[6] ?? 0) & 0x0f); // version 8 (custom)
  bytes[8] = 0x80 | ((bytes[8] ?? 0) & 0x3f); // variant 10
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
