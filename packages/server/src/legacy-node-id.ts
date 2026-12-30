import { createHash } from 'node:crypto';
import type { NodeBackfillKind } from './nodes-backfill';

/** Deterministic UUID (RFC 9562 v8 layout) for a legacy document row. */
export function legacyNodeId(ownerId: string, kind: NodeBackfillKind, sourceId: number): string {
  if (!ownerId.trim()) throw new Error('nodes-backfill: ownerId must not be empty');
  if (!Number.isSafeInteger(sourceId) || sourceId < 0) {
    throw new Error(`nodes-backfill: sourceId must be a non-negative integer, got ${sourceId}`);
  }
  const bytes = createHash('sha256')
    .update(`dockflow-node:${ownerId}:${kind}:${sourceId}`)
    .digest()
    .subarray(0, 16);
  bytes[6] = 0x80 | ((bytes[6] ?? 0) & 0x0f); // version 8 (custom)
  bytes[8] = 0x80 | ((bytes[8] ?? 0) & 0x3f); // variant 10
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Deterministic UUID (v8 layout) for a file-backed node (e.g. pdf). */
export function fileNodeId(ownerId: string, kind: string, fileKey: string): string {
  if (!ownerId.trim()) throw new Error('nodes-backfill: ownerId must not be empty');
  if (!kind.trim() || !fileKey.trim()) {
    throw new Error('nodes-backfill: kind and fileKey must not be empty');
  }
  const bytes = createHash('sha256')
    .update(`dockflow-node:${ownerId}:${kind}:file:${fileKey}`)
    .digest()
    .subarray(0, 16);
  bytes[6] = 0x80 | ((bytes[6] ?? 0) & 0x0f);
  bytes[8] = 0x80 | ((bytes[8] ?? 0) & 0x3f);
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
