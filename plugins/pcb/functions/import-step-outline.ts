import { type Board, emptyBoard } from './board';
import type { ConversionReport } from './import-export';
import { f3 } from './interchange-f3';
import { newReport } from './new-report';
import { newUuid } from './schematic';

/**
 * STEP import: extract the XY profile of the largest solid as a board
 * outline (Edge.Cuts) — enclosure/reference-model workflow. Curved
 * surfaces are approximated by their Cartesian point hull per Z level.
 */
export function importStepOutline(text: string): { board: Board; report: ConversionReport } {
  const report = newReport('STEP outline/enclosure');
  if (!text.includes('ISO-10303-21')) throw new Error('Not a STEP file (missing ISO-10303-21)');
  const unitScale = /SI_UNIT\(\.MILLI\.,\.METRE\.\)/.test(text)
    ? 1
    : /SI_UNIT\(\$,\.METRE\.\)/.test(text)
      ? 1000
      : /CONVERSION_BASED_UNIT\('INCH'/.test(text)
        ? 25.4
        : 1;
  const points: Array<[number, number, number]> = [];
  for (const match of text.matchAll(
    /CARTESIAN_POINT\('[^']*',\((-?[\d.Ee+-]+),(-?[\d.Ee+-]+),(-?[\d.Ee+-]+)\)\)/g,
  )) {
    points.push([
      Number(match[1]) * unitScale,
      Number(match[2]) * unitScale,
      Number(match[3]) * unitScale,
    ]);
  }
  if (points.length < 3) throw new Error('STEP file has no Cartesian points to profile');
  // Profile = points at the most common Z (the board/enclosure face).
  const zCounts = new Map<number, number>();
  for (const point of points) {
    const z = Math.round(point[2] * 100) / 100;
    zCounts.set(z, (zCounts.get(z) ?? 0) + 1);
  }
  const profileZ = [...zCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
  const profile = points
    .filter((point) => Math.abs(point[2] - profileZ) < 0.01)
    .map((point) => [point[0], -point[1]] as [number, number]);
  const unique = [...new Map(profile.map((p) => [`${f3(p[0])},${f3(p[1])}`, p])).values()];
  // Order around centroid (convex-ish ordering; concave profiles approximated).
  const cx = unique.reduce((sum, p) => sum + p[0], 0) / unique.length;
  const cy = unique.reduce((sum, p) => sum + p[1], 0) / unique.length;
  unique.sort((a, b) => Math.atan2(a[1] - cy, a[0] - cx) - Math.atan2(b[1] - cy, b[0] - cx));
  const board = emptyBoard();
  for (let i = 0; i < unique.length; i += 1) {
    const start = unique[i] as [number, number];
    const end = unique[(i + 1) % unique.length] as [number, number];
    board.graphics.push({
      uuid: newUuid(),
      kind: 'line',
      layer: 'Edge.Cuts',
      start,
      end,
      width: 0.1,
    });
  }
  const zs = points.map((p) => p[2]);
  board.thickness = Math.max(0.1, Math.max(...zs) - Math.min(...zs)) || 1.6;
  report.mapped.push(
    `${unique.length}-point outline at Z=${f3(profileZ)}mm`,
    `thickness ${f3(board.thickness)}mm`,
  );
  report.approximated.push('profile ordered around centroid; curved faces hull-approximated');
  return { board, report };
}
