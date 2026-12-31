import { num } from './num';
import type { Grid, LinearSystem } from './simulation-types';

export function makeSystem(
  grid: Grid,
  ke: Float64Array,
  elementScale: Float64Array,
  springs: Array<{ a: number; b: number; axis: number; stiffness: number }>,
): LinearSystem {
  const dofs = (grid.nodePos.length / 3) * 3;
  const diag = new Float64Array(dofs);
  for (let e = 0; e < grid.elements.length; e++) {
    const nodes = grid.elements[e] ?? [];
    for (let n = 0; n < 8; n++)
      for (let a = 0; a < 3; a++)
        diag[num(nodes, n) * 3 + a] =
          num(diag, num(nodes, n) * 3 + a) +
          num(elementScale, e) * num(ke, (n * 3 + a) * 24 + n * 3 + a);
  }
  for (const s of springs) {
    diag[s.a * 3 + s.axis] = num(diag, s.a * 3 + s.axis) + s.stiffness;
    if (s.b >= 0) diag[s.b * 3 + s.axis] = num(diag, s.b * 3 + s.axis) + s.stiffness;
  }
  const matvec = (x: Float64Array, out: Float64Array) => {
    out.fill(0);
    const local = new Float64Array(24);
    const result = new Float64Array(24);
    for (let e = 0; e < grid.elements.length; e++) {
      const nodes = grid.elements[e] ?? [];
      for (let n = 0; n < 8; n++)
        for (let a = 0; a < 3; a++) local[n * 3 + a] = num(x, num(nodes, n) * 3 + a);
      result.fill(0);
      const scale = num(elementScale, e);
      for (let r = 0; r < 24; r++) {
        let s = 0;
        const row = r * 24;
        for (let c = 0; c < 24; c++) s += num(ke, row + c) * num(local, c);
        result[r] = s * scale;
      }
      for (let n = 0; n < 8; n++)
        for (let a = 0; a < 3; a++)
          out[num(nodes, n) * 3 + a] = num(out, num(nodes, n) * 3 + a) + num(result, n * 3 + a);
    }
    for (const s of springs) {
      const da = num(x, s.a * 3 + s.axis);
      const db = s.b >= 0 ? num(x, s.b * 3 + s.axis) : 0;
      out[s.a * 3 + s.axis] = num(out, s.a * 3 + s.axis) + s.stiffness * (da - db);
      if (s.b >= 0) out[s.b * 3 + s.axis] = num(out, s.b * 3 + s.axis) + s.stiffness * (db - da);
    }
  };
  return { matvec, diag, size: dofs };
}
