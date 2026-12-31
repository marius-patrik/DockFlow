import type { DocumentDrawing, InkStroke } from '@dockflow/lib/document/draw';
import { inkToShape } from '@dockflow/lib/document/ink-to-shape';
import { normalizeDocumentDrawing } from '@dockflow/lib/document/normalize-document-drawing';

/** Replace selected strokes with the idealised shape outline. */
export function applyInkToShape(drawing: DocumentDrawing, ids: string[]): DocumentDrawing {
  const selected = drawing.strokes.filter((s) => ids.includes(s.id));
  const result = inkToShape(selected);
  if (!result || selected.length === 0) return drawing;
  const template = selected[0]!;
  const replacement: InkStroke = {
    ...template,
    id: `${template.id}-shape`,
    points: result.points.map((p, i) => ({ ...p, pressure: 0.5, t: i * 16 })),
  };
  const rest = drawing.strokes.filter((s) => !ids.includes(s.id));
  return normalizeDocumentDrawing({ ...drawing, strokes: [...rest, replacement] });
}
