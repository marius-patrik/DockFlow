import type { CadMassProperties } from '../../cad-types';
import { numericCheck } from './numeric-check';
import { round } from './round';
import type { CadFixture, CadVerificationCheck } from './verification-fixtures';

/** Mass-properties harness: computed vs analytic reference per fixture. */
export function compareMassProperties(
  fixture: CadFixture,
  mass: CadMassProperties,
): CadVerificationCheck[] {
  const checks = [
    numericCheck({
      id: `mass.${fixture.id}.volume`,
      harness: 'mass',
      label: `${fixture.name} volume`,
      expected: fixture.reference.volume,
      actual: mass.volume,
      relTol: fixture.relTol,
      detail: fixture.derivation,
    }),
    numericCheck({
      id: `mass.${fixture.id}.area`,
      harness: 'mass',
      label: `${fixture.name} area`,
      expected: fixture.reference.area,
      actual: mass.area,
      relTol: fixture.relTol,
      detail: fixture.derivation,
    }),
  ];
  const axes = ['x', 'y', 'z'] as const;
  axes.forEach((axis, index) => {
    const expected = fixture.reference.centroid[index] ?? 0;
    const actual = mass.centroid[index] ?? 0;
    checks.push({
      id: `mass.${fixture.id}.centroid-${axis}`,
      harness: 'mass',
      label: `${fixture.name} centroid ${axis}`,
      pass: Math.abs(actual - expected) <= fixture.centroidTolMm,
      expected: round(expected),
      actual: round(actual),
      tolerance: `±${fixture.centroidTolMm} mm`,
      detail: fixture.derivation,
    });
  });
  return checks;
}
