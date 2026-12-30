import type { CadGenerativeStudy } from '../cad-types';
import { clamp } from './generative-clamp';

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
