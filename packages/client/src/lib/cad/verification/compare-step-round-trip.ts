import type { CadMassProperties } from '../../cad-types';
import { numericCheck } from './numeric-check';
import type { CadVerificationCheck } from './verification-fixtures';

/** STEP round-trip harness: export → re-import mass/topology comparison. */
export function compareStepRoundTrip(
  before: CadMassProperties,
  after: CadMassProperties,
): CadVerificationCheck[] {
  const checks = [
    numericCheck({
      id: 'step.volume',
      harness: 'step',
      label: 'STEP round-trip volume',
      expected: before.volume,
      actual: after.volume,
      relTol: 0.001,
      detail: 'export → re-import, analytic solid preserved',
    }),
    numericCheck({
      id: 'step.area',
      harness: 'step',
      label: 'STEP round-trip area',
      expected: before.area,
      actual: after.area,
      relTol: 0.001,
      detail: 'surface area preserved (topology proxy with bbox)',
    }),
  ];
  const span = (mass: CadMassProperties, axis: number) =>
    (mass.bbox.max[axis] ?? 0) - (mass.bbox.min[axis] ?? 0);
  (['x', 'y', 'z'] as const).forEach((axis, index) => {
    checks.push(
      numericCheck({
        id: `step.bbox-${axis}`,
        harness: 'step',
        label: `STEP round-trip bbox ${axis} span`,
        expected: span(before, index),
        actual: span(after, index),
        relTol: 0.001,
        detail: 'bounding box preserved on every axis',
      }),
    );
  });
  return checks;
}
