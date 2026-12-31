import { INK_EFFECTS, type InkPoint, type InkStroke, PEN_KINDS } from '@dockflow/lib/document/draw';
import { clamp } from '@dockflow/lib/document/draw-clamp';
import { colour } from '@dockflow/lib/document/draw-colour';
import { oneOf } from '@dockflow/lib/document/draw-one-of';
import { str } from '@dockflow/lib/document/draw-str';
import { normalizeInkPoint } from '@dockflow/lib/document/normalize-ink-point';

export function normalizeInkStroke(raw: unknown, index = 0): InkStroke | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Record<string, unknown>;
  const points = (Array.isArray(s.points) ? s.points : [])
    .slice(0, 2000)
    .map(normalizeInkPoint)
    .filter((p): p is InkPoint => p !== null);
  if (points.length === 0) return null;
  return {
    id: str(s.id, `stroke-${index + 1}`, 80),
    pen: oneOf(s.pen, PEN_KINDS, 'ballpoint'),
    colour: colour(s.colour, '#1a1a2e'),
    widthMm: clamp(Number(s.widthMm ?? 0.5), 0.1, 20),
    opacity: clamp(Number(s.opacity ?? 1), 0.05, 1),
    effect: oneOf(s.effect, INK_EFFECTS, 'none'),
    points,
  };
}
