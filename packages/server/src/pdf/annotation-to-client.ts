import type { pdfAnnotations } from '@dockflow/client/db/pdf-schema';

export function annotationToClient(row: typeof pdfAnnotations.$inferSelect) {
  return {
    id: row.id,
    fileKey: row.fileKey,
    page: row.page,
    type: row.type as 'highlight' | 'note',
    rects: row.rects as Array<{ x: number; y: number; w: number; h: number }>,
    rotation: row.rotation,
    color: row.color,
    text: row.text,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
