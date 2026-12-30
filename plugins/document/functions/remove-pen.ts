import type { PenDefinition } from './draw';

export function removePen(pens: PenDefinition[], id: string): PenDefinition[] {
  return pens.length <= 1 ? pens : pens.filter((p) => p.id !== id);
}
