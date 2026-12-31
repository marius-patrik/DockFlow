import { defaultDocumentDrawing } from '@dockflow/lib/document/default-document-drawing';
import { type DocumentDrawing, DRAWING_WRAPS, type InkStroke } from '@dockflow/lib/document/draw';
import { clamp } from '@dockflow/lib/document/draw-clamp';
import { colour } from '@dockflow/lib/document/draw-colour';
import { oneOf } from '@dockflow/lib/document/draw-one-of';
import { str } from '@dockflow/lib/document/draw-str';
import { normalizeInkStroke } from '@dockflow/lib/document/normalize-ink-stroke';

export function normalizeDocumentDrawing(raw: unknown): DocumentDrawing {
  const base = defaultDocumentDrawing();
  if (!raw || typeof raw !== 'object') return base;
  const d = raw as Record<string, unknown>;
  const seen = new Set<string>();
  const strokes = (Array.isArray(d.strokes) ? d.strokes : [])
    .slice(0, 500)
    .map((s, i) => normalizeInkStroke(s, i))
    .filter((s): s is InkStroke => s !== null)
    .map((s) => {
      let id = s.id;
      while (seen.has(id)) id = `${id}-2`;
      seen.add(id);
      return { ...s, id };
    });
  return {
    widthCm: clamp(Number(d.widthCm ?? base.widthCm), 1, 40),
    heightCm: clamp(Number(d.heightCm ?? base.heightCm), 1, 40),
    strokes,
    wrap: oneOf(d.wrap, DRAWING_WRAPS, 'inline'),
    align: oneOf(d.align, ['left', 'centre', 'right'] as const, 'centre'),
    rotation: clamp(Number(d.rotation ?? 0), -360, 360),
    background:
      d.background === 'transparent' ? 'transparent' : colour(d.background, base.background),
    altText: str(d.altText, '', 500),
    annotation: d.annotation === true,
  };
}
