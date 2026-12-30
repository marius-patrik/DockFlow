import { FIDELITY_DEVIATIONS, type FidelityFeature, type FidelityOutcome } from './file-formats';

export function fidelityOutcome(formatId: string, feature: FidelityFeature): FidelityOutcome {
  return FIDELITY_DEVIATIONS[formatId]?.[feature] ?? 'preserved';
}
