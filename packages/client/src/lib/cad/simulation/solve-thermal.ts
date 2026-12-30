import type { CadPhysicalMaterial, CadSimulationStudy } from '../../cad-types';
import { num } from './num';
import { selectNodes } from './select-nodes';
import { shapeDerivatives } from './shape-derivatives';
import type { Grid, LinearSystem } from './simulation-types';
import { solveCg } from './solve-cg';

export function solveThermal(
  grid: Grid,
  study: CadSimulationStudy,
  material: CadPhysicalMaterial,
): {
  temperature: Float64Array;
  maxFlux: number;
  history: Array<{ timeS: number; maxC: number; meanC: number }>;
} {
  const nodeCount = grid.nodePos.length / 3;
  // Scalar hex-8 conduction, k in W/(m·K) → W/(mm·K) ×1e-3.
  const k = material.thermalConductivity * 1e-3;
  const g = 1 / Math.sqrt(3);
  const ke = new Float64Array(64);
  for (const gx of [-g, g])
    for (const gy of [-g, g])
      for (const gz of [-g, g]) {
        const dN = shapeDerivatives([gx, gy, gz], grid.size);
        const detJ = (grid.size[0] * grid.size[1] * grid.size[2]) / 8;
        for (let r = 0; r < 8; r++)
          for (let c = 0; c < 8; c++)
            ke[r * 8 + c] =
              num(ke, r * 8 + c) +
              k *
                (num(dN[r] ?? [], 0) * num(dN[c] ?? [], 0) +
                  num(dN[r] ?? [], 1) * num(dN[c] ?? [], 1) +
                  num(dN[r] ?? [], 2) * num(dN[c] ?? [], 2)) *
                detJ;
      }
  const diag = new Float64Array(nodeCount);
  for (const nodes of grid.elements)
    for (let n = 0; n < 8; n++) diag[num(nodes, n)] = num(diag, num(nodes, n)) + num(ke, n * 8 + n);
  const system: LinearSystem = {
    size: nodeCount,
    diag,
    matvec: (x, out) => {
      out.fill(0);
      for (const nodes of grid.elements) {
        const local = nodes.map((n) => num(x, n));
        for (let r = 0; r < 8; r++) {
          let s = 0;
          for (let c = 0; c < 8; c++) s += num(ke, r * 8 + c) * num(local, c);
          out[num(nodes, r)] = num(out, num(nodes, r)) + s;
        }
      }
    },
  };
  const ambient = study.ambientC ?? 20;
  const fixed = new Map<number, number>();
  const rhs = new Float64Array(nodeCount);
  for (const load of study.loads ?? []) {
    const nodes = selectNodes(grid, load.selector);
    if (load.kind === 'temperature') {
      for (const n of nodes) fixed.set(n, load.magnitude ?? ambient);
    } else if (load.kind === 'heat-flux' || load.kind === 'heat-source') {
      const total = load.magnitude ?? 0;
      for (const n of nodes) rhs[n] = num(rhs, n) + total / Math.max(nodes.length, 1);
    }
  }
  if (fixed.size === 0) {
    // Ground min-X face at ambient so a heat source has a sink.
    for (const n of selectNodes(grid, { kind: 'face', axis: 0, side: 'min' }))
      fixed.set(n, ambient);
  }
  const history: Array<{ timeS: number; maxC: number; meanC: number }> = [];
  let temperature: Float64Array;
  if (study.type === 'thermal-transient') {
    // Backward Euler with lumped capacitance ρ·cp·V per node.
    const rhoCp = material.density * 1e-6 * (material.specificHeat ?? 500) * 1000; // J/(mm³·K) approx
    const elementVolume = grid.size[0] * grid.size[1] * grid.size[2];
    const capacitance = new Float64Array(nodeCount);
    for (const nodes of grid.elements)
      for (const n of nodes) capacitance[n] = num(capacitance, n) + (rhoCp * elementVolume) / 8;
    const steps = study.timeSteps ?? 10;
    const dt = (study.durationS ?? 60) / steps;
    temperature = new Float64Array(nodeCount).fill(ambient);
    for (const [dof, value] of fixed) temperature[dof] = value;
    for (let step = 1; step <= steps; step++) {
      const stepSystem: LinearSystem = {
        size: nodeCount,
        diag: Float64Array.from(diag, (v, i) => v + num(capacitance, i) / dt),
        matvec: (x, out) => {
          system.matvec(x, out);
          for (let i = 0; i < nodeCount; i++)
            out[i] = num(out, i) + (num(capacitance, i) / dt) * num(x, i);
        },
      };
      const stepRhs = Float64Array.from(
        rhs,
        (v, i) => v + (num(capacitance, i) / dt) * num(temperature, i),
      );
      temperature = solveCg(stepSystem, stepRhs, fixed, temperature).x;
      history.push({
        timeS: dt * step,
        maxC: Math.max(...temperature),
        meanC: temperature.reduce((s, v) => s + v, 0) / nodeCount,
      });
    }
  } else {
    temperature = solveCg(system, rhs, fixed, new Float64Array(nodeCount).fill(ambient)).x;
  }
  // Max heat flux magnitude from element-centre gradient.
  const dN = shapeDerivatives([0, 0, 0], grid.size);
  let maxFlux = 0;
  for (const nodes of grid.elements) {
    const grad = [0, 0, 0];
    for (let n = 0; n < 8; n++)
      for (let a = 0; a < 3; a++)
        grad[a] = num(grad, a) + num(dN[n] ?? [], a) * num(temperature, num(nodes, n));
    maxFlux = Math.max(maxFlux, k * Math.hypot(...grad));
  }
  return { temperature, maxFlux, history };
}
