import { num } from './num';
import type { LinearSystem } from './simulation-types';

/** Preconditioned CG with fixed DOFs eliminated (values prescribed). */
export function solveCg(
  system: LinearSystem,
  rhs: Float64Array,
  fixed: Map<number, number>,
  initial?: Float64Array | undefined,
): { x: Float64Array; iterations: number; residual: number } {
  const n = system.size;
  const x = initial ? Float64Array.from(initial) : new Float64Array(n);
  for (const [dof, value] of fixed) x[dof] = value;
  const ax = new Float64Array(n);
  system.matvec(x, ax);
  const r = new Float64Array(n);
  const z = new Float64Array(n);
  const p = new Float64Array(n);
  let rz = 0;
  for (let i = 0; i < n; i++) {
    r[i] = fixed.has(i) ? 0 : num(rhs, i) - num(ax, i);
    z[i] = num(r, i) / (Math.abs(num(system.diag, i)) > 0 ? num(system.diag, i) : 1);
    p[i] = num(z, i);
    rz += num(r, i) * num(z, i);
  }
  const rhsNorm = Math.sqrt(rhs.reduce((s, v) => s + v * v, 0)) || 1;
  let iterations = 0;
  let residual = Math.sqrt(r.reduce((s, v) => s + v * v, 0)) / rhsNorm;
  const ap = new Float64Array(n);
  while (residual > 1e-8 && iterations < 4000) {
    system.matvec(p, ap);
    let pap = 0;
    for (let i = 0; i < n; i++) if (!fixed.has(i)) pap += num(p, i) * num(ap, i);
    if (Math.abs(pap) < 1e-300) break;
    const alpha = rz / pap;
    for (let i = 0; i < n; i++) {
      if (fixed.has(i)) continue;
      x[i] = num(x, i) + alpha * num(p, i);
      r[i] = num(r, i) - alpha * num(ap, i);
    }
    residual = Math.sqrt(r.reduce((s, v) => s + v * v, 0)) / rhsNorm;
    let rzNew = 0;
    for (let i = 0; i < n; i++) {
      z[i] = fixed.has(i)
        ? 0
        : num(r, i) / (Math.abs(num(system.diag, i)) > 0 ? num(system.diag, i) : 1);
      rzNew += num(r, i) * num(z, i);
    }
    const beta = rz !== 0 ? rzNew / rz : 0;
    for (let i = 0; i < n; i++) p[i] = fixed.has(i) ? 0 : num(z, i) + beta * num(p, i);
    rz = rzNew;
    iterations++;
  }
  return { x, iterations, residual };
}
