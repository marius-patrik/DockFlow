import { round } from './round';
import { CAD_FEATURE_MATRIX, CAD_FIXTURES, CAD_HARNESSES } from './verification-fixtures';

export function verificationCatalogue() {
  return {
    harnesses: CAD_HARNESSES,
    fixtures: CAD_FIXTURES.map((fixture) => ({
      id: fixture.id,
      name: fixture.name,
      reference: fixture.reference,
      relTol: fixture.relTol,
      derivation: fixture.derivation,
    })),
    featureMatrix: CAD_FEATURE_MATRIX.map((entry) => ({
      kind: entry.kind,
      expectedVolume: round(entry.expectedVolume),
      relTol: entry.relTol,
      derivation: entry.derivation,
    })),
  };
}
