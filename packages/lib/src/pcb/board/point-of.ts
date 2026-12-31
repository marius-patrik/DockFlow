import { num } from '@dockflow/lib/pcb/board/num';
import type { SList } from '@dockflow/lib/pcb/sexpr';

export const pointOf = (node: SList | undefined): [number, number] => [num(node, 1), num(node, 2)];
