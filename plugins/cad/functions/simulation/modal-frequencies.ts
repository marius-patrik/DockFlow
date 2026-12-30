import type { CadPhysicalMaterial } from '../../cad-types';
import { num } from './num';
import type { Grid, LinearSystem } from './simulation-types';
import { solveCg } from './solve-cg';

export function modalFrequencies(
  grid: Grid,
  system: LinearSystem,
  fixed: Map<number, number>,
  material: CadPhysicalMaterial,
  elementVolume: number,
): number[] {
  const dofs = system.size;
  // Lumped mass per DOF (kg, with mm geometry: density g/cm³ → kg/mm³ ×1e-6).
  const mass = new Float64Array(dofs);
  const elementMassKg = material.density * 1e-6 * elementVolume;
  for (const nodes of grid.elements)
    for (const n of nodes)
      for (let a = 0; a < 3; a++) mass[n * 3 + a] = num(mass, n * 3 + a) + elementMassKg / 8;
  const modes: Float64Array[] = [];
  const frequencies: number[] = [];
  for (let mode = 0; mode < 3; mode++) {
    let x: Float64Array = new Float64Array(dofs);
    for (let i = 0; i < dofs; i++) x[i] = Math.sin(i * 0.37 + mode * 1.7) + 0.3;
    for (const dof of fixed.keys()) x[dof] = 0;
    let lambda = 0;
    for (let iteration = 0; iteration < 30; iteration++) {
      const rhs = new Float64Array(dofs);
      for (let i = 0; i < dofs; i++) rhs[i] = num(mass, i) * num(x, i);
      const { x: y } = solveCg(system, rhs, fixed);
      // M-orthogonalise against previous modes.
      for (const previous of modes) {
        let dot = 0;
        let norm = 0;
        for (let i = 0; i < dofs; i++) {
          dot += num(y, i) * num(mass, i) * num(previous, i);
          norm += num(previous, i) * num(mass, i) * num(previous, i);
        }
        const factor = norm > 0 ? dot / norm : 0;
        for (let i = 0; i < dofs; i++) y[i] = num(y, i) - factor * num(previous, i);
      }
      let norm = 0;
      for (let i = 0; i < dofs; i++) norm += num(y, i) * num(mass, i) * num(y, i);
      norm = Math.sqrt(norm) || 1;
      for (let i = 0; i < dofs; i++) y[i] = num(y, i) / norm;
      const ky = new Float64Array(dofs);
      system.matvec(y, ky);
      lambda = 0;
      for (let i = 0; i < dofs; i++) lambda += num(y, i) * num(ky, i); // ω² in (N/mm)/kg = 1000/s²
      x = y;
    }
    modes.push(x);
    frequencies.push(Math.sqrt(Math.max(lambda, 0) * 1000) / (2 * Math.PI));
  }
  return frequencies.sort((a, b) => a - b);
}
