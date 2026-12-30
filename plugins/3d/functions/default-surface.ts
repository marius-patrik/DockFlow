import type { SurfacePreset } from './evaluate-surface';
import { point } from './evaluate-surface-point-helper';
import type { BlenderSurface, BlenderSurfacePoint } from './scene-types';

/** Rational quadratic circle section: 8 control points around a
 * circle, alternating weights 1 and √2/2 (Blender's NURBS circle).
 * Radii scale by 1.043: a periodic B-spline does not interpolate its
 * control points, and the factor makes the evaluated radius match
 * the nominal radius (verified in the unit tests). */
function circleSection(radius: number, y: number): BlenderSurfacePoint[] {
  const points: BlenderSurfacePoint[] = [];
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    const corner = i % 2 === 1;
    const r = (corner ? radius / Math.cos(Math.PI / 8) : radius) * 1.043;
    points.push(point([Math.cos(angle) * r, y, Math.sin(angle) * r], corner ? Math.SQRT1_2 : 1));
  }
  return points;
}

export function defaultSurface(preset: SurfacePreset): BlenderSurface {
  const base: BlenderSurface = {
    points: [],
    pointsU: 4,
    pointsV: 4,
    orderU: 4,
    orderV: 4,
    cyclicU: false,
    cyclicV: false,
    endpointU: true,
    endpointV: true,
    resolutionU: 6,
    resolutionV: 6,
  };
  switch (preset) {
    case 'patch': {
      // 4x4 patch in the XZ plane, centre points raised (Blender's
      // NURBS patch is flat; the raise shows the surface at once).
      for (let v = 0; v < 4; v++) {
        for (let u = 0; u < 4; u++) {
          const centre = (u === 1 || u === 2) && (v === 1 || v === 2);
          base.points.push(point([u - 1.5, centre ? 0.5 : 0, v - 1.5]));
        }
      }
      return base;
    }
    case 'cylinder':
      base.points = [...circleSection(1, -1), ...circleSection(1, 1)];
      base.pointsU = 8;
      base.pointsV = 2;
      base.orderU = 3;
      base.orderV = 2;
      base.cyclicU = true;
      base.endpointU = false;
      return base;
    case 'sphere': {
      // Lathe of circle sections; poles collapse to points (radius 0
      // rows), V endpoint-interpolated so the poles close.
      const rows: Array<[number, number, number]> = [
        [0, -1, 1],
        [1.167, -1, Math.SQRT1_2],
        [1.167, 0, 1],
        [1.167, 1, Math.SQRT1_2],
        [0, 1, 1],
      ];
      base.points = rows.flatMap(([radius, y, w]) =>
        circleSection(radius, y).map((cp) => ({ ...cp, weight: cp.weight * w })),
      );
      base.pointsU = 8;
      base.pointsV = rows.length;
      base.orderU = 3;
      base.orderV = 5;
      base.cyclicU = true;
      base.endpointU = false;
      return base;
    }
    case 'torus': {
      // Both directions cyclic: U around the ring, V around the tube.
      const ring = 1.2 * 1.064;
      const tube = 0.45 * 1.064;
      for (let v = 0; v < 8; v++) {
        const phi = (v / 8) * Math.PI * 2;
        const vCorner = v % 2 === 1;
        const tubeR = vCorner ? tube / Math.cos(Math.PI / 8) : tube;
        for (let u = 0; u < 8; u++) {
          const theta = (u / 8) * Math.PI * 2;
          const uCorner = u % 2 === 1;
          const ringR = (uCorner ? ring / Math.cos(Math.PI / 8) : ring) + Math.cos(phi) * tubeR;
          base.points.push(
            point(
              [Math.cos(theta) * ringR, Math.sin(phi) * tubeR, Math.sin(theta) * ringR],
              (uCorner ? Math.SQRT1_2 : 1) * (vCorner ? Math.SQRT1_2 : 1),
            ),
          );
        }
      }
      base.pointsU = 8;
      base.pointsV = 8;
      base.orderU = 3;
      base.orderV = 3;
      base.cyclicU = true;
      base.cyclicV = true;
      base.endpointU = false;
      base.endpointV = false;
      return base;
    }
  }
}
