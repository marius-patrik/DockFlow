import type { Contour, IndexedPoint, Pt, ShapedTextLine } from './evaluate-text';
import { cross2 } from './evaluate-text-cross2';
import { pointInPolygon } from './evaluate-text-point-in-polygon';
import { segmentsCross } from './evaluate-text-segments-cross';
import { placedTextContours } from './placed-text-contours';
import type { BlenderMesh, BlenderText, Vec3 } from './scene-types';

/** Miter polygon offset: positive expands a CCW polygon. */
function offsetPolygon(polygon: Pt[], distance: number): Pt[] {
  if (distance === 0) return polygon;
  const count = polygon.length;
  return polygon.map((point, i) => {
    const prev = polygon[(i - 1 + count) % count] as Pt;
    const next = polygon[(i + 1) % count] as Pt;
    const edgeNormal = (from: Pt, to: Pt): Pt => {
      const dx = to[0] - from[0];
      const dy = to[1] - from[1];
      const length = Math.hypot(dx, dy) || 1;
      // Outward for CCW winding is right of travel.
      return [dy / length, -dx / length];
    };
    const n1 = edgeNormal(prev, point);
    const n2 = edgeNormal(point, next);
    let mx = n1[0] + n2[0];
    let my = n1[1] + n2[1];
    const mLength = Math.hypot(mx, my);
    if (mLength < 1e-9) {
      mx = n2[0];
      my = n2[1];
    } else {
      mx /= mLength;
      my /= mLength;
    }
    const cosHalf = Math.max(0.25, mx * n2[0] + my * n2[1]);
    const scale = distance / cosHalf;
    return [point[0] + mx * scale, point[1] + my * scale] as Pt;
  });
}

/** Bridge each hole into the outer polygon (visible-vertex splice),
 * then ear-clip. Returns triples of contour point ids, CCW. */
function triangulateContour(contour: Contour, idOf: (ring: number, i: number) => number) {
  let polygon: IndexedPoint[] = contour.points.map((point, i) => ({
    point,
    id: idOf(0, i),
  }));
  contour.holes.forEach((hole, holeIndex) => {
    const holePoints: IndexedPoint[] = hole.map((point, i) => ({
      point,
      id: idOf(holeIndex + 1, i),
    }));
    // Start the hole at its rightmost point.
    let start = 0;
    holePoints.forEach((candidate, i) => {
      if (candidate.point[0] > (holePoints[start] as IndexedPoint).point[0]) start = i;
    });
    const rotated = [...holePoints.slice(start), ...holePoints.slice(0, start)];
    const anchor = rotated[0] as IndexedPoint;
    let best = -1;
    let bestDistance = Infinity;
    polygon.forEach((candidate, i) => {
      const distance = Math.hypot(
        candidate.point[0] - anchor.point[0],
        candidate.point[1] - anchor.point[1],
      );
      if (distance >= bestDistance) return;
      const midpoint: Pt = [
        (candidate.point[0] + anchor.point[0]) / 2,
        (candidate.point[1] + anchor.point[1]) / 2,
      ];
      if (!pointInPolygon(midpoint, contour.points)) return;
      if (contour.holes.some((h) => pointInPolygon(midpoint, h))) return;
      const blocked = polygon.some((edgeStart, j) => {
        const edgeEnd = polygon[(j + 1) % polygon.length] as IndexedPoint;
        if (edgeStart.id === candidate.id || edgeEnd.id === candidate.id) return false;
        return segmentsCross(anchor.point, candidate.point, edgeStart.point, edgeEnd.point);
      });
      if (blocked) return;
      best = i;
      bestDistance = distance;
    });
    if (best < 0) return; // Unbridgeable hole: cap covers it (degenerate glyph).
    const bridge = polygon[best] as IndexedPoint;
    polygon = [
      ...polygon.slice(0, best + 1),
      ...rotated,
      anchor,
      bridge,
      ...polygon.slice(best + 1),
    ];
  });

  const order = polygon.map((_, i) => i);
  const triangles: Array<[number, number, number]> = [];
  const samePoint = (a: Pt, b: Pt) =>
    Math.abs(a[0] - b[0]) < 1e-12 && Math.abs(a[1] - b[1]) < 1e-12;
  let guard = order.length * order.length + 10;
  while (order.length > 3 && guard-- > 0) {
    let clipped = false;
    for (let i = 0; i < order.length; i++) {
      const prev = polygon[order[(i - 1 + order.length) % order.length] as number] as IndexedPoint;
      const current = polygon[order[i] as number] as IndexedPoint;
      const next = polygon[order[(i + 1) % order.length] as number] as IndexedPoint;
      if (cross2(prev.point, current.point, next.point) <= 1e-12) continue;
      const blocked = order.some((index) => {
        const candidate = polygon[index] as IndexedPoint;
        if (
          candidate === prev ||
          candidate === current ||
          candidate === next ||
          samePoint(candidate.point, prev.point) ||
          samePoint(candidate.point, current.point) ||
          samePoint(candidate.point, next.point)
        ) {
          return false;
        }
        const p = candidate.point;
        // On the ear boundary counts as blocking: glyph stems carry
        // collinear vertices (e.g. DejaVu "k" inner stem), and an ear
        // whose diagonal passes through one clips into a self-touching
        // remainder that stalls ear clipping, leaving cap holes and
        // non-manifold edges.
        return (
          cross2(prev.point, current.point, p) > -1e-12 &&
          cross2(current.point, next.point, p) > -1e-12 &&
          cross2(next.point, prev.point, p) > -1e-12
        );
      });
      if (blocked) continue;
      triangles.push([prev.id, current.id, next.id]);
      order.splice(i, 1);
      clipped = true;
      break;
    }
    if (!clipped) break;
  }
  if (order.length === 3) {
    const [a, b, c] = order.map((index) => polygon[index] as IndexedPoint);
    if (a && b && c && cross2(a.point, b.point, c.point) > 1e-12) {
      triangles.push([a.id, b.id, c.id]);
    }
  }
  return triangles;
}

/** Bend placed points along a sampled curve path: x = arc length,
 * y = offset along the path normal in the XY plane. */
function bendAlongPath(points: Pt[], path: Vec3[]): Vec3[] {
  const lengths = [0];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1] as Vec3;
    const b = path[i] as Vec3;
    lengths.push((lengths[i - 1] as number) + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
  }
  const total = lengths[lengths.length - 1] as number;
  const sample = (distance: number): { co: Vec3; tangent: Pt } => {
    const clamped = Math.min(Math.max(distance, 0), total);
    let segment = 1;
    while (segment < lengths.length - 1 && (lengths[segment] as number) < clamped) segment++;
    const a = path[segment - 1] as Vec3;
    const b = path[segment] as Vec3;
    const span = (lengths[segment] as number) - (lengths[segment - 1] as number) || 1;
    const t = (clamped - (lengths[segment - 1] as number)) / span;
    const tangentLength = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const tangent: Pt = [(b[0] - a[0]) / tangentLength, (b[1] - a[1]) / tangentLength];
    const over = distance - clamped;
    return {
      co: [
        a[0] + (b[0] - a[0]) * t + tangent[0] * over,
        a[1] + (b[1] - a[1]) * t + tangent[1] * over,
        a[2] + (b[2] - a[2]) * t,
      ],
      tangent,
    };
  };
  return points.map(([x, y]) => {
    const { co, tangent } = sample(x);
    return [co[0] - tangent[1] * y, co[1] + tangent[0] * y, co[2]] as Vec3;
  });
}

export function evaluateTextMesh(
  text: BlenderText,
  lines: ShapedTextLine[],
  followPath?: Vec3[],
): BlenderMesh {
  const { contours } = placedTextContours(text, lines);
  const vertices: Vec3[] = [];
  const faces: number[][] = [];
  const half = text.extrudeDepth / 2;
  const bevel = Math.max(0, text.bevelDepth);
  const bevelSteps = Math.max(1, Math.round(text.bevelResolution));
  // Ring levels back -> front: [z, contour offset].
  const levels: Array<[number, number]> = [];
  if (half + bevel > 0) {
    for (let step = 0; step <= bevelSteps; step++) {
      const s = bevelSteps === 0 ? 1 : step / bevelSteps;
      levels.push([
        -half - bevel + bevel * s,
        bevel * Math.sqrt(Math.max(0, 1 - (1 - s) * (1 - s))),
      ]);
    }
    if (half > 0) levels.push([half, bevel]);
    for (let step = bevelSteps - 1; step >= 0; step--) {
      const s = step / bevelSteps;
      levels.push([
        half + bevel - bevel * s,
        bevel * Math.sqrt(Math.max(0, 1 - (1 - s) * (1 - s))),
      ]);
    }
    // Dedupe identical adjacent levels (bevel 0 collapses to extrude).
    for (let i = levels.length - 1; i > 0; i--) {
      const a = levels[i - 1] as [number, number];
      const b = levels[i] as [number, number];
      if (Math.abs(a[0] - b[0]) < 1e-12 && Math.abs(a[1] - b[1]) < 1e-12) levels.splice(i, 1);
    }
  } else {
    levels.push([0, 0]);
  }

  for (const contour of contours) {
    const rings = [contour.points, ...contour.holes];
    // Vertex ids per level per ring point.
    const levelIds: number[][][] = levels.map(([z, levelOffset]) =>
      rings.map((ring) => {
        // offsetPolygon expands CCW rings and shrinks CW holes for a
        // positive distance: both fatten the glyph, as Blender offset does.
        const plain = offsetPolygon(ring, text.offset + levelOffset);
        const placedPoints =
          followPath && followPath.length >= 2
            ? bendAlongPath(plain, followPath).map((co) => [co[0], co[1], co[2] + z] as Vec3)
            : plain.map(([x, y]) => [x, y, z] as Vec3);
        return placedPoints.map((co) => {
          vertices.push(co);
          return vertices.length - 1;
        });
      }),
    );
    const idOf = (level: number) => (ring: number, i: number) =>
      (levelIds[level] as number[][])[ring]?.[i] as number;
    const backLevel = 0;
    const frontLevel = levels.length - 1;
    if (text.fillMode === 'both' || text.fillMode === 'front') {
      for (const [a, b, c] of triangulateContour(contour, idOf(frontLevel))) {
        faces.push([a, b, c]);
      }
    }
    if (text.fillMode === 'back' || (text.fillMode === 'both' && frontLevel !== backLevel)) {
      for (const [a, b, c] of triangulateContour(contour, idOf(backLevel))) {
        faces.push([a, c, b]);
      }
    }
    // Side walls between consecutive levels.
    for (let level = 0; level < levels.length - 1; level++) {
      rings.forEach((ring, ringIndex) => {
        const back = (levelIds[level] as number[][])[ringIndex] as number[];
        const front = (levelIds[level + 1] as number[][])[ringIndex] as number[];
        for (let i = 0; i < ring.length; i++) {
          const next = (i + 1) % ring.length;
          faces.push([
            back[i] as number,
            back[next] as number,
            front[next] as number,
            front[i] as number,
          ]);
        }
      });
    }
  }
  return { vertices, faces };
}
