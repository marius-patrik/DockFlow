import type { Board } from '@dockflow/lib/pcb/board';

/**
 * Cross-probe target for a clicked 3D model: the footprint to highlight
 * on the board and the schematic symbol path/reference to highlight.
 */
export function crossProbeTarget(
  board: Board,
  reference: string,
): { reference: string; footprintUuid: string; symbolPath: string | null } | null {
  const fp = board.footprints.find((entry) => entry.reference === reference);
  if (!fp) return null;
  return { reference, footprintUuid: fp.uuid, symbolPath: fp.symbolPath ?? null };
}
