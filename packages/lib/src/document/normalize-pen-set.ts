import { BUILTIN_PENS, PEN_KINDS, type PenDefinition } from '@dockflow/lib/document/draw';
import { clamp } from '@dockflow/lib/document/draw-clamp';
import { colour } from '@dockflow/lib/document/draw-colour';
import { oneOf } from '@dockflow/lib/document/draw-one-of';
import { str } from '@dockflow/lib/document/draw-str';

export function normalizePenSet(raw: unknown): PenDefinition[] {
  if (!Array.isArray(raw)) return [...BUILTIN_PENS];
  const pens = raw
    .slice(0, 24)
    .map((entry, i): PenDefinition | null => {
      if (!entry || typeof entry !== 'object') return null;
      const p = entry as Record<string, unknown>;
      return {
        id: str(p.id, `pen-${i + 1}`, 80),
        name: str(p.name, `Pen ${i + 1}`, 60),
        pen: oneOf(p.pen, PEN_KINDS, 'ballpoint'),
        colour: colour(p.colour, '#1a1a2e'),
        widthMm: clamp(Number(p.widthMm ?? 0.5), 0.1, 20),
        opacity: clamp(Number(p.opacity ?? 1), 0.05, 1),
      };
    })
    .filter((p): p is PenDefinition => p !== null);
  return pens.length > 0 ? pens : [...BUILTIN_PENS];
}
