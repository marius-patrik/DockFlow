import type { CurvePreset } from './evaluate-curve';
import { nextCurveId } from './evaluate-curve-next-curve-id';
import { point } from './evaluate-curve-point';
import type { BlenderCurve, BlenderSpline, Vec3 } from './scene-types';

function splineWithId(spline: BlenderSpline): BlenderSpline {
  return { id: nextCurveId('spline'), ...spline };
}

export function defaultCurve(preset: CurvePreset): BlenderCurve {
  const base: BlenderCurve = {
    splines: [],
    resolutionU: 12,
    bevelDepth: 0,
    bevelResolution: 4,
    extrudeDepth: 0,
    fillCaps: true,
    twistMethod: 'minimum',
  };
  switch (preset) {
    case 'bezier':
      base.splines = [
        splineWithId({
          type: 'bezier',
          cyclic: false,
          order: 4,
          useEndpoint: true,
          points: [point([-1, 0, 0]), point([1, 0, 0])],
        }),
      ];
      return base;
    case 'circle': {
      // Four auto-handle points on a unit circle in the XZ plane,
      // bevelled into a torus-like tube so the object has volume.
      const pts: Vec3[] = [
        [1, 0, 0],
        [0, 0, 1],
        [-1, 0, 0],
        [0, 0, -1],
      ];
      base.splines = [
        splineWithId({
          type: 'bezier',
          cyclic: true,
          order: 4,
          useEndpoint: true,
          points: pts.map((co) => point(co)),
        }),
      ];
      base.bevelDepth = 0.05;
      return base;
    }
    case 'nurbs':
      base.splines = [
        splineWithId({
          type: 'nurbs',
          cyclic: false,
          order: 4,
          useEndpoint: true,
          points: [
            point([-1.5, 0, 0]),
            point([-0.5, 0, 1]),
            point([0.5, 0, -1]),
            point([1.5, 0, 0]),
          ],
        }),
      ];
      return base;
    case 'poly':
      base.splines = [
        splineWithId({
          type: 'poly',
          cyclic: false,
          order: 2,
          useEndpoint: true,
          points: [
            point([-1, 0, 0], 'vector'),
            point([0, 0, 1], 'vector'),
            point([1, 0, 0], 'vector'),
          ],
        }),
      ];
      return base;
  }
}
