import { childList } from '@dockflow/lib/pcb/child-list';
import { colorValue } from '@dockflow/lib/pcb/schematic/color-value';
import type { SList } from '@dockflow/lib/pcb/sexpr';

export function strokeColor(node: SList): string | undefined {
  const stroke = childList(node, 'stroke');
  return colorValue(stroke ? childList(stroke, 'color') : undefined);
}
