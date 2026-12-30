import { describe, expect, test } from 'bun:test';
import {
  resolveSweep,
  rotateAbout,
  solidSweepCatalogue,
  type Vec3,
} from '../../../packages/client/src/lib/cad/solid-sweep';

const close = (actual: Vec3, expected: Vec3) => {
  for (let i = 0; i < 3; i += 1) expect(actual[i]).toBeCloseTo(expected[i] as number, 9);
};
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

describe('cad solid sweep orientation/twist/scale (§4)', () => {
  test('catalogue lists the three orientations and caps', () => {
    const catalogue = solidSweepCatalogue();
    expect(catalogue.orientations).toEqual(['perpendicular', 'parallel', 'fixed-twist']);
    expect(catalogue.maxTwistAngleDeg).toBe(3600);
    expect(catalogue.defaults).toEqual({
      orientation: 'perpendicular',
      twistAngle: 0,
      scaleEnd: 1,
    });
  });

  test('perpendicular: profile plane stays normal to an oblique tangent', () => {
    const resolved = resolveSweep({
      path: [
        [0, 0, 0],
        [30, 0, 40],
      ],
      orientation: 'perpendicular',
    });
    expect(resolved.totalLength).toBeCloseTo(50, 9);
    expect(resolved.warnings).toEqual([]);
    for (const station of resolved.stations) {
      close(station.normal, [0.6, 0, 0.8]);
      expect(dot(station.xAxis, station.tangent)).toBeCloseTo(0, 9);
      expect(dot(station.yAxis, station.tangent)).toBeCloseTo(0, 9);
      expect(station.scale).toBe(1);
    }
    close(resolved.stations[0]?.xAxis as Vec3, [0.8, 0, -0.6]);
    close(resolved.stations[0]?.yAxis as Vec3, [0, 1, 0]);
  });

  test('parallel: profile keeps world orientation along an oblique path', () => {
    const resolved = resolveSweep({
      path: [
        [0, 0, 0],
        [30, 0, 40],
      ],
      orientation: 'parallel',
    });
    for (const station of resolved.stations) {
      close(station.xAxis, [1, 0, 0]);
      close(station.yAxis, [0, 1, 0]);
      close(station.normal, [0, 0, 1]);
    }
    close(resolved.stations.at(-1)?.point as Vec3, [30, 0, 40]);
  });

  test('twist distributes by arc length in 5-degree stations', () => {
    const resolved = resolveSweep({
      path: [
        [0, 0, 0],
        [0, 0, 40],
      ],
      twistAngle: 90,
    });
    expect(resolved.stations).toHaveLength(19);
    expect(resolved.stations[0]?.twistDeg).toBe(0);
    expect(resolved.stations.at(-1)?.twistDeg).toBe(90);
    // Quarter turn about +Z maps profile X onto +Y at the path end.
    close(resolved.stations.at(-1)?.xAxis as Vec3, [0, 1, 0]);
    close(resolved.stations.at(-1)?.yAxis as Vec3, [-1, 0, 0]);
    // Mid-path station is twisted 45 degrees.
    const mid = resolved.stations[9];
    expect(mid?.twistDeg).toBe(45);
    close(mid?.xAxis as Vec3, [Math.SQRT1_2, Math.SQRT1_2, 0]);
  });

  test('scaleEnd interpolates linearly by arc length across segments', () => {
    const resolved = resolveSweep({
      path: [
        [0, 0, 0],
        [0, 0, 30],
        [10, 0, 30],
      ],
      scaleEnd: 2,
    });
    expect(resolved.totalLength).toBe(40);
    expect(resolved.stations[0]?.scale).toBe(1);
    expect(resolved.stations.at(-1)?.scale).toBe(2);
    // Interior vertex: two stations (one per segment tangent), same scale.
    const vertex = resolved.stations.filter((s) => s.point[0] === 0 && s.point[2] === 30);
    expect(vertex).toHaveLength(2);
    expect(vertex[0]?.scale).toBeCloseTo(1.75, 9);
    expect(vertex[1]?.scale).toBeCloseTo(1.75, 9);
    close(vertex[0]?.tangent as Vec3, [0, 0, 1]);
    close(vertex[1]?.tangent as Vec3, [1, 0, 0]);
  });

  test('perpendicular frame parallel-transports through a bend without spin', () => {
    const resolved = resolveSweep({
      path: [
        [0, 0, 0],
        [0, 0, 30],
        [30, 0, 30],
      ],
      orientation: 'perpendicular',
    });
    const last = resolved.stations.at(-1);
    close(last?.tangent as Vec3, [1, 0, 0]);
    // Transporting X=(1,0,0) around the Z->X bend lands it on -Z;
    // Y stays +Y (no spurious spin about the tangent).
    close(last?.xAxis as Vec3, [0, 0, -1]);
    close(last?.yAxis as Vec3, [0, 1, 0]);
  });

  test('fixed-twist re-derives its reference per segment, twist rate fixed', () => {
    const path: Vec3[] = [
      [0, 0, 0],
      [0, 0, 30],
      [30, 0, 30],
    ];
    const fixed = resolveSweep({ path, orientation: 'fixed-twist', twistAngle: 90 });
    const last = fixed.stations.at(-1);
    expect(last?.twistDeg).toBe(90);
    // Reference for tangent +X is shortest arc Z->X applied to X = -Z,
    // then the full 90-degree twist about +X maps -Z onto +Y.
    close(last?.xAxis as Vec3, [0, 1, 0]);
    // Every station's twist is proportional to arc length.
    for (const station of fixed.stations) {
      expect(station.twistDeg).toBeCloseTo(90 * station.fraction, 9);
    }
  });

  test('junk is named in warnings and clamped, never thrown', () => {
    const resolved = resolveSweep({
      path: [
        [0, 0, 0],
        [0, 0, 0],
        [0, 0, 10],
      ],
      orientation: 'sideways' as never,
      twistAngle: 99999,
      scaleEnd: 0,
    });
    expect(resolved.orientation).toBe('perpendicular');
    expect(resolved.twistAngle).toBe(3600);
    expect(resolved.scaleEnd).toBe(1);
    expect(resolved.warnings.length).toBeGreaterThanOrEqual(4);
    expect(resolveSweep({ path: [[0, 0, 0]] }).warnings).toContain(
      'sweep path needs at least two points',
    );
  });

  test('rotateAbout is a proper rotation (property)', () => {
    for (const degrees of [-270, -45, 30, 180, 725]) {
      const rotated = rotateAbout([1, 2, 3], [0, 0, 1], degrees);
      expect(Math.hypot(...rotated)).toBeCloseTo(Math.hypot(1, 2, 3), 9);
      expect(rotated[2]).toBeCloseTo(3, 9);
    }
  });
});
