import type { cadDesigns } from '@dockflow/client/db/schema';
import type { CadDesign } from '@dockflow/client/lib/cad-types';

export function toClient(row: typeof cadDesigns.$inferSelect) {
  return {
    id: row.id,
    name: row.name,
    document: row.document as CadDesign,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
