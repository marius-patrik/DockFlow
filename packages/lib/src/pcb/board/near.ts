import type { CopperNode } from '@dockflow/lib/pcb/board/board-types';

export const near = (a: CopperNode, b: CopperNode, tolerance = 0.35) =>
  Math.hypot(a.x - b.x, a.y - b.y) <= tolerance;
