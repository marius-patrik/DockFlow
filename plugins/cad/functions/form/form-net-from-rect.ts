import { clampInt } from './clamp-int';
import { type FormNet, NetBuilder, type Vec3 } from './form-types';

/** Grid net seeded from a planar rectangle (B-rep face → form). */
export function formNetFromRect(min: Vec3, max: Vec3, segmentsInput?: [number, number]): FormNet {
  const u = clampInt(segmentsInput?.[0], 4, 1, 64);
  const v = clampInt(segmentsInput?.[1], 4, 1, 64);
  const b = new NetBuilder();
  const rows: Vec3[][] = [];
  for (let j = 0; j <= v; j++) {
    const row: Vec3[] = [];
    for (let i = 0; i <= u; i++) {
      row.push([
        min[0] + ((max[0] - min[0]) * i) / u,
        min[1] + ((max[1] - min[1]) * j) / v,
        min[2] + ((max[2] - min[2]) * (i + j)) / (u + v),
      ]);
    }
    rows.push(row);
  }
  b.grid(rows);
  return b.net();
}
