import type { BoardDesignSetup } from './board-setup';
import { resolveNetClass } from './resolve-net-class';

export function effectiveClearanceMm(setup: BoardDesignSetup, netA: string, netB: string): number {
  return Math.max(
    setup.constraints.minClearance,
    resolveNetClass(setup, netA).clearance,
    resolveNetClass(setup, netB).clearance,
  );
}
