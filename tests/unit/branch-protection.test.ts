import { describe, expect, test } from 'bun:test';
import { missingChecks, REQUIRED_CHECKS } from '../../scripts/branch-protection';

describe('branch protection required checks', () => {
  test('full gate set has no missing checks', () => {
    expect(missingChecks([...REQUIRED_CHECKS])).toEqual([]);
  });

  test('up-to-date-only dev reports the five gates missing', () => {
    expect(missingChecks(['Up to date with base'])).toEqual([
      'Verify',
      'Typecheck',
      'Lint',
      'Format',
      'Dead code',
    ]);
  });
});
