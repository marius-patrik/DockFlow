import { atom } from '@dockflow/lib/pcb/atom';
import { formatNumber } from '@dockflow/lib/pcb/format-number';
import { list } from '@dockflow/lib/pcb/list';

export const xy = ([x, y]: [number, number]) =>
  list(atom('xy'), atom(formatNumber(x)), atom(formatNumber(y)));
