import { goldenHash } from './golden-hash';
import { normalizeGolden } from './normalize-golden';
import type { GoldenComparison } from './round-trip';

export function compareGolden(
  name: string,
  expectedRaw: string,
  actualRaw: string,
): GoldenComparison {
  const expected = normalizeGolden(expectedRaw);
  const actual = normalizeGolden(actualRaw);
  const expectedLines = expected.split('\n');
  const actualLines = actual.split('\n');
  let firstDifferenceLine: number | null = null;
  for (let i = 0; i < Math.max(expectedLines.length, actualLines.length); i++) {
    if (expectedLines[i] !== actualLines[i]) {
      firstDifferenceLine = i + 1;
      break;
    }
  }
  return {
    name,
    match: expected === actual,
    expectedHash: goldenHash(expected),
    actualHash: goldenHash(actual),
    firstDifferenceLine,
  };
}
