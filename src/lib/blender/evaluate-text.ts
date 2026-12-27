import type { BlenderCurve, BlenderMesh, BlenderSpline, BlenderText, Vec3 } from './scene-types';

/** Text evaluation (slice 9, docs/plans/blender-editor.md §5):
 * HarfBuzz-shaped glyph outlines (em units, y-up, from the server
 * type engine) are laid out (alignment, spacing factors, shear,
 * text-box wrap + justify, follow-curve bend), flattened, grouped
 * into outer contours with holes, triangulated with hole bridging,
 * and extruded with an optional bevel profile. Pure: the server
 * shapes, this module owns layout + geometry, unit tests drive it
 * with synthetic glyphs. */

export interface TextGlyphOutline {
  anchors: Array<{
    point: { x: number; y: number };
    inHandle?: { x: number; y: number };
    outHandle?: { x: number; y: number };
  }>;
  closed: boolean;
}

export interface ShapedTextGlyph {
  subpaths: TextGlyphOutline[];
  /** Advance in em units. */
  advance: number;
  isSpace?: boolean;
}

export interface ShapedTextLine {
  glyphs: ShapedTextGlyph[];
  /** True for the last line of a paragraph (justify leaves it ragged). */
  paragraphEnd: boolean;
}

export function defaultText(body = 'Text'): BlenderText {
  return {
    body,
    fontFamily: 'Noto Sans',
    bold: false,
    italic: false,
    size: 1,
    alignX: 'left',
    alignY: 'topBaseline',
    characterSpacing: 1,
    wordSpacing: 1,
    lineSpacing: 1,
    shear: 0,
    extrudeDepth: 0,
    bevelDepth: 0,
    bevelResolution: 1,
    offset: 0,
    resolution: 6,
    fillMode: 'both',
    textBoxWidth: 0,
    followCurveId: null,
  };
}

const glyphAdvance = (text: BlenderText, glyph: ShapedTextGlyph) =>
  glyph.advance * text.size * text.characterSpacing * (glyph.isSpace ? text.wordSpacing : 1);

export function textLineWidth(text: BlenderText, glyphs: ShapedTextGlyph[]): number {
  return glyphs.reduce((sum, glyph) => sum + glyphAdvance(text, glyph), 0);
}

/** Greedy wrap of one shaped paragraph at space glyphs to the text
 * box width (world units). Lines keep their glyphs; the breaking
 * space is dropped and leading spaces of continuation lines too. */
export function wrapGlyphParagraph(text: BlenderText, glyphs: ShapedTextGlyph[]): ShapedTextLine[] {
  if (text.textBoxWidth <= 0) return [{ glyphs, paragraphEnd: true }];
  const lines: ShapedTextGlyph[][] = [];
  let line: ShapedTextGlyph[] = [];
  let width = 0;
  let lastBreak = -1;
  let widthAtBreak = 0;
  const pushLine = (upto: number) => {
    lines.push(line.slice(0, upto));
  };
  for (const glyph of glyphs) {
    const advance = glyphAdvance(text, glyph);
    if (line.length === 0 && glyph.isSpace) continue;
    if (width + advance > text.textBoxWidth && line.length > 0) {
      if (glyph.isSpace) {
        pushLine(line.length);
        line = [];
        width = 0;
        lastBreak = -1;
        continue;
      }
      if (lastBreak >= 0) {
        pushLine(lastBreak);
        line = line.slice(lastBreak + 1);
        width -= widthAtBreak;
        // Recompute break bookkeeping for the carried-over tail.
        lastBreak = -1;
        let tail = 0;
        line.forEach((carried, i) => {
          if (carried.isSpace) {
            lastBreak = i;
            widthAtBreak = tail + glyphAdvance(text, carried);
          }
          tail += glyphAdvance(text, carried);
        });
        width = tail;
      } else {
        pushLine(line.length);
        line = [];
        width = 0;
      }
      if (line.length === 0 && glyph.isSpace) continue;
    }
    if (glyph.isSpace) {
      lastBreak = line.length;
      widthAtBreak = width + advance;
    }
    line.push(glyph);
    width += advance;
  }
  lines.push(line);
  return lines.map((lineGlyphs, i) => ({
    glyphs: lineGlyphs,
    paragraphEnd: i === lines.length - 1,
  }));
}

interface PlacedGlyph {
  glyph: ShapedTextGlyph;
  /** Baseline origin in world units (before shear / follow-curve). */
  x: number;
  y: number;
}

export interface TextLayout {
  placed: PlacedGlyph[];
  lines: number;
  width: number;
  height: number;
}

export function layoutText(text: BlenderText, lines: ShapedTextLine[]): TextLayout {
  const lineHeight = text.size * 1.2 * text.lineSpacing;
  const widths = lines.map((line) => textLineWidth(text, line.glyphs));
  const width = Math.max(0, ...widths);
  const height = lines.length > 0 ? (lines.length - 1) * lineHeight + text.size : 0;
  const firstBaseline =
    text.alignY === 'top'
      ? -text.size * 0.8
      : text.alignY === 'middle'
        ? height / 2 - text.size * 0.8
        : text.alignY === 'bottomBaseline'
          ? (lines.length - 1) * lineHeight
          : text.alignY === 'bottom'
            ? height - text.size * 0.8
            : 0;
  const placed: PlacedGlyph[] = [];
  lines.forEach((line, lineIndex) => {
    const lineWidth = widths[lineIndex] as number;
    const target = text.textBoxWidth > 0 ? text.textBoxWidth : width;
    let x =
      text.alignX === 'center'
        ? (target - lineWidth) / 2
        : text.alignX === 'right'
          ? target - lineWidth
          : 0;
    const spaces = line.glyphs.filter((glyph) => glyph.isSpace).length;
    const justifyExtra =
      text.alignX === 'justify' && !line.paragraphEnd && spaces > 0
        ? Math.max(0, target - lineWidth) / spaces
        : 0;
    const y = firstBaseline - lineIndex * lineHeight;
    for (const glyph of line.glyphs) {
      placed.push({ glyph, x, y });
      x += glyphAdvance(text, glyph) + (glyph.isSpace ? justifyExtra : 0);
    }
  });
  return { placed, lines: lines.length, width, height };
}

type Pt = [number, number];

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

const signedArea = (polygon: Pt[]) =>
  polygon.reduce((sum, p, i) => {
    const q = polygon[(i + 1) % polygon.length] as Pt;
    return sum + p[0] * q[1] - q[0] * p[1];
  }, 0) / 2;

function pointInPolygon(point: Pt, polygon: Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i] as Pt;
    const b = polygon[j] as Pt;
    if (
      a[1] > point[1] !== b[1] > point[1] &&
      point[0] < ((b[0] - a[0]) * (point[1] - a[1])) / (b[1] - a[1]) + a[0]
    ) {
      inside = !inside;
    }
  }
  return inside;
}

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

interface Contour {
  points: Pt[];
  holes: Pt[][];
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

interface IndexedPoint {
  point: Pt;
  id: number;
}

const cross2 = (a: Pt, b: Pt, c: Pt) =>
  (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);

function segmentsCross(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  const d1 = cross2(c, d, a);
  const d2 = cross2(c, d, b);
  const d3 = cross2(a, b, c);
  const d4 = cross2(a, b, d);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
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
        return (
          cross2(prev.point, current.point, p) > 1e-12 &&
          cross2(current.point, next.point, p) > 1e-12 &&
          cross2(next.point, prev.point, p) > 1e-12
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

export interface FollowPathPoint {
  co: Vec3;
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
      rings.map((ring, ringIndex) => {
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
    if ((text.fillMode === 'both' || text.fillMode === 'back') && frontLevel !== backLevel) {
      for (const [a, b, c] of triangulateContour(contour, idOf(backLevel))) {
        faces.push([a, c, b]);
      }
    }
    if (text.fillMode === 'back' && frontLevel === backLevel) {
      // Flat text, back fill only: flip the single cap.
      for (let i = faces.length - 1; i >= 0; i--) {
        const face = faces[i] as number[];
        if (face.length === 3) faces[i] = [face[0] as number, face[2] as number, face[1] as number];
        else break;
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

export interface TextStatistics {
  characters: number;
  lines: number;
  width: number;
  height: number;
  vertices: number;
  faces: number;
  volume: number;
}

export function textStatistics(
  text: BlenderText,
  lines: ShapedTextLine[],
  followPath?: Vec3[],
): TextStatistics {
  const { layout } = placedTextContours(text, lines);
  const mesh = evaluateTextMesh(text, lines, followPath);
  let volume = 0;
  for (const face of mesh.faces) {
    for (let i = 1; i + 1 < face.length; i++) {
      const a = mesh.vertices[face[0] as number] as Vec3;
      const b = mesh.vertices[face[i] as number] as Vec3;
      const c = mesh.vertices[face[i + 1] as number] as Vec3;
      volume +=
        (a[0] * (b[1] * c[2] - c[1] * b[2]) -
          a[1] * (b[0] * c[2] - c[0] * b[2]) +
          a[2] * (b[0] * c[1] - c[0] * b[1])) /
        6;
    }
  }
  return {
    characters: [...text.body].length,
    lines: layout.lines,
    width: layout.width,
    height: layout.height,
    vertices: mesh.vertices.length,
    faces: mesh.faces.length,
    volume: Math.abs(volume),
  };
}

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
