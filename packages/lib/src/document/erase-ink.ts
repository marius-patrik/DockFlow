import type { DocumentDrawing, EraserMode, InkPoint, InkStroke } from '@dockflow/lib/document/draw';
import { dist } from '@dockflow/lib/document/draw-dist';
import { segmentDistance } from '@dockflow/lib/document/draw-segment-distance';
import { normalizeDocumentDrawing } from '@dockflow/lib/document/normalize-document-drawing';

function splitStroke(stroke: InkStroke, keep: boolean[]): InkStroke[] {
  const out: InkStroke[] = [];
  let run: InkPoint[] = [];
  const flush = () => {
    if (run.length > 0) out.push({ ...stroke, id: `${stroke.id}-${out.length + 1}`, points: run });
    run = [];
  };
  stroke.points.forEach((point, i) => {
    if (keep[i]) run.push(point);
    else flush();
  });
  flush();
  return out;
}

/**
 * Erase at a canvas point. Stroke: whole stroke goes when touched.
 * Point: points inside the radius go (stroke splits). Segment:
 * segments crossing the radius go (stroke splits at segment ends).
 */
export function eraseInk(
  drawing: DocumentDrawing,
  mode: EraserMode,
  at: { x: number; y: number },
  radiusMm = 3,
): DocumentDrawing {
  const strokes: InkStroke[] = [];
  for (const stroke of drawing.strokes) {
    if (mode === 'stroke') {
      const touched =
        stroke.points.some((p) => dist(p, at) <= radiusMm) ||
        stroke.points.some(
          (p, i) => i > 0 && segmentDistance(at, stroke.points[i - 1]!, p) <= radiusMm,
        );
      if (!touched) strokes.push(stroke);
    } else if (mode === 'point') {
      strokes.push(
        ...splitStroke(
          stroke,
          stroke.points.map((p) => dist(p, at) > radiusMm),
        ),
      );
    } else {
      const keep = stroke.points.map((p, i) => {
        const prev = stroke.points[i - 1];
        const next = stroke.points[i + 1];
        const segHit = (a?: InkPoint, b?: InkPoint) =>
          a && b ? segmentDistance(at, a, b) <= radiusMm : false;
        return !segHit(prev, p) && !segHit(p, next);
      });
      strokes.push(...splitStroke(stroke, keep));
    }
  }
  return normalizeDocumentDrawing({ ...drawing, strokes });
}
