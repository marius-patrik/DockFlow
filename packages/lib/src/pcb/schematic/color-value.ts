import { scalarAt } from '@dockflow/lib/pcb/scalar-at';
import type { SList } from '@dockflow/lib/pcb/sexpr';

export function colorValue(color: SList | undefined): string | undefined {
  if (!color) return undefined;
  const [r, g, b, a] = [1, 2, 3, 4].map((index) => Number(scalarAt(color, index)) || 0);
  if (!a) return undefined;
  const hex = (value: number) =>
    Math.max(0, Math.min(255, Math.round(value)))
      .toString(16)
      .padStart(2, '0');
  return `#${hex(r as number)}${hex(g as number)}${hex(b as number)}`;
}
