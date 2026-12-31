import { elementStress } from './element-stress';
import { num } from './num';
import { shapeDerivatives } from './shape-derivatives';
import type { Grid, LinearSystem } from './simulation-types';
import { solveCg } from './solve-cg';

export function bucklingFactor(
  grid: Grid,
  system: LinearSystem,
  fixed: Map<number, number>,
  displacement: Float64Array,
  eMpa: number,
  nu: number,
): number | null {
  const stresses = elementStress(grid, displacement, eMpa, nu);
  // Initial-stress stiffness Kg = ∫ Σ σi (dN/dxi)(dN/dxi)ᵀ ⊗ I3 dV.
  const dN = shapeDerivatives([0, 0, 0], grid.size);
  const volume = grid.size[0] * grid.size[1] * grid.size[2];
  const kgMatvec = (x: Float64Array, out: Float64Array) => {
    out.fill(0);
    grid.elements.forEach((nodes, e) => {
      const sigma = stresses[e]?.stress ?? [];
      for (let a = 0; a < 3; a++) {
        // gradient component along axis a for each displacement axis
        for (let axis = 0; axis < 3; axis++) {
          let grad = 0;
          for (let n = 0; n < 8; n++)
            grad += num(dN[n] ?? [], a) * num(x, num(nodes, n) * 3 + axis);
          for (let n = 0; n < 8; n++)
            out[num(nodes, n) * 3 + axis] =
              num(out, num(nodes, n) * 3 + axis) +
              num(sigma, a) * num(dN[n] ?? [], a) * grad * volume;
        }
      }
    });
  };
  let x: Float64Array = Float64Array.from(displacement);
  let norm = Math.sqrt(x.reduce((s, v) => s + v * v, 0));
  if (norm === 0) return null;
  for (let i = 0; i < x.length; i++) x[i] = num(x, i) / norm;
  let lambda: number | null = null;
  for (let iteration = 0; iteration < 25; iteration++) {
    const kgx = new Float64Array(x.length);
    kgMatvec(x, kgx);
    const rhs = kgx.map((v) => -v);
    const { x: y } = solveCg(system, Float64Array.from(rhs), fixed);
    norm = Math.sqrt(y.reduce((s, v) => s + v * v, 0));
    if (norm === 0) return null;
    for (let i = 0; i < y.length; i++) y[i] = num(y, i) / norm;
    const ky = new Float64Array(y.length);
    system.matvec(y, ky);
    const kgy = new Float64Array(y.length);
    kgMatvec(y, kgy);
    let numerator = 0;
    let denominator = 0;
    for (let i = 0; i < y.length; i++) {
      numerator += num(y, i) * num(ky, i);
      denominator += -num(y, i) * num(kgy, i);
    }
    lambda = denominator > 0 ? numerator / denominator : null;
    x = y;
    if (lambda === null) break;
  }
  return lambda !== null && Number.isFinite(lambda) ? lambda : null;
}
