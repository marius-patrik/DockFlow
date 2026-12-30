import type { Contour, Pt, ShapedTextLine, TextGlyphOutline, TextLayout } from './evaluate-text';
import { pointInPolygon } from './evaluate-text-point-in-polygon';
import { signedArea } from './evaluate-text-signed-area';
import { layoutText } from './layout-text';
import type { BlenderText } from './scene-types';

function flattenSubpath(subpath: TextGlyphOutline, resolution: number): Pt[] {
  const points: Pt[] = [];
  const anchors = subpath.anchors;
  const count = subpath.closed ? anchors.length : anchors.length - 1;
  for (let i = 0; i < count; i++) {
    const a = anchors[i] as TextGlyphOutline['anchors'][number];
    const b = anchors[(i + 1) % anchors.length] as TextGlyphOutline['anchors'][number];
    points.push([a.point.x, a.point.y]);
    const c1 = a.outHandle;
    const c2 = b.inHandle;
    if (c1 || c2) {
      const p0 = a.point;
      const p1 = c1 ?? a.point;
      const p2 = c2 ?? b.point;
      const p3 = b.point;
      for (let step = 1; step < resolution; step++) {
        const t = step / resolution;
        const u = 1 - t;
        points.push([
          u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
          u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
        ]);
      }
    }
  }
  // Drop consecutive duplicates (flattening joins, degenerate handles).
  return points.filter((point, i) => {
    const prev = points[(i - 1 + points.length) % points.length] as Pt;
    return Math.abs(point[0] - prev[0]) > 1e-9 || Math.abs(point[1] - prev[1]) > 1e-9;
  });
}

/** Group one glyph's flattened subpaths into outer contours with
 * their holes by containment depth. Outers normalised CCW, holes CW. */
function glyphContours(polygons: Pt[][]): Contour[] {
  const usable = polygons.filter(
    (polygon) => polygon.length >= 3 && Math.abs(signedArea(polygon)) > 1e-12,
  );
  const depth = usable.map(
    (polygon, i) =>
      usable.filter((other, j) => j !== i && pointInPolygon(polygon[0] as Pt, other)).length,
  );
  const contours: Contour[] = [];
  usable.forEach((polygon, i) => {
    if ((depth[i] as number) % 2 === 0) {
      contours.push({
        points: signedArea(polygon) > 0 ? polygon : [...polygon].reverse(),
        holes: [],
      });
    }
  });
  usable.forEach((polygon, i) => {
    if ((depth[i] as number) % 2 === 1) {
      // Parent = smallest outer contour containing the hole.
      let parent: Contour | null = null;
      let parentArea = Infinity;
      for (const contour of contours) {
        if (pointInPolygon(polygon[0] as Pt, contour.points)) {
          const area = Math.abs(signedArea(contour.points));
          if (area < parentArea) {
            parent = contour;
            parentArea = area;
          }
        }
      }
      if (parent) {
        parent.holes.push(signedArea(polygon) < 0 ? polygon : [...polygon].reverse());
      }
    }
  });
  return contours;
}

/** All placed glyph contours in world XY (shear applied, follow
 * curve not yet): the shared basis for mesh + convert-to-curve. */
export function placedTextContours(
  text: BlenderText,
  lines: ShapedTextLine[],
): { contours: Contour[]; layout: TextLayout } {
  const layout = layoutText(text, lines);
  const contours: Contour[] = [];
  for (const placed of layout.placed) {
    const polygons = placed.glyph.subpaths
      .filter((subpath) => subpath.closed)
      .map((subpath) =>
        flattenSubpath(subpath, Math.max(1, Math.round(text.resolution))).map(([x, y]) => {
          const worldY = placed.y + y * text.size;
          return [placed.x + x * text.size + text.shear * worldY, worldY] as Pt;
        }),
      );
    contours.push(...glyphContours(polygons));
  }
  return { contours, layout };
}
