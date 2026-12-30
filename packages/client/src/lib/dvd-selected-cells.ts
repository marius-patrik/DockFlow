import type { DvdCell, DvdPgc } from './video-disc-navigation';

/** Cells on the selected-angle playback path of a PGC: non-block
 * cells all play; an angle block contributes exactly one cell (the
 * selected angle's, clamped to the block size). */
export function dvdSelectedCells(pgc: DvdPgc, angle = 1): DvdCell[] {
  const wanted = Math.max(1, Math.floor(angle) || 1);
  const selected: DvdCell[] = [];
  let i = 0;
  while (i < pgc.cells.length) {
    const cell = pgc.cells[i]!;
    if (cell.blockType === 1 && cell.blockMode === 1) {
      const block = [cell];
      i++;
      while (
        i < pgc.cells.length &&
        pgc.cells[i]!.blockType === 1 &&
        pgc.cells[i]!.blockMode !== 1
      ) {
        block.push(pgc.cells[i]!);
        const last = pgc.cells[i]!.blockMode === 3;
        i++;
        if (last) break;
      }
      selected.push(block[Math.min(wanted, block.length) - 1]!);
    } else {
      selected.push(cell);
      i++;
    }
  }
  return selected;
}
