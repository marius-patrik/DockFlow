import type {
  CadDesign,
  CadGenerativeManufacturing,
  CadGenerativeMethod,
  CadGenerativeOutcome,
  CadGenerativeStudy,
  CadPhysicalMaterial,
  CadPrimitiveFeature,
  CadSimulationSelector,
  CadSimulationStudy,
} from './cad-types';
import { findMaterial } from './materials';
import { solveSimulation } from './simulation';

/**
 * Generative design engine (Fusion parity §12): SIMP topology
 * optimisation over the §11 voxel FEA stack. Each outcome is one
 * material candidate × one manufacturing constraint set; load cases
 * share the simulation setup (loads/constraints/selectors). Preserve
 * geometry stays solid, obstacle geometry stays void. Manufacturing
 * constraints act as sensitivity filters/projections: additive
 * overhang support along the build direction, milling tool-access
 * reachability + minimum tool radius smoothing, casting/die draw
 * monotonicity (no undercuts along the draw direction). Pure and
 * server-side, so agents via `cad.generative*` MCP tools get exactly
 * the human's outcomes. Units: mm, N, MPa, g.
 */

export const GENERATIVE_METHODS: CadGenerativeMethod[] = [
  'additive',
  'milling-3axis',
  'milling-5axis',
  'casting',
  'die-casting',
  'unrestricted',
];

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));

export function normalizeGenerativeStudy(study: CadGenerativeStudy): CadGenerativeStudy {
  return {
    ...study,
    divisions: Math.round(clamp(study.divisions ?? 8, 3, 12)),
    iterations: Math.round(clamp(study.iterations ?? 6, 1, 20)),
    safetyFactorTarget: clamp(study.safetyFactorTarget ?? 2, 0.1, 100),
    massTargetFraction: clamp(study.massTargetFraction ?? 0.5, 0.05, 1),
    preserveSelectors: (study.preserveSelectors ?? []).slice(0, 50),
    obstacleSelectors: (study.obstacleSelectors ?? []).slice(0, 50),
    loadCases: (study.loadCases ?? []).slice(0, 10),
    manufacturing: (study.manufacturing ?? []).slice(0, 6),
    materialCandidates: (study.materialCandidates ?? []).slice(0, 6),
  };
}

export type Vec3 = [number, number, number];

function dominantAxis(direction: Vec3 | undefined, fallback: Vec3): { axis: number; sign: number } {
  const d = direction ?? fallback;
  let axis = 0;
  for (let a = 1; a < 3; a++) if (Math.abs(d[a] ?? 0) > Math.abs(d[axis] ?? 0)) axis = a;
  return { axis, sign: (d[axis] ?? 0) < 0 ? -1 : 1 };
}

export interface GridIndex {
  coords: Array<[number, number, number]>;
  byCoord: Map<string, number>;
  counts: [number, number, number];
}

function gridIndex(centres: number[], size: Vec3): GridIndex {
  const min: Vec3 = [Infinity, Infinity, Infinity];
  for (let i = 0; i < centres.length; i += 3)
    for (let a = 0; a < 3; a++) min[a] = Math.min(min[a] ?? 0, centres[i + a] ?? 0);
  const coords: Array<[number, number, number]> = [];
  const byCoord = new Map<string, number>();
  const counts: [number, number, number] = [0, 0, 0];
  for (let i = 0, e = 0; i < centres.length; i += 3, e++) {
    const coord = [0, 1, 2].map((a) =>
      Math.max(
        0,
        Math.round(((centres[i + a] ?? 0) - (min[a] ?? 0)) / Math.max(size[a] ?? 0, 1e-9)),
      ),
    ) as [number, number, number];
    coords.push(coord);
    byCoord.set(coord.join(','), e);
    for (let a = 0; a < 3; a++) counts[a] = Math.max(counts[a] ?? 0, (coord[a] ?? 0) + 1);
  }
  return { coords, byCoord, counts };
}

function selectorMatches(
  selector: CadSimulationSelector,
  centre: Vec3,
  bounds: { min: Vec3; max: Vec3 },
  size: Vec3,
): boolean {
  if (selector.kind === 'all') return true;
  if (selector.kind === 'sphere') {
    const c = selector.centre ?? [0, 0, 0];
    return (
      Math.hypot(centre[0] - c[0], centre[1] - c[1], centre[2] - c[2]) <= (selector.radius ?? 0)
    );
  }
  const axis = clamp(selector.axis ?? 0, 0, 2);
  const target = (selector.side === 'max' ? bounds.max[axis] : bounds.min[axis]) ?? 0;
  return Math.abs((centre[axis] ?? 0) - target) <= (size[axis] ?? 0) * 0.75;
}

/** Manufacturing sensitivity filter; returns penalised sensitivities. */
export function manufacturingFilter(
  manufacturing: CadGenerativeManufacturing,
  densities: number[],
  sensitivities: number[],
  centres: number[],
  size: Vec3,
): number[] {
  const grid = gridIndex(centres, size);
  const out = [...sensitivities];
  const at = (coord: [number, number, number]) => grid.byCoord.get(coord.join(','));
  const shifted = (e: number, axis: number, delta: number, lateral: [number, number] = [0, 0]) => {
    const coord = [...grid.coords[e]!] as [number, number, number];
    coord[axis] = (coord[axis] ?? 0) + delta;
    const [other0 = 0, other1 = 1] = [0, 1, 2].filter((a) => a !== axis);
    coord[other0] = (coord[other0] ?? 0) + lateral[0];
    coord[other1] = (coord[other1] ?? 0) + lateral[1];
    return at(coord);
  };

  if (manufacturing.method === 'additive') {
    const { axis, sign } = dominantAxis(manufacturing.direction, [0, 0, 1]);
    const overhang = clamp(manufacturing.overhangAngleDeg ?? 45, 0, 90);
    const lateralReach = overhang >= 30 ? 1 : 0;
    for (let e = 0; e < densities.length; e++) {
      const layer =
        sign > 0
          ? grid.coords[e]![axis]!
          : (grid.counts[axis] ?? 0) - 1 - (grid.coords[e]?.[axis] ?? 0);
      if (layer === 0) continue;
      let support = 0;
      for (let u = -lateralReach; u <= lateralReach; u++)
        for (let v = -lateralReach; v <= lateralReach; v++) {
          const below = shifted(e, axis, -sign, [u, v]);
          if (below !== undefined) support = Math.max(support, densities[below] ?? 0);
        }
      if (support < 0.3) out[e] = (out[e] ?? 0) * 0.15;
    }
  } else if (manufacturing.method === 'casting' || manufacturing.method === 'die-casting') {
    const { axis, sign } = dominantAxis(manufacturing.direction, [0, 0, 1]);
    for (let e = 0; e < densities.length; e++) {
      // No undercut: material above a void along draw cannot release.
      const below = shifted(e, axis, -sign);
      if (below !== undefined && (densities[below] ?? 0) < 0.3) out[e] = (out[e] ?? 0) * 0.1;
    }
  } else if (manufacturing.method === 'milling-3axis' || manufacturing.method === 'milling-5axis') {
    const accesses = manufacturing.toolAccessDirections?.length
      ? manufacturing.toolAccessDirections
      : manufacturing.method === 'milling-3axis'
        ? [[0, 0, 1] as Vec3]
        : ([
            [0, 0, 1],
            [0, 0, -1],
            [1, 0, 0],
            [-1, 0, 0],
            [0, 1, 0],
            [0, -1, 0],
          ] as Vec3[]);
    for (let e = 0; e < densities.length; e++) {
      let reachable = false;
      for (const access of accesses) {
        const { axis, sign } = dominantAxis(access, [0, 0, 1]);
        let blocked = false;
        for (let step = 1; step < (grid.counts[axis] ?? 0); step++) {
          const next = shifted(e, axis, sign * step);
          if (next === undefined) break;
          if ((densities[next] ?? 0) > 0.7) {
            blocked = true;
            break;
          }
        }
        if (!blocked) {
          reachable = true;
          break;
        }
      }
      if (!reachable) out[e] = (out[e] ?? 0) * 0.1;
    }
    // Minimum tool radius: sensitivity smoothing over that radius.
    const radiusCells = Math.max(
      0,
      Math.round((manufacturing.minToolRadiusMm ?? 0) / Math.max(Math.min(...size), 1e-9)),
    );
    if (radiusCells > 0) {
      const smoothed = [...out];
      for (let e = 0; e < densities.length; e++) {
        let sum = 0;
        let count = 0;
        for (let dx = -radiusCells; dx <= radiusCells; dx++)
          for (let dy = -radiusCells; dy <= radiusCells; dy++)
            for (let dz = -radiusCells; dz <= radiusCells; dz++) {
              const n = at([
                (grid.coords[e]?.[0] ?? 0) + dx,
                (grid.coords[e]?.[1] ?? 0) + dy,
                (grid.coords[e]?.[2] ?? 0) + dz,
              ]);
              if (n !== undefined) {
                sum += out[n] ?? 0;
                count++;
              }
            }
        if (count) smoothed[e] = sum / count;
      }
      return smoothed;
    }
  }
  return out;
}

/** Share of kept (density > 0.5) material passing the method filter. */
function manufacturability(
  manufacturing: CadGenerativeManufacturing,
  densities: number[],
  centres: number[],
  size: Vec3,
): number {
  if (manufacturing.method === 'unrestricted') return 1;
  const ones = densities.map(() => 1);
  const filtered = manufacturingFilter(manufacturing, densities, ones, centres, size);
  let kept = 0;
  let passing = 0;
  densities.forEach((density, e) => {
    if (density > 0.5) {
      kept++;
      if ((filtered[e] ?? 0) > 0.5) passing++;
    }
  });
  return kept === 0 ? 1 : passing / kept;
}

function thumbnailSvg(densities: number[], centres: number[], size: Vec3): string {
  const grid = gridIndex(centres, size);
  const [nx, ny] = grid.counts;
  const projected = new Float64Array(nx * ny);
  densities.forEach((density, e) => {
    const [x, y] = grid.coords[e]!;
    projected[y * nx + x] = Math.max(projected[y * nx + x] ?? 0, density);
  });
  const cell = 8;
  const rects: string[] = [];
  for (let y = 0; y < ny; y++)
    for (let x = 0; x < nx; x++) {
      const value = projected[y * nx + x] ?? 0;
      if (value > 0.05)
        rects.push(
          `<rect x="${x * cell}" y="${(ny - 1 - y) * cell}" width="${cell}" height="${cell}" fill-opacity="${value.toFixed(2)}"/>`,
        );
    }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${nx * cell} ${ny * cell}" fill="currentColor">${rects.join('')}</svg>`;
}

export interface GenerativeInput {
  mesh: { positions: number[]; indices: number[] };
  design: CadDesign;
  study: CadGenerativeStudy;
  /** Called after each outcome (job progress / cancellation). */
  onOutcome?: (done: number, total: number) => boolean;
}

function loadCaseStudy(
  study: CadGenerativeStudy,
  loadCase: CadGenerativeStudy['loadCases'][number],
  materialId: string,
): CadSimulationStudy {
  return {
    id: `${study.id}-${loadCase.id}`,
    name: loadCase.name,
    type: 'static',
    materialId,
    divisions: study.divisions,
    loads: loadCase.loads,
    constraints: loadCase.constraints,
  };
}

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

export interface GenerativeOutcomeFilter {
  maxMassGrams?: number | undefined;
  materialId?: string | undefined;
  method?: CadGenerativeMethod | undefined;
  minSafetyFactor?: number | undefined;
}

export function filterOutcomes(
  outcomes: CadGenerativeOutcome[],
  filter: GenerativeOutcomeFilter,
): CadGenerativeOutcome[] {
  return outcomes.filter(
    (outcome) =>
      (filter.maxMassGrams === undefined || outcome.massGrams <= filter.maxMassGrams) &&
      (!filter.materialId || outcome.materialId === filter.materialId) &&
      (!filter.method || outcome.method === filter.method) &&
      (filter.minSafetyFactor === undefined || outcome.minSafetyFactor >= filter.minSafetyFactor),
  );
}

/** Mass vs stiffness vs cost scatter points for outcome comparison. */
export function outcomeScatter(outcomes: CadGenerativeOutcome[]) {
  return outcomes.map((outcome) => ({
    outcomeId: outcome.id,
    materialId: outcome.materialId,
    method: outcome.method,
    massGrams: outcome.massGrams,
    stiffnessNPerMm: outcome.stiffnessNPerMm,
    estimatedCost: outcome.estimatedCost,
    minSafetyFactor: outcome.minSafetyFactor,
  }));
}

/**
 * Outcome → editable solid: kept voxels (density ≥ threshold) merged
 * into run-length box primitive features along X, grouped in the
 * timeline. Voxel-derived (not surface-fitted B-rep); every box is a
 * normal editable feature.
 */
export function outcomeToFeatures(
  outcome: CadGenerativeOutcome,
  threshold = 0.5,
  idPrefix = 'generative',
): CadPrimitiveFeature[] {
  const size = outcome.elementSizeMm;
  const grid = gridIndex(outcome.elementCentres, size);
  const rows = new Map<string, Array<{ x: number; centre: Vec3 }>>();
  outcome.densities.forEach((density, e) => {
    if (density < threshold) return;
    const [x, y, z] = grid.coords[e]!;
    const key = `${y},${z}`;
    const row = rows.get(key) ?? [];
    row.push({
      x,
      centre: [
        outcome.elementCentres[e * 3] ?? 0,
        outcome.elementCentres[e * 3 + 1] ?? 0,
        outcome.elementCentres[e * 3 + 2] ?? 0,
      ],
    });
    rows.set(key, row);
  });
  const features: CadPrimitiveFeature[] = [];
  for (const row of rows.values()) {
    row.sort((a, b) => a.x - b.x);
    let runStart = row[0]!;
    let previous = row[0]!;
    const flush = () => {
      const length = previous.x - runStart.x + 1;
      features.push({
        id: `${idPrefix}-${features.length + 1}`,
        kind: 'primitive',
        name: `Generative ${outcome.method} ${features.length + 1}`,
        shape: 'box',
        size: [length * size[0], size[1], size[2]],
        origin: [
          (runStart.centre[0] + previous.centre[0]) / 2,
          runStart.centre[1],
          runStart.centre[2],
        ],
        operation: features.length === 0 ? 'new' : 'join',
      });
    };
    for (const cell of row.slice(1)) {
      if (cell.x === previous.x + 1) {
        previous = cell;
      } else {
        flush();
        runStart = cell;
        previous = cell;
      }
    }
    flush();
  }
  return features.slice(0, 2000);
}
