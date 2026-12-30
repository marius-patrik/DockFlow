import type { CadSimulationResult } from '../../cad-types';
import { applyLoads } from './apply-loads';
import { bucklingFactor } from './buckling-factor';
import { buildGrid } from './build-grid';
import { clamp } from './clamp';
import { connectorSprings } from './connector-springs';
import { constraintDofs } from './constraint-dofs';
import { elementStiffness } from './element-stiffness';
import { elementStress } from './element-stress';
import { fatigueLifeCycles } from './fatigue-life-cycles';
import { finishStatic } from './finish-static';
import { makeSystem } from './make-system';
import { modalFrequencies } from './modal-frequencies';
import { normalizeStudy } from './normalize-study';
import { num } from './num';
import { shapeOptimisation } from './shape-optimisation';
import type { SimulationInput } from './simulation-types';
import { solveCg } from './solve-cg';
import { solveThermal } from './solve-thermal';
import { strainMatrix } from './strain-matrix';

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
          rhs[num(nodes, n) * 3 + a] =
            num(rhs, num(nodes, n) * 3 + a) + num(B, a * 24 + n * 3 + a) * stress0 * elementVolume;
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
        if (Math.abs(target - num(elementScale, e)) > 0.01) changed = true;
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
