import type { Board } from './board';
import type { CourtyardHalo, CourtyardHaloReport } from './placement-depth';
import { round6 } from './placement-depth-round6';
import { footprintBounds } from './placement-footprint-bounds';

const rectsOverlap = (a: CourtyardHalo['courtyard'], b: CourtyardHalo['courtyard']) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/** Courtyard rects + clearance halos and their same-side overlap pairs. */
export function courtyardHalos(board: Board, clearance: number): CourtyardHaloReport {
  if (!(clearance >= 0)) throw new Error('clearance must not be negative');
  const halos = board.footprints.map((fp) => {
    const box = footprintBounds(fp);
    const courtyard = { left: box.left, right: box.right, top: box.top, bottom: box.bottom };
    return {
      uuid: fp.uuid,
      reference: fp.reference,
      layer: fp.layer,
      courtyard,
      halo: {
        left: round6(courtyard.left - clearance),
        right: round6(courtyard.right + clearance),
        top: round6(courtyard.top - clearance),
        bottom: round6(courtyard.bottom + clearance),
      },
    };
  });
  const courtyardOverlaps: Array<[string, string]> = [];
  const haloOverlaps: Array<[string, string]> = [];
  for (let i = 0; i < halos.length; i++) {
    for (let j = i + 1; j < halos.length; j++) {
      const a = halos[i] as CourtyardHalo;
      const b = halos[j] as CourtyardHalo;
      if (a.layer !== b.layer) continue;
      if (rectsOverlap(a.courtyard, b.courtyard))
        courtyardOverlaps.push([a.reference, b.reference]);
      else if (rectsOverlap(a.halo, b.courtyard) || rectsOverlap(b.halo, a.courtyard))
        haloOverlaps.push([a.reference, b.reference]);
    }
  }
  return { clearance, halos, courtyardOverlaps, haloOverlaps };
}
