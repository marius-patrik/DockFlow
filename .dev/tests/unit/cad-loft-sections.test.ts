import { describe, expect, test } from 'bun:test';
import { type LoftVec3, loftSections } from '../../../packages/client/src/lib/cad/loft-sections';

const square = (z: number, half = 10): LoftVec3[] => [
  [-half, -half, z],
  [half, -half, z],
  [half, half, z],
  [-half, half, z],
];

describe('cad loft sections (PLAN 36)', () => {
  test('ruled loft interpolates linearly and keeps profiles verbatim', () => {
    const result = loftSections({
      profiles: [square(0), square(20, 20)],
      ruled: true,
      stationsPerSpan: 1,
    });
    expect(result.warnings).toEqual([]);
    expect(result.sections).toHaveLength(3);
    expect(result.profileSectionIndexes).toEqual([0, 2]);
    expect(result.sections[0]).toEqual(square(0));
    expect(result.sections[2]).toEqual(square(20, 20));
    expect(result.sections[1]?.[0]).toEqual([-15, -15, 10]);
  });

  test('profiles resample to a common arc-length point count', () => {
    const result = loftSections({
      profiles: [
        [
          [0, 0, 0],
          [10, 0, 0],
        ],
        [
          [0, 0, 10],
          [5, 5, 10],
          [10, 0, 10],
        ],
      ],
      ruled: true,
      stationsPerSpan: 0,
    });
    expect(result.profilePointCount).toBe(3);
    expect(result.sections[0]?.[1]).toEqual([5, 0, 0]);
  });

  test('smooth loft overshoots where ruled does not; end conditions change it', () => {
    const profiles = [square(0), square(10), square(20, 30)];
    const ruled = loftSections({ profiles, ruled: true, stationsPerSpan: 3 });
    const free = loftSections({ profiles, stationsPerSpan: 3 });
    const tangent = loftSections({
      profiles,
      stationsPerSpan: 3,
      startCondition: 'tangent',
      startTangent: [0, 0, 1],
      startTangentMagnitude: 40,
    });
    const midZ = (r: typeof ruled) => r.sections[2]?.[0]?.[2] ?? 0;
    expect(midZ(ruled)).toBe(5);
    expect(midZ(free)).not.toBe(5);
    expect(midZ(tangent)).not.toBe(midZ(free));
    // Profiles themselves are exact in every mode.
    for (const result of [ruled, free, tangent]) {
      expect(result.sections[0]).toEqual(square(0));
      expect(result.profileSectionIndexes).toEqual([0, 4, 8]);
    }
  });

  test('ruled loft warns that end conditions are ignored', () => {
    const result = loftSections({
      profiles: [square(0), square(10)],
      ruled: true,
      startCondition: 'smooth',
    });
    expect(result.warnings.some((w) => w.includes('ruled'))).toBe(true);
  });

  test('guide rail pulls interior sections, never the profiles, and reports misses', () => {
    const rail: LoftVec3[] = [
      [-10, -10, 0],
      [-30, -10, 10],
      [-10, -10, 20],
    ];
    const result = loftSections({
      profiles: [square(0), square(20)],
      ruled: true,
      stationsPerSpan: 1,
      guideRails: [{ id: 'rail-1', points: rail, anchorU: 0, falloffPoints: 0 }],
    });
    expect(result.rails).toEqual([{ id: 'rail-1', anchorIndex: 0, maxProfileDeviation: 0 }]);
    expect(result.sections[0]).toEqual(square(0));
    expect(result.sections[1]?.[0]).toEqual([-30, -10, 10]);
    expect(result.sections[1]?.[1]).toEqual([10, -10, 10]);

    const missing = loftSections({
      profiles: [square(0), square(20)],
      ruled: true,
      guideRails: [
        {
          id: 'rail-2',
          points: [
            [0, 0, 0],
            [0, 0, 20],
          ],
          anchorU: 0,
        },
      ],
    });
    expect(missing.rails[0]?.maxProfileDeviation).toBeGreaterThan(14);
    expect(missing.warnings.some((w) => w.includes('rail-2'))).toBe(true);
    expect(missing.sections[0]).toEqual(square(0));
  });

  test('centreline shifts interior centroids toward it', () => {
    const result = loftSections({
      profiles: [square(0), square(20)],
      ruled: true,
      stationsPerSpan: 1,
      centreline: [
        [0, 0, 0],
        [10, 0, 10],
        [0, 0, 20],
      ],
    });
    expect(result.maxCentrelineShift).toBe(10);
    const mid = result.sections[1] as LoftVec3[];
    const centroidX = mid.reduce((sum, p) => sum + p[0], 0) / mid.length;
    expect(centroidX).toBe(10);
    expect(result.sections[0]).toEqual(square(0));
  });

  test('closed loft wraps last to first and repeats the first section', () => {
    const result = loftSections({
      profiles: [square(0), square(10), square(20)],
      closed: true,
      ruled: true,
      stationsPerSpan: 1,
    });
    // 3 spans x (profile + 1 station) + repeated first section.
    expect(result.sections).toHaveLength(7);
    expect(result.profileSectionIndexes).toEqual([0, 2, 4]);
    expect(result.sections[6]).toEqual(square(0));
    expect(result.sections[5]?.[0]?.[2]).toBe(10);
  });

  test('degenerate inputs warn instead of throwing', () => {
    expect(loftSections({ profiles: [square(0)] }).sections).toEqual([]);
    const closed = loftSections({ profiles: [square(0), square(10)], closed: true });
    expect(closed.sections).toEqual([]);
    expect(closed.warnings[0]).toContain('three profiles');
    const badRail = loftSections({
      profiles: [square(0), square(10)],
      guideRails: [{ id: 'x', points: [[0, 0, 0]], anchorU: 0 }],
      centreline: [[0, 0, 0]],
    });
    expect(badRail.warnings).toHaveLength(2);
    expect(badRail.sections.length).toBeGreaterThan(0);
  });
});
