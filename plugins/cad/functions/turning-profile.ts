import type { CadCamOperation } from '../cad-types';

/** Profile points [axial Z, radius], sorted by Z. */
export function turningProfile(op: CadCamOperation): Array<[number, number]> {
  if (op.geometry.kind === 'polyline' || op.geometry.kind === 'polygon')
    return [...op.geometry.points]
      .map(([z, r]) => [z, Math.max(r, 0)] as [number, number])
      .sort((a, b) => a[0] - b[0]);
  if (op.geometry.kind === 'circle') {
    const points: Array<[number, number]> = [];
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * Math.PI;
      points.push([
        op.geometry.cx + Math.cos(a) * op.geometry.radius,
        Math.sin(a) * op.geometry.radius,
      ]);
    }
    return points.sort((a, b) => a[0] - b[0]);
  }
  if (op.geometry.kind === 'rect') {
    const { x, y, width, height } = op.geometry;
    return [
      [x, y + height],
      [x + width, y + height],
    ];
  }
  return [
    [0, 15],
    [45, 15],
  ];
}
