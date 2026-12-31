import { atom } from '@dockflow/lib/pcb/atom';
import { list } from '@dockflow/lib/pcb/list';
import type { SList } from '@dockflow/lib/pcb/sexpr';

export function colorNode(hex: string): SList {
  const value = Number.parseInt(hex.replace('#', ''), 16);
  return list(
    atom('color'),
    atom((value >> 16) & 255),
    atom((value >> 8) & 255),
    atom(value & 255),
    atom(1),
  );
}
