import type { PenKind } from '@dockflow/lib/document/draw';

/** Pressure response per pen kind: brush strong, ballpoint light. */
export function pressureWidthFactor(pen: PenKind, pressure: number): number {
  if (pen === 'brush') return 0.25 + pressure * 1.5;
  if (pen === 'ballpoint' || pen === 'markup') return 0.8 + pressure * 0.4;
  if (pen === 'pencil') return 0.7 + pressure * 0.6;
  return 1;
}
