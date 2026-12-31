import type { requireDb } from './require-db';

export type Db = ReturnType<typeof requireDb>;

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface NodeTreeRow {
  id: string;
  parentId: string | null;
  kind: string;
  name: string;
  /** Distance from the walk root: the root itself is depth 0. */
  depth: number;
  version: number;
  deletedAt: Date | null;
}

export type MoveNodeResult =
  | { moved: true; version: number }
  | { moved: false; reason: 'not-found' | 'parent-not-found' | 'cycle' | 'name-conflict' };
