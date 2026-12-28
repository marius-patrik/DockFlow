import { describe, expect, test } from 'bun:test';
import { profileProbePlan, summariseProfileProbes } from '../../scripts/geometry-probe-profiles';
import { VISUAL_PROFILE_IDS } from '../../scripts/visual-regression';

describe('geometry probe per-profile plan (TODO row 75)', () => {
  test('default plan probes every built-in profile', () => {
    expect(profileProbePlan([])).toEqual([...VISUAL_PROFILE_IDS]);
    expect(profileProbePlan(['http://127.0.0.1:5173/'])).toEqual([...VISUAL_PROFILE_IDS]);
  });

  test('--profile narrows the plan to that profile', () => {
    expect(profileProbePlan(['--profile', 'macos'])).toEqual(['macos']);
  });

  test('aggregate sums counts and passes when every profile measured clean', () => {
    const total = summariseProfileProbes([
      { profileId: 'dockflow', pass: 10, warn: 1, fail: 0, info: 2, measurements: 13 },
      { profileId: 'macos', pass: 8, warn: 0, fail: 0, info: 1, measurements: 9 },
    ]);
    expect(total).toEqual({ pass: 18, warn: 1, fail: 0, info: 3, measurements: 22, ok: true });
  });

  test('aggregate reports the failing profile counts in the total', () => {
    const total = summariseProfileProbes([
      { profileId: 'dockflow', pass: 10, warn: 0, fail: 0, info: 0, measurements: 10 },
      { profileId: 'windows-xp', pass: 7, warn: 0, fail: 2, info: 0, measurements: 9 },
    ]);
    expect(total.fail).toBe(2);
    expect(total.ok).toBe(false);
  });
});
