import type { CadRecomputeResult } from '@dockflow/plugin-cad/functions/cad-types';
import { type PreparedDesign } from './shared';

/** Merge history warnings / rolled-back / warning states into a result. */
export function withHistoryStates(
  result: CadRecomputeResult,
  prepared: PreparedDesign,
): CadRecomputeResult {
  const states = [...result.featureStates];
  for (const warning of prepared.warningFeatureIds) {
    if (!states.some((state) => state.featureId === warning.featureId)) {
      states.push({ featureId: warning.featureId, status: 'warning', message: warning.message });
    }
  }
  for (const featureId of prepared.rolledBackFeatureIds) {
    states.push({ featureId, status: 'rolled-back' });
  }
  return {
    ...result,
    featureStates: states,
    warnings: [
      ...prepared.warnings,
      ...prepared.warningFeatureIds.map((warning) => warning.message),
      ...(prepared.rolledBackFeatureIds.length > 0
        ? [`timeline marker rolled back ${prepared.rolledBackFeatureIds.length} feature(s)`]
        : []),
    ],
  };
}
