import type { BoardDesignSetup, StackupEntry } from './board-setup';

/** Edit one stackup entry; thickness/epsilon clamped positive. */
export function updateStackupEntry(
  setup: BoardDesignSetup,
  index: number,
  patch: Partial<StackupEntry>,
): BoardDesignSetup {
  const entries = setup.stackup.entries.map((entry, entryIndex) => {
    if (entryIndex !== index) return entry;
    const next = { ...entry, ...patch, kind: entry.kind };
    if (!(next.thicknessMm > 0)) next.thicknessMm = entry.thicknessMm;
    if (next.epsilonR !== undefined && !(next.epsilonR > 0)) next.epsilonR = entry.epsilonR;
    return next;
  });
  return { ...setup, stackup: { ...setup.stackup, entries } };
}
