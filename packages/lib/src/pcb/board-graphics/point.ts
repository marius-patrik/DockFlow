import type { Point } from '@dockflow/lib/pcb/board-graphics/board-graphics-types';
import { clamp } from '@dockflow/lib/pcb/board-graphics/clamp';

export const point = (value: unknown): Point =>
  Array.isArray(value) && value.length >= 2
    ? [clamp(Number(value[0]) || 0, -10000, 10000), clamp(Number(value[1]) || 0, -10000, 10000)]
    : [0, 0];
