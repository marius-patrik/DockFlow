import type { PenDefinition } from '@dockflow/lib/document/draw';

export function removePen(pens: PenDefinition[], id: string): PenDefinition[] {
  return pens.length <= 1 ? pens : pens.filter((p) => p.id !== id);
}
