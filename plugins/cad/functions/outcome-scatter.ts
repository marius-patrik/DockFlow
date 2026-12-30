import type { CadGenerativeOutcome } from '../cad-types';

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
