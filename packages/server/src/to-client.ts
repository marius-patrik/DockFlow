import type { blenderScenes } from '@dockflow/client/db/schema';
import type { BlenderSceneDocument } from '@dockflow/client/lib/blender/scene-types';

export function toClient(row: typeof blenderScenes.$inferSelect) {
  return {
    id: row.id,
    name: row.name,
    document: row.document as BlenderSceneDocument,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
