import type { PenDefinition } from '@dockflow/lib/document/draw';
import { normalizePenSet } from '@dockflow/lib/document/normalize-pen-set';

/** Add a custom pen (unique id) / remove one (never below one pen). */
export function addPen(pens: PenDefinition[], pen: Omit<PenDefinition, 'id'>): PenDefinition[] {
  const base = pen.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'pen';
  let id = base;
  let n = 2;
  while (pens.some((p) => p.id === id)) id = `${base}-${n++}`;
  return normalizePenSet([...pens, { ...pen, id }]);
}
