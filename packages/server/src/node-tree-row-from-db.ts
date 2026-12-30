import type { NodeTreeRow } from './nodes-tree';

/** Map one raw CTE row to the typed tree row (fail-closed on shape). */
export function nodeTreeRowFromDb(row: Record<string, unknown>): NodeTreeRow {
  const { id, parent_id, kind, name, depth, version, deleted_at } = row;
  if (typeof id !== 'string' || typeof kind !== 'string' || typeof name !== 'string') {
    throw new Error('nodes-tree: malformed tree row from database');
  }
  return {
    id,
    parentId: typeof parent_id === 'string' ? parent_id : null,
    kind,
    name,
    depth: Number(depth),
    version: Number(version),
    deletedAt:
      deleted_at instanceof Date ? deleted_at : deleted_at ? new Date(String(deleted_at)) : null,
  };
}
