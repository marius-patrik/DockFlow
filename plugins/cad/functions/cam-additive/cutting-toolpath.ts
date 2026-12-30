import type { CadCamGeometry, CadCamMove } from '../../cad-types';
import { offsetPolygon } from '../cam';
import { geometryBounds } from '../cam-surface';
import { CUTTING_PROCESSES, type CuttingProcess, type Pt } from './additive-catalogue';
import type { CuttingResult } from './additive-result-types';
import { cuttingParameters } from './cutting-parameters';

export function cuttingToolpath(input: {
  process: CuttingProcess;
  materialId: string;
  thicknessMm: number;
  profiles: Array<{ geometry: CadCamGeometry; hole?: boolean | undefined }>;
}): CuttingResult {
  const params = cuttingParameters(input.process, input.materialId, input.thicknessMm);
  const warnings: string[] = [];
  const contours: Pt[][] = [];
  for (const profile of input.profiles) {
    const bounds = geometryBounds(profile.geometry, { min: [0, 0, 0], max: [100, 100, 1] });
    let polygon: Pt[];
    if (profile.geometry.kind === 'polygon') polygon = profile.geometry.points;
    else if (profile.geometry.kind === 'circle') {
      polygon = Array.from({ length: 72 }, (_, i) => {
        const a = (i / 72) * Math.PI * 2;
        return [
          (profile.geometry as { cx: number }).cx +
            Math.cos(a) * (profile.geometry as { radius: number }).radius,
          (profile.geometry as { cy: number }).cy +
            Math.sin(a) * (profile.geometry as { radius: number }).radius,
        ] as Pt;
      });
    } else if (profile.geometry.kind === 'polyline') polygon = profile.geometry.points;
    else
      polygon = [
        [bounds.minX, bounds.minY],
        [bounds.maxX, bounds.minY],
        [bounds.maxX, bounds.maxY],
        [bounds.minX, bounds.maxY],
      ];
    // Kerf compensation: outer profiles grow by kerf/2, holes shrink.
    const compensated =
      profile.geometry.kind === 'polyline'
        ? polygon
        : offsetPolygon(polygon, (profile.hole ? -1 : 1) * (params.kerfMm / 2));
    if (!compensated || compensated.length === 0) {
      warnings.push('kerf compensation collapsed a profile (smaller than the kerf)');
      continue;
    }
    contours.push(compensated);
  }
  // Nearest-neighbour cut order from the origin; holes before outers
  // is the caller's ordering choice, preserved within equal distance.
  const ordered: Pt[][] = [];
  const remaining = [...contours];
  let cursor: Pt = [0, 0];
  while (remaining.length > 0) {
    let best = 0;
    let bestDist = Number.POSITIVE_INFINITY;
    remaining.forEach((contour, i) => {
      const d = Math.hypot((contour[0]?.[0] ?? 0) - cursor[0], (contour[0]?.[1] ?? 0) - cursor[1]);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    });
    const contour = remaining.splice(best, 1)[0]!;
    ordered.push(contour);
    cursor = contour[0]!;
  }

  const moves: CadCamMove[] = [];
  const piercePoints: Pt[] = [];
  let cutLength = 0;
  const lines: string[] = [
    `; ${CUTTING_PROCESSES[input.process].name} cut, kerf ${params.kerfMm.toFixed(2)}mm, ${params.speedMmMin} mm/min`,
    'G21 G90',
  ];
  for (const contour of ordered) {
    const [sx, sy] = contour[0]!;
    // Lead-in from a pierce point offset toward the centroid.
    const cx = contour.reduce((sum, p) => sum + p[0], 0) / contour.length;
    const cy = contour.reduce((sum, p) => sum + p[1], 0) / contour.length;
    const lead = Math.min(3, Math.hypot(cx - sx, cy - sy) / 2);
    const dirLen = Math.hypot(cx - sx, cy - sy) || 1;
    const pierce: Pt = [sx + ((cx - sx) / dirLen) * lead, sy + ((cy - sy) / dirLen) * lead];
    piercePoints.push(pierce);
    moves.push({ type: 'rapid', x: pierce[0], y: pierce[1], z: 5 });
    moves.push({ type: 'plunge', x: pierce[0], y: pierce[1], z: 0, feedMmMin: params.speedMmMin });
    lines.push(`G0 X${pierce[0].toFixed(3)} Y${pierce[1].toFixed(3)}`);
    lines.push(`M3 S${params.power} ; pierce ${CUTTING_PROCESSES[input.process].pierceSeconds}s`);
    let previous: Pt = pierce;
    for (const point of [...contour, contour[0]!]) {
      cutLength += Math.hypot(point[0] - previous[0], point[1] - previous[1]);
      moves.push({ type: 'feed', x: point[0], y: point[1], z: 0, feedMmMin: params.speedMmMin });
      lines.push(`G1 X${point[0].toFixed(3)} Y${point[1].toFixed(3)} F${params.speedMmMin}`);
      previous = point;
    }
    lines.push('M5');
    moves.push({ type: 'rapid', x: contour[0]?.[0] ?? 0, y: contour[0]?.[1] ?? 0, z: 5 });
  }
  lines.push('M2');
  const timeSeconds =
    (cutLength / params.speedMmMin) * 60 +
    piercePoints.length *
      (CUTTING_PROCESSES[input.process].pierceSeconds + input.thicknessMm * 0.2);
  return {
    process: input.process,
    speedMmMin: params.speedMmMin,
    power: params.power,
    kerfMm: params.kerfMm,
    moves,
    piercePoints,
    cutLengthMm: cutLength,
    timeSeconds,
    gcode: `${lines.join('\n')}\n`,
    warnings,
  };
}
