import { atom } from '@dockflow/lib/pcb/atom';
import { list } from '@dockflow/lib/pcb/list';
import type { SList } from '@dockflow/lib/pcb/sexpr';

export function colorNode(hex: string): SList {
  const v = Number.parseInt(hex.replace('#', ''), 16) || 0;
  return list(atom('color'), atom((v >> 16) & 255), atom((v >> 8) & 255), atom(v & 255), atom(1));
}
