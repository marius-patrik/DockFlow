import type { DocumentDrawing } from '@dockflow/lib/document/draw';
import { normalizeDocumentDrawing } from '@dockflow/lib/document/normalize-document-drawing';

/** Move selected strokes by a delta (select-mode drag / align group). */
export function moveInk(
  drawing: DocumentDrawing,
  ids: string[],
  dxMm: number,
  dyMm: number,
): DocumentDrawing {
  return normalizeDocumentDrawing({
    ...drawing,
    strokes: drawing.strokes.map((s) =>
      ids.includes(s.id)
        ? { ...s, points: s.points.map((p) => ({ ...p, x: p.x + dxMm, y: p.y + dyMm })) }
        : s,
    ),
  });
}
