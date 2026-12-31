import type { CadVec3 } from './viewport-types';

/**
 * Section analysis: intersect mesh triangles with an axis plane,
 * chain segments into loops by endpoint proximity, shoelace area.
 * Open chains contribute their segment length only.
 */
export function sectionAnalysis(
  positions: ArrayLike<number>,
  indices: ArrayLike<number>,
  axis: 'x' | 'y' | 'z',
  offset: number,
): { area: number; segmentCount: number; perimeter: number } {
  const axisIndex = ({ x: 0, y: 1, z: 2 } as const)[axis];
  const [uAxis = 0, vAxis = 1] = [0, 1, 2].filter((a) => a !== axisIndex);
  const segments: Array<[[number, number], [number, number]]> = [];
  const vertex = (index: number): CadVec3 => [
    positions[index * 3] ?? 0,
    positions[index * 3 + 1] ?? 0,
    positions[index * 3 + 2] ?? 0,
  ];
  for (let i = 0; i + 2 < indices.length; i += 3) {
    const tri: [CadVec3, CadVec3, CadVec3] = [
      vertex(indices[i] ?? 0),
      vertex(indices[i + 1] ?? 0),
      vertex(indices[i + 2] ?? 0),
    ];
    const points: Array<[number, number]> = [];
    for (let edge = 0; edge < 3; edge++) {
      const a = tri[edge]!;
      const b = tri[(edge + 1) % 3]!;
      const da = a[axisIndex] - offset;
      const db = b[axisIndex] - offset;
      if ((da < 0 && db < 0) || (da > 0 && db > 0) || da === db) continue;
      const t = da / (da - db);
      points.push([
        (a[uAxis] ?? 0) + ((b[uAxis] ?? 0) - (a[uAxis] ?? 0)) * t,
        (a[vAxis] ?? 0) + ((b[vAxis] ?? 0) - (a[vAxis] ?? 0)) * t,
      ]);
    }
    if (points.length === 2) segments.push([points[0]!, points[1]!]);
  }
  let perimeter = 0;
  for (const [a, b] of segments) perimeter += Math.hypot(b[0] - a[0], b[1] - a[1]);
  // Chain segments into loops.
  const key = (p: [number, number]) => `${Math.round(p[0] * 1e4)},${Math.round(p[1] * 1e4)}`;
  const byStart = new Map<string, number[]>();
  segments.forEach((segment, index) => {
    for (const end of segment) {
      const list = byStart.get(key(end)) ?? [];
      list.push(index);
      byStart.set(key(end), list);
    }
  });
  const used = new Set<number>();
  let area = 0;
  for (let start = 0; start < segments.length; start++) {
    if (used.has(start)) continue;
    const loop: Array<[number, number]> = [segments[start]![0], segments[start]![1]];
    used.add(start);
    for (let guard = 0; guard < segments.length; guard++) {
      const tail = loop[loop.length - 1]!;
      if (loop.length > 2 && key(tail) === key(loop[0]!)) break;
      const next = (byStart.get(key(tail)) ?? []).find((index) => !used.has(index));
      if (next === undefined) break;
      used.add(next);
      const [a, b] = segments[next]!;
      loop.push(key(a) === key(tail) ? b : a);
    }
    if (loop.length > 3 && key(loop[loop.length - 1]!) === key(loop[0]!)) {
      let shoelace = 0;
      for (let i = 0; i < loop.length - 1; i++) {
        shoelace +=
          (loop[i]?.[0] ?? 0) * (loop[i + 1]?.[1] ?? 0) -
          (loop[i + 1]?.[0] ?? 0) * (loop[i]?.[1] ?? 0);
      }
      area += Math.abs(shoelace) / 2;
    }
  }
  return { area, segmentCount: segments.length, perimeter };
}
