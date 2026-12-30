import { describe, expect, test } from 'bun:test';
import { resolveSketchFrame } from '../../../packages/client/src/lib/cad/sketch-planes';
import {
  resolveTangentPlane,
  solidTangentPlaneCatalogue,
  tangentPlaneFeature,
  tangentPlaneFromPrimitive,
  type Vec3,
} from '../../../packages/client/src/lib/cad/solid-tangent-plane';

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

describe('cad tangent construction plane (row 39)', () => {
  test('catalogue names the mode and defaults', () => {
    const catalogue = solidTangentPlaneCatalogue();
    expect(catalogue.modes).toEqual(['tangent']);
    expect(catalogue.defaults).toEqual({
      centre: [0, 0, 0],
      axis: [0, 0, 1],
      radius: 10,
      angleDeg: 0,
      flip: false,
    });
  });

  test('Z-axis cylinder at angle 0 matches the tangent-cylinder sketch host frame', () => {
    const resolved = resolveTangentPlane({ radius: 10 });
    expect(resolved.origin).toEqual([10, 0, 0]);
    expect(resolved.normal).toEqual([1, 0, 0]);
    expect(resolved.xAxis).toEqual([0, 1, 0]);
    expect(resolved.yAxis).toEqual([0, 0, 1]);
    expect(resolved.warnings).toEqual([]);
    const host = resolveSketchFrame({
      plane: 'XY',
      host: { kind: 'tangent-cylinder', centre: [0, 0], radius: 10, angleDeg: 0 },
    });
    for (const key of ['origin', 'xAxis', 'yAxis', 'normal'] as const)
      for (let i = 0; i < 3; i++) expect(resolved[key][i]).toBeCloseTo(host[key][i] ?? 0);
  });

  test('angle rotates the tangent point around the axis and normalises', () => {
    const resolved = resolveTangentPlane({ centre: [1, 2, 3], radius: 5, angleDeg: 450 });
    expect(resolved.angleDeg).toBe(90);
    expect(resolved.origin[0]).toBeCloseTo(1);
    expect(resolved.origin[1]).toBeCloseTo(7);
    expect(resolved.origin[2]).toBe(3);
    expect(resolved.normal[0]).toBeCloseTo(0);
    expect(resolved.normal[1]).toBeCloseTo(1);
  });

  test('flip puts the plane on the opposite side, normal outward there', () => {
    const resolved = resolveTangentPlane({ radius: 10, flip: true });
    expect(resolved.origin).toEqual([-10, 0, 0]);
    expect(resolved.normal).toEqual([-1, 0, 0]);
    expect(resolved.xAxis).toEqual([0, -1, 0]);
  });

  test('arbitrary axis: orthonormal right-handed frame, origin exactly radius from axis', () => {
    for (const axis of [
      [1, 0, 0],
      [0, 1, 0],
      [1, 2, 3],
      [-2, 1, 0.5],
    ] as Vec3[]) {
      for (const angleDeg of [0, 37, 180, 359]) {
        const r = resolveTangentPlane({ centre: [4, -1, 2], axis, radius: 7, angleDeg });
        for (const v of [r.xAxis, r.yAxis, r.normal]) expect(Math.hypot(...v)).toBeCloseTo(1);
        expect(dot(r.xAxis, r.yAxis)).toBeCloseTo(0);
        expect(dot(r.yAxis, r.normal)).toBeCloseTo(0);
        expect(dot(r.xAxis, r.normal)).toBeCloseTo(0);
        const xy = cross(r.xAxis, r.yAxis);
        for (let i = 0; i < 3; i++) expect(xy[i]).toBeCloseTo(r.normal[i] ?? 0);
        // Tangent: radial offset is perpendicular to the axis and radius-long.
        const radial: Vec3 = [
          r.origin[0] - r.centre[0],
          r.origin[1] - r.centre[1],
          r.origin[2] - r.centre[2],
        ];
        expect(Math.hypot(...radial)).toBeCloseTo(7);
        expect(dot(radial, r.axis)).toBeCloseTo(0);
        expect(r.warnings).toEqual([]);
      }
    }
  });

  test('junk input is named in warnings and never throws', () => {
    const resolved = resolveTangentPlane({ axis: [0, 0, 0], radius: -3, angleDeg: Number.NaN });
    expect(resolved.axis).toEqual([0, 0, 1]);
    expect(resolved.radius).toBe(10);
    expect(resolved.angleDeg).toBe(0);
    expect(resolved.warnings.length).toBe(2);
  });

  test('feature builder emits a tangent construction plane hosting sketches', () => {
    const feature = tangentPlaneFeature({
      id: 'plane-1',
      name: 'Tangent plane',
      centre: [0, 0, 5],
      radius: 12,
      angleDeg: 30,
    });
    expect(feature.kind).toBe('constructionPlane');
    expect(feature.mode).toBe('tangent');
    expect(feature.tangentCylinder).toEqual({
      centre: [0, 0, 5],
      axis: [0, 0, 1],
      radius: 12,
      angleDeg: 30,
    });
    expect(feature.visible).toBe(true);
  });

  test('cylinder primitive names its lateral face; other primitives refuse', () => {
    const cylinder = {
      id: 'p1',
      kind: 'primitive' as const,
      name: 'Cylinder',
      shape: 'cylinder' as const,
      size: [8, 40, 0] as Vec3,
      origin: [1, 2, 3] as Vec3,
      operation: 'join' as const,
    };
    expect(tangentPlaneFromPrimitive(cylinder, 45)).toEqual({
      centre: [1, 2, 3],
      axis: [0, 0, 1],
      radius: 8,
      angleDeg: 45,
    });
    expect(tangentPlaneFromPrimitive({ ...cylinder, shape: 'box' as const })).toBeNull();
  });
});
