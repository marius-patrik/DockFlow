import type { CadGenerativeOutcome } from '../cad-types';
import type { GenerativeOutcomeFilter } from './generative';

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
