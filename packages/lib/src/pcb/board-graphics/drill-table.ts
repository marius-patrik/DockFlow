import type { Board } from '@dockflow/lib/pcb/board';

/** Drill table rows: hole size, count, plated, from vias + pad drills. */
export function drillTable(board: Board): string[][] {
  const counts = new Map<string, { size: number; count: number; plated: boolean }>();
  const add = (size: number, plated: boolean) => {
    const key = `${size.toFixed(3)}-${plated ? 'pth' : 'npth'}`;
    const entry = counts.get(key) ?? { size, count: 0, plated };
    entry.count += 1;
    counts.set(key, entry);
  };
  for (const via of board.vias) add(via.drill, true);
  for (const fp of board.footprints)
    for (const pad of fp.pads) if (pad.drill) add(pad.drill, pad.type === 'thru_hole');
  return [
    ['Hole (mm)', 'Count', 'Plated'],
    ...[...counts.values()]
      .sort((a, b) => a.size - b.size)
      .map((entry) => [entry.size.toFixed(3), String(entry.count), entry.plated ? 'PTH' : 'NPTH']),
  ];
}
