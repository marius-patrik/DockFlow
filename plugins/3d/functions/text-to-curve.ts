import type { ShapedTextLine } from './evaluate-text';
import { placedTextContours } from './placed-text-contours';
import type { BlenderCurve, BlenderSpline, BlenderText, Vec3 } from './scene-types';

/** Convert to curve data: every glyph contour (outers + holes) as a
 * cyclic poly spline in the XY plane, extrude/bevel carried over. */
export function textToCurve(text: BlenderText, lines: ShapedTextLine[]): BlenderCurve {
  const { contours } = placedTextContours(text, lines);
  const splines: BlenderSpline[] = [];
  for (const contour of contours) {
    for (const ring of [contour.points, ...contour.holes]) {
      splines.push({
        type: 'poly',
        cyclic: true,
        order: 2,
        useEndpoint: true,
        points: ring.map(([x, y]) => ({
          co: [x, y, 0] as Vec3,
          handleType: 'vector' as const,
          radius: 1,
          tilt: 0,
          weight: 1,
        })),
      });
    }
  }
  return {
    splines,
    resolutionU: 1,
    bevelDepth: 0,
    bevelResolution: Math.max(0, Math.round(text.bevelResolution)),
    extrudeDepth: text.extrudeDepth,
    fillCaps: text.fillMode !== 'none',
    twistMethod: 'minimum',
  };
}
