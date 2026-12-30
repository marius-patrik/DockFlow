import {
  blenderScenes,
  cadDesigns,
  diagrams,
  documentStates,
  illustratorDocuments,
  presentations,
  sheetWorkbooks,
} from '@dockflow/client/db/schema';
import type { NodeBackfillKind } from './nodes-backfill';
import type { requireDb } from './require-db';

export type Db = ReturnType<typeof requireDb>;

export const NODE_TRASH_DEFAULT_RETENTION_DAYS = 30;

export const NODE_TRASH_PURGE_MAX_BATCH = 1000;

export const NODE_TRASH_LIST_MAX = 500;

export type RestoreNodeResult =
  | { restored: true }
  | { restored: false; reason: 'not-trashed' }
  | { restored: false; reason: 'name-conflict'; conflictId: string };

export interface TrashedNode {
  id: string;
  kind: string;
  name: string;
  parentId: string | null;
  version: number;
  deletedAt: Date;
  updatedAt: Date;
}

export interface NodePurgeCascade {
  nodes: number;
  /** Kind source rows (document/diagram/slide/…) deleted with the node. */
  sourceRows: number;
  searchChunks: number;
  fileVersions: number;
  mediaDerivatives: number;
  docVersions: number;
  docUpdates: number;
}

export const EMPTY_CASCADE: NodePurgeCascade = {
  nodes: 0,
  sourceRows: 0,
  searchChunks: 0,
  fileVersions: 0,
  mediaDerivatives: 0,
  docVersions: 0,
  docUpdates: 0,
};

/** Kind source tables: every one is owner-keyed by `user_id` + serial `id`. */
export const SOURCE_TABLES = {
  document: documentStates,
  diagram: diagrams,
  slide: presentations,
  sheet: sheetWorkbooks,
  vector: illustratorDocuments,
  cad: cadDesigns,
  blender: blenderScenes,
} as const;

export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

export interface SourceGroup {
  ownerId: string;
  kind: NodeBackfillKind;
  nodeIds: Set<string>;
}
