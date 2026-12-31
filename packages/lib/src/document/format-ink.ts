import type { DocumentDrawing, InkStroke } from '@dockflow/lib/document/draw';
import { normalizeDocumentDrawing } from '@dockflow/lib/document/normalize-document-drawing';

/** Format ink: apply colour/width/opacity/effect to selected (or all). */
export function formatInk(
  drawing: DocumentDrawing,
  ids: string[] | null,
  patch: Partial<Pick<InkStroke, 'colour' | 'widthMm' | 'opacity' | 'effect' | 'pen'>>,
): DocumentDrawing {
  return normalizeDocumentDrawing({
    ...drawing,
    strokes: drawing.strokes.map((s) =>
      ids === null || ids.includes(s.id) ? { ...s, ...patch } : s,
    ),
  });
}
