import type { DocumentDrawing } from '@dockflow/lib/document/draw';

export function replayDurationMs(drawing: DocumentDrawing): number {
  return drawing.strokes.reduce((sum, s) => sum + (s.points[s.points.length - 1]?.t ?? 0) + 150, 0);
}
