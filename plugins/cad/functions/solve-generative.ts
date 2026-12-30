import type {
  CadGenerativeManufacturing,
  CadGenerativeOutcome,
  CadGenerativeStudy,
  CadPhysicalMaterial,
} from '../cad-types';
import { findMaterial } from './find-material';
import type { GenerativeInput, Vec3 } from './generative';
import { clamp } from './generative-clamp';
import { loadCaseStudy } from './generative-load-case-study';
import { manufacturability } from './generative-manufacturability';
import { selectorMatches } from './generative-selector-matches';
import { thumbnailSvg } from './generative-thumbnail-svg';
import { manufacturingFilter } from './manufacturing-filter';
import { normalizeGenerativeStudy } from './normalize-generative-study';
import { solveSimulation } from './simulation';

function solveOutcome(
  input: GenerativeInput,
  study: CadGenerativeStudy,
  material: CadPhysicalMaterial,
  costPerKg: number,
  manufacturing: CadGenerativeManufacturing,
): CadGenerativeOutcome {
  const warnings: string[] = [];
  const loadCases = study.loadCases.length
    ? study.loadCases
    : [
        {
          id: 'default',
          name: 'Default load case',
          loads: [
            {
              id: 'load',
              kind: 'force' as const,
              selector: { kind: 'face' as const, axis: 0, side: 'max' as const },
              vector: [0, 0, -100] as Vec3,
            },
          ],
          constraints: [
            {
              id: 'fix',
              kind: 'fixed' as const,
              selector: { kind: 'face' as const, axis: 0, side: 'min' as const },
            },
          ],
        },
      ];
  if (!study.loadCases.length) warnings.push('no load cases defined; default cantilever case used');

  // Probe solve establishes the element grid.
  const probe = solveSimulation({
    mesh: input.mesh,
    material,
    study: loadCaseStudy(study, loadCases[0]!, material.id),
  });
  const centres = probe.elementCentres;
  const size = probe.mesh.elementSizeMm;
  const count = centres.length / 3;
  const bounds = {
    min: [Infinity, Infinity, Infinity] as Vec3,
    max: [-Infinity, -Infinity, -Infinity] as Vec3,
  };
  for (let i = 0; i < centres.length; i += 3)
    for (let a = 0; a < 3; a++) {
      bounds.min[a] = Math.min(bounds.min[a] ?? 0, centres[i + a] ?? 0);
      bounds.max[a] = Math.max(bounds.max[a] ?? 0, centres[i + a] ?? 0);
    }
  const preserve = new Array<boolean>(count).fill(false);
  const obstacle = new Array<boolean>(count).fill(false);
  for (let e = 0; e < count; e++) {
    const centre: Vec3 = [centres[e * 3] ?? 0, centres[e * 3 + 1] ?? 0, centres[e * 3 + 2] ?? 0];
    preserve[e] = (study.preserveSelectors ?? []).some((s) =>
      selectorMatches(s, centre, bounds, size),
    );
    obstacle[e] =
      !preserve[e] &&
      (study.obstacleSelectors ?? []).some((s) => selectorMatches(s, centre, bounds, size));
  }
  if (preserve.some(Boolean) && obstacle.some(Boolean))
    warnings.push('preserve geometry wins where preserve and obstacle selectors overlap');

  let target = study.massTargetFraction ?? 0.5;
  let densities = new Array<number>(count).fill(target);
  densities = densities.map((d, e) => (preserve[e] ? 1 : obstacle[e] ? 0.001 : d));
  let lastResult = probe;
  const iterations = study.iterations ?? 6;
  for (let iteration = 0; iteration < iterations; iteration++) {
    const sensitivities = new Array<number>(count).fill(0);
    for (const loadCase of loadCases) {
      const result = solveSimulation({
        mesh: input.mesh,
        material,
        study: loadCaseStudy(study, loadCase, material.id),
        elementScales: densities.map((d) => Math.max(d, 0.001) ** 3),
      });
      lastResult = result;
      const vm = result.vonMisesMpa ?? [];
      for (let e = 0; e < count; e++) {
        // Strain-energy density proxy; SIMP sensitivity ∝ p·ρ^(p-1)·u_e.
        const energy = (vm[e] ?? 0) ** 2 / Math.max(material.youngsModulus * 1000, 1);
        sensitivities[e] =
          (sensitivities[e] ?? 0) + 3 * Math.max(densities[e] ?? 0, 0.001) ** 2 * energy;
      }
    }
    const filtered = manufacturingFilter(manufacturing, densities, sensitivities, centres, size);
    const mean =
      filtered.reduce((sum, v) => sum + v, 0) / Math.max(filtered.filter((v) => v > 0).length, 1);
    // Optimality-criteria update with move limit, then volume rescale.
    let next = densities.map((density, e) => {
      if (preserve[e]) return 1;
      if (obstacle[e]) return 0.001;
      const ratio = mean > 0 ? Math.sqrt(Math.max(filtered[e] ?? 0, 0) / mean) : 1;
      return clamp(
        density * clamp(ratio, 0.5, 2),
        Math.max(0.001, density - 0.2),
        Math.min(1, density + 0.2),
      );
    });
    for (let pass = 0; pass < 24; pass++) {
      const fraction = next.reduce((sum, v) => sum + v, 0) / count;
      if (Math.abs(fraction - target) < 0.002) break;
      const factor = clamp(target / Math.max(fraction, 1e-6), 0.7, 1.4);
      next = next.map((density, e) =>
        preserve[e] ? 1 : obstacle[e] ? 0.001 : clamp(density * factor, 0.001, 1),
      );
    }
    densities = next;
    // Minimise-mass objective: relax/tighten volume toward the safety target.
    if (study.objective === 'minimise-mass' && iteration === iterations - 2) {
      const vm = lastResult.vonMisesMpa ?? [];
      const physicalMax = Math.max(
        ...vm.map((value, e) => value / Math.max(densities[e] ?? 0, 0.2) ** 2),
        0,
      );
      const safety = physicalMax > 0 ? material.yieldStrength / physicalMax : Infinity;
      const wanted = study.safetyFactorTarget ?? 2;
      if (Number.isFinite(safety) && safety > 0)
        target = clamp(target * clamp(wanted / safety, 0.6, 1.4), 0.05, 1);
    }
  }

  const final = solveSimulation({
    mesh: input.mesh,
    material,
    study: loadCaseStudy(study, loadCases[0]!, material.id),
    elementScales: densities.map((d) => Math.max(d, 0.001) ** 3),
  });
  const elementVolume = size[0] * size[1] * size[2];
  const volumeMm3 = densities.reduce((sum, d) => sum + d, 0) * elementVolume;
  const massGrams = (volumeMm3 / 1000) * material.density;
  const vm = final.vonMisesMpa ?? [];
  const physicalVm = vm.map((value, e) => value / Math.max(densities[e] ?? 0, 0.2) ** 2);
  const maxVonMisesMpa = Math.max(...physicalVm, 0);
  const totalLoad = loadCases[0]!.loads.reduce(
    (sum, load) => sum + (load.vector ? Math.hypot(...load.vector) : (load.magnitude ?? 0)),
    0,
  );
  const maxDisplacementMm = final.maxDisplacementMm ?? 0;
  return {
    id: `${study.id}:${material.id}:${manufacturing.method}`,
    studyId: study.id,
    materialId: material.id,
    materialName: material.name,
    method: manufacturing.method,
    densities,
    elementCentres: centres,
    elementSizeMm: size,
    vonMisesMpa: physicalVm,
    massGrams,
    volumeMm3,
    massFraction: densities.reduce((sum, d) => sum + d, 0) / Math.max(count, 1),
    stiffnessNPerMm: maxDisplacementMm > 0 ? totalLoad / maxDisplacementMm : 0,
    maxDisplacementMm,
    maxVonMisesMpa,
    minSafetyFactor: maxVonMisesMpa > 0 ? material.yieldStrength / maxVonMisesMpa : Infinity,
    estimatedCost: (massGrams / 1000) * costPerKg,
    manufacturability: manufacturability(manufacturing, densities, centres, size),
    thumbnailSvg: thumbnailSvg(densities, centres, size),
    warnings: [...warnings, ...final.warnings],
  };
}

/** Solve every material × manufacturing outcome. Pure; server wraps it. */
export function solveGenerative(input: GenerativeInput): CadGenerativeOutcome[] {
  const study = normalizeGenerativeStudy(input.study);
  const candidates = study.materialCandidates.length
    ? study.materialCandidates
    : [{ materialId: input.design.bodyMaterialId ?? 'aluminium-6061', costPerKg: 10 }];
  const manufacturing = study.manufacturing.length
    ? study.manufacturing
    : [{ id: 'unrestricted', method: 'unrestricted' as const }];
  const total = candidates.length * manufacturing.length;
  const outcomes: CadGenerativeOutcome[] = [];
  for (const candidate of candidates) {
    const material = findMaterial(input.design, candidate.materialId);
    if (!material) throw new Error(`unknown material candidate ${candidate.materialId}`);
    for (const method of manufacturing) {
      outcomes.push(solveOutcome(input, study, material, candidate.costPerKg ?? 10, method));
      if (input.onOutcome && !input.onOutcome(outcomes.length, total)) return outcomes;
    }
  }
  // Rank: objective first, then safety, then cost.
  return outcomes.sort((a, b) =>
    study.objective === 'maximise-stiffness'
      ? b.stiffnessNPerMm - a.stiffnessNPerMm || a.estimatedCost - b.estimatedCost
      : a.massGrams - b.massGrams || b.minSafetyFactor - a.minSafetyFactor,
  );
}
