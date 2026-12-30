import type { requireDb } from './require-db';

export type Db = ReturnType<typeof requireDb>;

const NODE_BACKFILL_KINDS = [
  'document',
  'diagram',
  'slide',
  'sheet',
  'vector',
  'cad',
  'blender',
] as const;

export type NodeBackfillKind = (typeof NODE_BACKFILL_KINDS)[number];

export interface NodeBackfillSource {
  kind: NodeBackfillKind;
  rows: readonly { id: number; ownerId: string; name: string; createdAt: Date; updatedAt: Date }[];
}

export interface NodeBackfillResult {
  scanned: number;
  inserted: number;
  subtypesSynced: number;
  byKind: Record<string, { scanned: number; inserted: number }>;
}

export const BATCH = 500;

export { fileNodeId, legacyNodeId } from './legacy-node-id';
