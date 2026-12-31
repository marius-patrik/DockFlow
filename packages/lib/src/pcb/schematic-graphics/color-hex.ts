import { num } from '@dockflow/lib/pcb/schematic-graphics/num';
import type { SList } from '@dockflow/lib/pcb/sexpr';

export function colorHex(node: SList | undefined): string | undefined {
  if (!node) return undefined;
  const a = num(node, 4);
  if (!a) return undefined;
  const hex = (v: number) =>
    Math.max(0, Math.min(255, Math.round(v)))
      .toString(16)
      .padStart(2, '0');
  return `#${hex(num(node, 1))}${hex(num(node, 2))}${hex(num(node, 3))}`;
}
