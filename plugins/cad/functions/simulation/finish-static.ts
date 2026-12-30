import type { CadPhysicalMaterial, CadSimulationResult, CadSimulationStudy } from '../../cad-types';
import { clamp } from './clamp';
import { elementStress } from './element-stress';
import { num } from './num';
import type { Grid, LinearSystem } from './simulation-types';

export function finishStatic(
  base: CadSimulationResult,
  grid: Grid,
  study: CadSimulationStudy,
  material: CadPhysicalMaterial,
  displacement: Float64Array,
  rhs: Float64Array,
  fixed: Map<number, number>,
  system: LinearSystem,
  thermalStrain: number,
  iterations: number,
  residual: number,
): CadSimulationResult {
  const eMpa = material.youngsModulus * 1000;
  const nu = clamp(material.poissonRatio, 0, 0.49);
  const stresses = elementStress(grid, displacement, eMpa, nu, thermalStrain);
  const vonMises = stresses.map((s) => s.vonMises);
  const maxVonMises = Math.max(...vonMises, 0);
  const nodeDisp: number[] = [];
  let maxDisp = 0;
  for (let n = 0; n < grid.nodePos.length / 3; n++) {
    const d = Math.hypot(
      num(displacement, n * 3),
      num(displacement, n * 3 + 1),
      num(displacement, n * 3 + 2),
    );
    nodeDisp.push(d);
    maxDisp = Math.max(maxDisp, d);
  }
  // Reactions at constrained DOFs: R = Kx − f.
  const ax = new Float64Array(system.size);
  system.matvec(displacement, ax);
  const reactions = [0, 0, 0];
  for (const dof of fixed.keys())
    reactions[dof % 3] = num(reactions, dof % 3) + (num(ax, dof) - num(rhs, dof));
  const safety = vonMises.map((v) => (v > 1e-9 ? material.yieldStrength / v : 999));
  return {
    ...base,
    displacements: Array.from(displacement),
    displacementMagnitude: nodeDisp,
    maxDisplacementMm: maxDisp,
    vonMisesMpa: vonMises,
    maxVonMisesMpa: maxVonMises,
    principalMpa: stresses.map((s) => s.principal),
    maxPrincipalMpa: Math.max(...stresses.map((s) => s.principal[0]), 0),
    maxStrain: Math.max(...stresses.map((s) => Math.max(...s.strain.slice(0, 3).map(Math.abs))), 0),
    safetyFactor: safety,
    minSafetyFactor: Math.min(...safety),
    reactionsN: reactions as [number, number, number],
    solver: { iterations, residual },
    deformedPositions: Array.from(grid.nodePos).map(
      (v, i) => v + num(displacement, i) * (study.deformedScale ?? 1),
    ),
  };
}
