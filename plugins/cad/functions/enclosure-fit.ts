import type { CadElectronicsLink } from '../cad-types';
import { componentBox } from './component-box';
import type { ElectronicsFitReport } from './electronics';
import { electronicsHash } from './electronics-hash';
import { outlineClearance } from './outline-clearance';
import { polygonArea } from './polygon-area';

/**
 * Enclosure fit check: every component body against the enclosure
 * interior (mechanical bbox), the required wall clearance, the
 * mechanical keep-outs, and the board outline itself.
 */
export function enclosureFit(
  link: CadElectronicsLink,
  enclosure: { min: number[]; max: number[] } | null,
): ElectronicsFitReport {
  const wallViolations: ElectronicsFitReport['wallViolations'] = [];
  const keepOutViolations: ElectronicsFitReport['keepOutViolations'] = [];
  const outlineViolations: ElectronicsFitReport['outlineViolations'] = [];
  let minWall: number | null = null;
  for (const component of link.components) {
    const box = componentBox(link, component);
    if (enclosure) {
      const clearances: Array<[string, number]> = [
        ['-x wall', box.min[0] - (enclosure.min[0] ?? 0)],
        ['+x wall', (enclosure.max[0] ?? 0) - box.max[0]],
        ['-y wall', box.min[1] - (enclosure.min[1] ?? 0)],
        ['+y wall', (enclosure.max[1] ?? 0) - box.max[1]],
        ['floor', box.min[2] - (enclosure.min[2] ?? 0)],
        ['lid', (enclosure.max[2] ?? 0) - box.max[2]],
      ];
      for (const [axis, clearance] of clearances) {
        minWall = minWall === null ? clearance : Math.min(minWall, clearance);
        if (clearance < link.enclosureClearanceMm)
          wallViolations.push({ reference: component.reference, clearanceMm: clearance, axis });
      }
    }
    for (const keepOut of link.keepOuts) {
      if (keepOut.side !== 'both' && keepOut.side !== component.side) continue;
      const dx = Math.abs(component.x - keepOut.x);
      const dy = Math.abs(component.y - keepOut.y);
      const inside =
        keepOut.kind === 'circle'
          ? Math.hypot(dx, dy) <
            keepOut.widthMm / 2 + Math.min(component.widthMm, component.heightMm) / 2
          : dx < (keepOut.widthMm + component.widthMm) / 2 &&
            dy < (keepOut.heightMm + component.heightMm) / 2;
      if (inside && component.bodyHeightMm > 0)
        keepOutViolations.push({ reference: component.reference, keepOut: keepOut.name });
    }
    const clearance = outlineClearance([component.x, component.y], link.outline);
    const needed = Math.min(component.widthMm, component.heightMm) / 2;
    if (clearance < needed)
      outlineViolations.push({ reference: component.reference, clearanceMm: clearance - needed });
  }
  return {
    boardAreaMm2: Math.abs(polygonArea(link.outline)),
    componentCount: link.components.length,
    tallestTopMm: Math.max(
      0,
      ...link.components.filter((c) => c.side === 'top').map((c) => c.bodyHeightMm),
    ),
    tallestBottomMm: Math.max(
      0,
      ...link.components.filter((c) => c.side === 'bottom').map((c) => c.bodyHeightMm),
    ),
    wallViolations,
    keepOutViolations,
    outlineViolations,
    minWallClearanceMm: minWall,
    fits:
      wallViolations.length === 0 &&
      keepOutViolations.length === 0 &&
      outlineViolations.length === 0,
    stale: link.syncedHash !== undefined && link.syncedHash !== electronicsHash(link),
  };
}
