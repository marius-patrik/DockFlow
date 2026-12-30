import type { CadMassProperties } from '../../cad-types';
import { numericCheck } from './numeric-check';
import type { CadFeatureMatrixEntry, CadVerificationCheck } from './verification-fixtures';

/** Feature-matrix check for one entry against its recompute mass. */
export function compareFeatureMatrix(
  entry: CadFeatureMatrixEntry,
  mass: CadMassProperties,
): CadVerificationCheck {
  return numericCheck({
    id: `feature-matrix.${entry.kind}`,
    harness: 'feature-matrix',
    label: `Feature ${entry.kind} volume`,
    expected: entry.expectedVolume,
    actual: mass.volume,
    relTol: entry.relTol,
    detail: entry.derivation,
  });
}
