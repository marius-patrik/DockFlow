import type { DocumentDrawing, InkStroke } from '@dockflow/lib/document/draw';

/** Ink replay: the drawing as it looked `atMs` into the recording. */
export function replayStrokes(drawing: DocumentDrawing, atMs: number): DocumentDrawing {
  let offset = 0;
  const strokes: InkStroke[] = [];
  for (const stroke of drawing.strokes) {
    const duration = stroke.points[stroke.points.length - 1]?.t ?? 0;
    if (atMs >= offset + duration) {
      strokes.push(stroke);
    } else if (atMs > offset) {
      const points = stroke.points.filter((p) => offset + p.t <= atMs);
      if (points.length > 0) strokes.push({ ...stroke, points });
      break;
    } else break;
    offset += duration + 150;
  }
  return { ...drawing, strokes };
}
