import { describe, expect, test } from 'bun:test';
<<<<<<< HEAD
import type { Vec3 } from '@dockflow/plugin-cad/functions/surfaces';
import { orientedSweepSections } from '@dockflow/plugin-cad/functions/sweep-orientation';
=======
import { orientedSweepSections } from '@dockflow/plugin-cad/functions/sweep-orientation';
import type { Vec3 } from '../../../packages/client/src/lib/cad/surfaces';
>>>>>>> origin/agent/fix-final-devtools

const close = (actual: Vec3 | undefined, expected: Vec3) => {
  expect(actual).toBeDefined();
  for (let i = 0; i < 3; i++) expect(actual?.[i]).toBeCloseTo(expected[i] as number, 9);
};

// Profile in the YZ plane (perpendicular to an X-running path).
const profile: Vec3[] = [
  [0, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];
const bentPath: Vec3[] = [
  [0, 0, 0],
  [10, 0, 0],
  [10, 10, 0],
];

describe('cad sweep orientation/twist/scale (fusion360 §4)', () => {
  test('perpendicular carries the profile around a bend, plane staying normal to the path', () => {
    const { sections, stations, warnings } = orientedSweepSections({
      profile,
      path: bentPath,
    });
    expect(warnings).toEqual([]);
    expect(sections).toHaveLength(3);
    // Start section is the profile itself; end tangent is +Y, so the
    // profile's +Y offset now points -X and +Z stays +Z.
    close(sections[0]?.[1], [0, 1, 0]);
    close(sections[2]?.[0], [10, 10, 0]);
    close(sections[2]?.[1], [9, 10, 0]);
    close(sections[2]?.[2], [10, 10, 1]);
    // Station frame is orthonormal with tangent along the path.
    close(stations[2]?.tangent, [0, 1, 0]);
    const dot =
      (stations[2]?.normal[0] ?? 0) * (stations[2]?.tangent[0] ?? 0) +
      (stations[2]?.normal[1] ?? 0) * (stations[2]?.tangent[1] ?? 0) +
      (stations[2]?.normal[2] ?? 0) * (stations[2]?.tangent[2] ?? 0);
    expect(dot).toBeCloseTo(0, 12);
  });

  test('parallel keeps profile offsets fixed in world space (pure translation)', () => {
    const { sections } = orientedSweepSections({
      profile,
      path: bentPath,
      orientation: 'parallel',
    });
    close(sections[2]?.[1], [10, 11, 0]);
    close(sections[2]?.[2], [10, 10, 1]);
  });

  test('twist ramps by arc length about the station tangent', () => {
    const { sections, stations } = orientedSweepSections({
      profile,
      // Uneven segments: middle station is at t=0.25 by length, not 0.5 by index.
      path: [
        [0, 0, 0],
        [10, 0, 0],
        [40, 0, 0],
      ],
      twistDeg: 90,
    });
    expect(stations.map((s) => s.t)).toEqual([0, 0.25, 1]);
    expect(stations.map((s) => s.twistDeg)).toEqual([0, 22.5, 90]);
    // +90° about +X takes +Y to +Z and +Z to -Y.
    close(sections[2]?.[1], [40, 0, 1]);
    close(sections[2]?.[2], [40, -1, 0]);
    close(sections[0]?.[1], [0, 1, 0]);
  });

  test('fixed-twist holds the twist angle at every station including the first', () => {
    const { sections, stations } = orientedSweepSections({
      profile,
      path: bentPath,
      orientation: 'fixed-twist',
      twistDeg: 90,
    });
    expect(stations.map((s) => s.twistDeg)).toEqual([90, 90, 90]);
    close(sections[0]?.[1], [0, 0, 1]);
  });

  test('scale interpolates start to end, and scale stops win piecewise', () => {
    const linear = orientedSweepSections({
      profile,
      path: bentPath,
      scaleStart: 1,
      scaleEnd: 2,
    });
    expect(linear.stations.map((s) => s.scale)).toEqual([1, 1.5, 2]);
    close(linear.sections[2]?.[1], [8, 10, 0]);

    const stopped = orientedSweepSections({
      profile,
      path: bentPath,
      scaleStart: 99,
      scaleStops: [
        { t: 0, scale: 1 },
        { t: 0.5, scale: 3 },
        { t: 1, scale: 1 },
      ],
    });
    expect(stopped.stations.map((s) => s.scale)).toEqual([1, 3, 1]);
  });

  test('explicit origin is the scale/twist centre', () => {
    const { sections } = orientedSweepSections({
      profile,
      path: [
        [0, 0, 0],
        [10, 0, 0],
      ],
      origin: [0, 1, 0],
      scaleEnd: 2,
    });
    // End section: offsets from (0,1,0) doubled, placed at (10,0,0).
    close(sections[1]?.[0], [10, -2, 0]);
    close(sections[1]?.[1], [10, 0, 0]);
  });

  test('degenerate input refuses by name; bad scale clamps with a warning', () => {
    const short = orientedSweepSections({ profile: [[0, 0, 0]], path: bentPath });
    expect(short.sections).toEqual([]);
    expect(short.warnings[0]).toContain('profile');
    const clamped = orientedSweepSections({
      profile,
      path: bentPath,
      scaleEnd: 0,
    });
    expect(clamped.warnings.some((w) => w.includes('clamped'))).toBe(true);
    expect(clamped.stations[2]?.scale).toBeGreaterThan(0);
  });

  test('hairpin path and duplicate points stay finite (no Frenet flip / NaN)', () => {
    const { sections } = orientedSweepSections({
      profile,
      path: [
        [0, 0, 0],
        [10, 0, 0],
        [10, 0, 0],
        [0, 0, 0],
      ],
      twistDeg: 45,
    });
    expect(sections).toHaveLength(3);
    for (const section of sections) {
      for (const point of section) {
        for (const value of point) expect(Number.isFinite(value)).toBe(true);
      }
    }
  });
});
