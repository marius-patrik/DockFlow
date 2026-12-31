import { dvdSelectedCells } from './dvd-selected-cells';
import type { DvdCell, DvdTitlePlan, DvdVmg, DvdVts } from './video-disc-navigation';

/** Resolve a disc title (TT_SRPT order) to chapters/duration/cells
 * for a 1-based angle. Null when the title or its VTS is unknown. */
export function dvdTitlePlan(
  vmg: DvdVmg,
  vtsByNumber: Map<number, DvdVts>,
  titleNumber: number,
  angle = 1,
): DvdTitlePlan | null {
  const entry = vmg.titles.find((t) => t.titleNumber === titleNumber);
  if (!entry) return null;
  const vts = vtsByNumber.get(entry.vtsNumber);
  if (!vts) return null;
  const chapterRefs = vts.titleChapters[entry.vtsTitleNumber - 1] ?? [];
  const pgcByNumber = new Map(vts.pgcs.map((pgc) => [pgc.pgcNumber, pgc]));

  // Distinct PGCs in chapter order; a title may span several.
  const pgcNumbers: number[] = [];
  for (const ref of chapterRefs)
    if (!pgcNumbers.includes(ref.pgcNumber)) pgcNumbers.push(ref.pgcNumber);
  if (pgcNumbers.length === 0 && vts.pgcs.length > 0) pgcNumbers.push(vts.pgcs[0]!.pgcNumber);

  const cells: DvdCell[] = [];
  const pgcBase = new Map<number, number>();
  let durationSec = 0;
  for (const pgcNumber of pgcNumbers) {
    const pgc = pgcByNumber.get(pgcNumber);
    if (!pgc) continue;
    pgcBase.set(pgcNumber, durationSec);
    const selected = dvdSelectedCells(pgc, angle);
    cells.push(...selected);
    const cellSum = selected.reduce((sum, cell) => sum + cell.durationSec, 0);
    durationSec += cellSum > 0 ? cellSum : pgc.playbackTimeSec;
  }

  const chapters = chapterRefs.map((ref, i) => {
    const pgc = pgcByNumber.get(ref.pgcNumber);
    let startSec = pgcBase.get(ref.pgcNumber) ?? 0;
    if (pgc) {
      const firstCell = pgc.programMap[ref.programNumber - 1] ?? 1;
      // Sum selected-path cells before the chapter's first cell; an
      // angle block before it counts once (its selected cell).
      const selected = dvdSelectedCells(pgc, angle);
      const selectedIndexes = new Set(selected.map((cell) => cell.index));
      for (const cell of pgc.cells) {
        if (cell.index >= firstCell) break;
        if (selectedIndexes.has(cell.index)) startSec += cell.durationSec;
      }
    }
    return { index: i + 1, startSec, label: `Chapter ${i + 1}` };
  });

  const blockAngleCount = Math.max(
    entry.angleCount,
    ...pgcNumbers.map((n) => {
      const pgc = pgcByNumber.get(n);
      if (!pgc) return 1;
      let max = 1;
      let run = 0;
      for (const cell of pgc.cells) {
        if (cell.blockType === 1) {
          run = cell.blockMode === 1 ? 1 : run + 1;
          max = Math.max(max, run);
        } else run = 0;
      }
      return max;
    }),
  );

  return {
    titleNumber,
    vtsNumber: entry.vtsNumber,
    angleCount: blockAngleCount,
    durationSec,
    chapters,
    cells,
    pgcNumbers,
  };
}
