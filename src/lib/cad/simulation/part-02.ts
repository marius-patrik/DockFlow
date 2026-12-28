/** Part 2 of 2 — split from ../simulation.ts; entry re-exports all parts. */
import type {
  CadDesign,
  CadPhysicalMaterial,
  CadSimulationResult,
  CadSimulationStudy,
} from '../../cad-types';
import { bodyMaterial, findMaterial } from '../materials';
import type { Grid, LinearSystem, SimulationInput } from './part-01';
import {
  applyLoads,
  buildGrid,
  clamp,
  connectorSprings,
  constraintDofs,
  elementStiffness,
  elementStress,
  fatigueLifeCycles,
  makeSystem,
  normalizeStudy,
  selectNodes,
  shapeDerivatives,
  solveCg,
  strainMatrix,
} from './part-01';

/** Solve one study against a recomputed mesh. Pure; server wraps it. */
export function solveSimulation(input: SimulationInput): CadSimulationResult {
  const study = normalizeStudy(input.study);
  const material = input.material;
  const grid = buildGrid(input.mesh, study.divisions ?? 8);
  const eMpa = material.youngsModulus * 1000;
  const nu = clamp(material.poissonRatio, 0, 0.49);
  const warnings: string[] = [];
  const ke = elementStiffness(grid.size, eMpa, nu);
  const elementScale = new Float64Array(grid.elements.length).fill(1);
  input.elementScales?.forEach((scale, e) => {
    if (e < elementScale.length) elementScale[e] = clamp(scale, 1e-4, 1);
  });
  const springs = connectorSprings(grid, study, eMpa);
  let fixed = constraintDofs(grid, study);
  if (fixed.size === 0 && study.type !== 'thermal' && study.type !== 'thermal-transient') {
    warnings.push('no constraints defined; min-X face grounded to avoid a singular system');
    fixed = constraintDofs(grid, {
      ...study,
      constraints: [
        { id: 'auto', kind: 'fixed', selector: { kind: 'face', axis: 0, side: 'min' } },
      ],
    });
  }
  const nodeCount = grid.nodePos.length / 3;
  const elementVolume = grid.size[0] * grid.size[1] * grid.size[2];
  const aspect = Math.max(...grid.size) / Math.min(...grid.size);
  const meshQuality = {
    elements: grid.elements.length,
    nodes: nodeCount,
    elementSizeMm: grid.size,
    maxAspectRatio: aspect,
    jacobianWarnings: aspect > 5 ? grid.elements.length : 0,
    volumeMm3: grid.elements.length * elementVolume,
  };
  if (aspect > 5)
    warnings.push(`element aspect ratio ${aspect.toFixed(1)} exceeds 5; refine divisions`);

  const base: CadSimulationResult = {
    studyId: study.id,
    type: study.type,
    materialId: material.id,
    mesh: meshQuality,
    warnings,
    nodePositions: Array.from(grid.nodePos),
    elementCentres: grid.elementCentres.flat(),
  };

  if (
    study.type === 'thermal' ||
    study.type === 'thermal-transient' ||
    study.type === 'thermal-stress'
  ) {
    const thermal = solveThermal(grid, study, material);
    base.temperatures = Array.from(thermal.temperature);
    base.maxTemperatureC = Math.max(...thermal.temperature);
    base.minTemperatureC = Math.min(...thermal.temperature);
    base.heatFluxWPerMm2 = thermal.maxFlux;
    if (study.type === 'thermal-transient') base.temperatureHistory = thermal.history;
    if (study.type !== 'thermal-stress') return base;
    // Thermal stress: uniform thermal strain from mean ΔT drives load.
    const meanT = thermal.temperature.reduce((s, v) => s + v, 0) / thermal.temperature.length;
    const alpha = material.thermalExpansion * 1e-6;
    const strain = alpha * (meanT - (study.ambientC ?? 20));
    const rhs = new Float64Array(nodeCount * 3);
    // Equivalent nodal forces f = ∫ B^T D ε0 dV per element (uniform).
    const lambda = (eMpa * nu) / ((1 + nu) * (1 - 2 * nu));
    const mu = eMpa / (2 * (1 + nu));
    const stress0 = (3 * lambda + 2 * mu) * strain;
    const B = strainMatrix([0, 0, 0], grid.size);
    for (const nodes of grid.elements)
      for (let n = 0; n < 8; n++)
        for (let a = 0; a < 3; a++)
          rhs[(nodes[n] ?? 0) * 3 + a] =
            (rhs[(nodes[n] ?? 0) * 3 + a] ?? 0) +
            (B[a * 24 + n * 3 + a] ?? 0) * stress0 * elementVolume;
    applyLoads(grid, study, material, rhs);
    const system = makeSystem(grid, ke, elementScale, springs);
    const { x, iterations, residual } = solveCg(system, rhs, fixed);
    return finishStatic(
      base,
      grid,
      study,
      material,
      x,
      rhs,
      fixed,
      system,
      strain,
      iterations,
      residual,
    );
  }

  const rhs = new Float64Array(nodeCount * 3);
  applyLoads(grid, study, material, rhs);
  let system = makeSystem(grid, ke, elementScale, springs);
  let solved = solveCg(system, rhs, fixed);

  if (study.type === 'nonlinear') {
    // Deformation plasticity: secant modulus softens past yield.
    for (let iteration = 0; iteration < 8; iteration++) {
      const stresses = elementStress(grid, solved.x, eMpa, nu);
      let changed = false;
      stresses.forEach((entry, e) => {
        const target =
          entry.vonMises > material.yieldStrength
            ? clamp(material.yieldStrength / entry.vonMises, 0.05, 1)
            : 1;
        if (Math.abs(target - (elementScale[e] ?? 0)) > 0.01) changed = true;
        elementScale[e] = target;
      });
      if (!changed) break;
      system = makeSystem(grid, ke, elementScale, springs);
      solved = solveCg(system, rhs, fixed, solved.x);
    }
    base.warnings.push(
      'nonlinear: deformation-plasticity secant iteration (large-deformation geometry not updated)',
    );
  }

  const result = finishStatic(
    base,
    grid,
    study,
    material,
    solved.x,
    rhs,
    fixed,
    system,
    0,
    solved.iterations,
    solved.residual,
  );

  if (study.type === 'modal') {
    result.modalFrequenciesHz = modalFrequencies(grid, system, fixed, material, elementVolume);
    result.modeShape = result.modalFrequenciesHz.length ? result.displacements : undefined;
  }
  if (study.type === 'buckling') {
    result.bucklingLoadFactor = bucklingFactor(grid, system, fixed, solved.x, eMpa, nu);
    if (result.bucklingLoadFactor !== null && result.bucklingLoadFactor < 1)
      result.warnings.push(
        'buckling load factor below 1: structure buckles under the applied load',
      );
  }
  if (study.type === 'fatigue') {
    const amplitude = (result.maxVonMisesMpa ?? 0) / 2;
    const life = fatigueLifeCycles(amplitude, material.ultimateStrength);
    result.fatigue = {
      stressAmplitudeMpa: amplitude,
      lifeCycles: Number.isFinite(life) ? life : null,
      damageAtCycles: Number.isFinite(life) ? (study.cycles ?? 1e6) / life : 0,
      enduranceLimitMpa: 0.5 * material.ultimateStrength,
    };
  }
  if (study.type === 'shape-optimisation') {
    result.optimisation = shapeOptimisation(grid, solved.x, eMpa, nu, study);
  }
  return result;
}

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
      displacement[n * 3] ?? 0,
      displacement[n * 3 + 1] ?? 0,
      displacement[n * 3 + 2] ?? 0,
    );
    nodeDisp.push(d);
    maxDisp = Math.max(maxDisp, d);
  }
  // Reactions at constrained DOFs: R = Kx − f.
  const ax = new Float64Array(system.size);
  system.matvec(displacement, ax);
  const reactions = [0, 0, 0];
  for (const dof of fixed.keys())
    reactions[dof % 3] = (reactions[dof % 3] ?? 0) + ((ax[dof] ?? 0) - (rhs[dof] ?? 0));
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
      (v, i) => v + (displacement[i] ?? 0) * (study.deformedScale ?? 1),
    ),
  };
}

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
      for (let a = 0; a < 3; a++) mass[n * 3 + a] = (mass[n * 3 + a] ?? 0) + elementMassKg / 8;
  const modes: Float64Array[] = [];
  const frequencies: number[] = [];
  for (let mode = 0; mode < 3; mode++) {
    let x: Float64Array = new Float64Array(dofs);
    for (let i = 0; i < dofs; i++) x[i] = Math.sin(i * 0.37 + mode * 1.7) + 0.3;
    for (const dof of fixed.keys()) x[dof] = 0;
    let lambda = 0;
    for (let iteration = 0; iteration < 30; iteration++) {
      const rhs = new Float64Array(dofs);
      for (let i = 0; i < dofs; i++) rhs[i] = (mass[i] ?? 0) * (x[i] ?? 0);
      const { x: y } = solveCg(system, rhs, fixed);
      // M-orthogonalise against previous modes.
      for (const previous of modes) {
        let dot = 0;
        let norm = 0;
        for (let i = 0; i < dofs; i++) {
          dot += (y[i] ?? 0) * (mass[i] ?? 0) * (previous[i] ?? 0);
          norm += (previous[i] ?? 0) * (mass[i] ?? 0) * (previous[i] ?? 0);
        }
        const factor = norm > 0 ? dot / norm : 0;
        for (let i = 0; i < dofs; i++) y[i] = (y[i] ?? 0) - factor * (previous[i] ?? 0);
      }
      let norm = 0;
      for (let i = 0; i < dofs; i++) norm += (y[i] ?? 0) * (mass[i] ?? 0) * (y[i] ?? 0);
      norm = Math.sqrt(norm) || 1;
      for (let i = 0; i < dofs; i++) y[i] = (y[i] ?? 0) / norm;
      const ky = new Float64Array(dofs);
      system.matvec(y, ky);
      lambda = 0;
      for (let i = 0; i < dofs; i++) lambda += (y[i] ?? 0) * (ky[i] ?? 0); // ω² in (N/mm)/kg = 1000/s²
      x = y;
    }
    modes.push(x);
    frequencies.push(Math.sqrt(Math.max(lambda, 0) * 1000) / (2 * Math.PI));
  }
  return frequencies.sort((a, b) => a - b);
}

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
      const sigma = stresses[e]!.stress;
      for (let a = 0; a < 3; a++) {
        // gradient component along axis a for each displacement axis
        for (let axis = 0; axis < 3; axis++) {
          let grad = 0;
          for (let n = 0; n < 8; n++)
            grad += (dN[n]?.[a] ?? 0) * (x[(nodes[n] ?? 0) * 3 + axis] ?? 0);
          for (let n = 0; n < 8; n++)
            out[(nodes[n] ?? 0) * 3 + axis] =
              (out[(nodes[n] ?? 0) * 3 + axis] ?? 0) +
              (sigma[a] ?? 0) * (dN[n]?.[a] ?? 0) * grad * volume;
        }
      }
    });
  };
  let x: Float64Array = Float64Array.from(displacement);
  let norm = Math.sqrt(x.reduce((s, v) => s + v * v, 0));
  if (norm === 0) return null;
  for (let i = 0; i < x.length; i++) x[i] = (x[i] ?? 0) / norm;
  let lambda: number | null = null;
  for (let iteration = 0; iteration < 25; iteration++) {
    const kgx = new Float64Array(x.length);
    kgMatvec(x, kgx);
    const rhs = kgx.map((v) => -v);
    const { x: y } = solveCg(system, Float64Array.from(rhs), fixed);
    norm = Math.sqrt(y.reduce((s, v) => s + v * v, 0));
    if (norm === 0) return null;
    for (let i = 0; i < y.length; i++) y[i] = (y[i] ?? 0) / norm;
    const ky = new Float64Array(y.length);
    system.matvec(y, ky);
    const kgy = new Float64Array(y.length);
    kgMatvec(y, kgy);
    let numerator = 0;
    let denominator = 0;
    for (let i = 0; i < y.length; i++) {
      numerator += (y[i] ?? 0) * (ky[i] ?? 0);
      denominator += -(y[i] ?? 0) * (kgy[i] ?? 0);
    }
    lambda = denominator > 0 ? numerator / denominator : null;
    x = y;
    if (lambda === null) break;
  }
  return lambda !== null && Number.isFinite(lambda) ? lambda : null;
}

export function shapeOptimisation(
  grid: Grid,
  displacement: Float64Array,
  eMpa: number,
  nu: number,
  study: CadSimulationStudy,
) {
  const stresses = elementStress(grid, displacement, eMpa, nu);
  const energy = stresses.map((s) => {
    const strainEnergy = 0.5 * s.stress.reduce((sum, v, i) => sum + v * (s.strain[i] ?? 0), 0);
    return Math.max(strainEnergy, 0);
  });
  const target = study.massTargetFraction ?? 0.7;
  const sorted = [...energy].sort((a, b) => b - a);
  const keepCount = Math.max(1, Math.round(sorted.length * target));
  const threshold = sorted[keepCount - 1] ?? 0;
  const maxEnergy = sorted[0] || 1;
  const densities = energy.map((value) => {
    const preserve = (study.preserveSelectors ?? []).some((selector) => {
      const nodes = new Set(selectNodes(grid, selector));
      return grid.elements[energy.indexOf(value)]?.some((n) => nodes.has(n));
    });
    if (preserve) return 1;
    return value >= threshold ? clamp(0.3 + 0.7 * (value / maxEnergy), 0.3, 1) : 0.05;
  });
  const massFraction = densities.reduce((s, v) => s + v, 0) / Math.max(densities.length, 1);
  return {
    densities,
    massFraction,
    massSavingPercent: (1 - massFraction) * 100,
    targetFraction: target,
  };
}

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
              (ke[r * 8 + c] ?? 0) +
              k *
                ((dN[r]?.[0] ?? 0) * (dN[c]?.[0] ?? 0) +
                  (dN[r]?.[1] ?? 0) * (dN[c]?.[1] ?? 0) +
                  (dN[r]?.[2] ?? 0) * (dN[c]?.[2] ?? 0)) *
                detJ;
      }
  const diag = new Float64Array(nodeCount);
  for (const nodes of grid.elements)
    for (let n = 0; n < 8; n++)
      diag[nodes[n] ?? 0] = (diag[nodes[n] ?? 0] ?? 0) + (ke[n * 8 + n] ?? 0);
  const system: LinearSystem = {
    size: nodeCount,
    diag,
    matvec: (x, out) => {
      out.fill(0);
      for (const nodes of grid.elements) {
        const local = nodes.map((n) => x[n]);
        for (let r = 0; r < 8; r++) {
          let s = 0;
          for (let c = 0; c < 8; c++) s += (ke[r * 8 + c] ?? 0) * (local[c] ?? 0);
          out[nodes[r] ?? 0] = (out[nodes[r] ?? 0] ?? 0) + s;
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
      for (const n of nodes) rhs[n] = (rhs[n] ?? 0) + total / Math.max(nodes.length, 1);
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
      for (const n of nodes) capacitance[n] = (capacitance[n] ?? 0) + (rhoCp * elementVolume) / 8;
    const steps = study.timeSteps ?? 10;
    const dt = (study.durationS ?? 60) / steps;
    temperature = new Float64Array(nodeCount).fill(ambient);
    for (const [dof, value] of fixed) temperature[dof] = value;
    for (let step = 1; step <= steps; step++) {
      const stepSystem: LinearSystem = {
        size: nodeCount,
        diag: Float64Array.from(diag, (v, i) => v + (capacitance[i] ?? 0) / dt),
        matvec: (x, out) => {
          system.matvec(x, out);
          for (let i = 0; i < nodeCount; i++)
            out[i] = (out[i] ?? 0) + ((capacitance[i] ?? 0) / dt) * (x[i] ?? 0);
        },
      };
      const stepRhs = Float64Array.from(
        rhs,
        (v, i) => v + ((capacitance[i] ?? 0) / dt) * (temperature[i] ?? 0),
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
        grad[a] = (grad[a] ?? 0) + (dN[n]?.[a] ?? 0) * (temperature[nodes[n] ?? 0] ?? 0);
    maxFlux = Math.max(maxFlux, k * Math.hypot(...grad));
  }
  return { temperature, maxFlux, history };
}

/** Probe the solved field at the node nearest a point. */
export function probeResult(result: CadSimulationResult, point: [number, number, number]) {
  let best = -1;
  let bestDistance = Infinity;
  for (let n = 0; n < result.nodePositions.length / 3; n++) {
    const d = Math.hypot(
      (result.nodePositions[n * 3] ?? 0) - point[0],
      (result.nodePositions[n * 3 + 1] ?? 0) - point[1],
      (result.nodePositions[n * 3 + 2] ?? 0) - point[2],
    );
    if (d < bestDistance) {
      bestDistance = d;
      best = n;
    }
  }
  // Element containing/nearest the point for stress values.
  let bestElement = -1;
  let bestElementDistance = Infinity;
  for (let e = 0; e < result.elementCentres.length / 3; e++) {
    const d = Math.hypot(
      (result.elementCentres[e * 3] ?? 0) - point[0],
      (result.elementCentres[e * 3 + 1] ?? 0) - point[1],
      (result.elementCentres[e * 3 + 2] ?? 0) - point[2],
    );
    if (d < bestElementDistance) {
      bestElementDistance = d;
      bestElement = e;
    }
  }
  return {
    node: best,
    position: [
      result.nodePositions[best * 3],
      result.nodePositions[best * 3 + 1],
      result.nodePositions[best * 3 + 2],
    ] as [number, number, number],
    displacementMm: result.displacementMagnitude?.[best] ?? null,
    temperatureC: result.temperatures?.[best] ?? null,
    vonMisesMpa: bestElement >= 0 ? (result.vonMisesMpa?.[bestElement] ?? null) : null,
    safetyFactor: bestElement >= 0 ? (result.safetyFactor?.[bestElement] ?? null) : null,
  };
}

/** Compare two study results (headline deltas). */
export function compareResults(a: CadSimulationResult, b: CadSimulationResult) {
  const delta = (x?: number | undefined, y?: number) =>
    x !== undefined && y !== undefined ? y - x : null;
  return {
    maxVonMisesMpa: {
      a: a.maxVonMisesMpa ?? null,
      b: b.maxVonMisesMpa ?? null,
      delta: delta(a.maxVonMisesMpa, b.maxVonMisesMpa),
    },
    maxDisplacementMm: {
      a: a.maxDisplacementMm ?? null,
      b: b.maxDisplacementMm ?? null,
      delta: delta(a.maxDisplacementMm, b.maxDisplacementMm),
    },
    minSafetyFactor: {
      a: a.minSafetyFactor ?? null,
      b: b.minSafetyFactor ?? null,
      delta: delta(a.minSafetyFactor, b.minSafetyFactor),
    },
    maxTemperatureC: {
      a: a.maxTemperatureC ?? null,
      b: b.maxTemperatureC ?? null,
      delta: delta(a.maxTemperatureC, b.maxTemperatureC),
    },
  };
}

export function studyMaterial(design: CadDesign, study: CadSimulationStudy): CadPhysicalMaterial {
  const material = study.materialId ? findMaterial(design, study.materialId) : bodyMaterial(design);
  if (!material) {
    throw new Error(
      'simulation needs a physical material: assign one in Materials (§10) or set study.materialId',
    );
  }
  return material;
}
