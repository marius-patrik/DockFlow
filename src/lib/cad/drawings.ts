import type {
  CadDesign,
  CadDrawing,
  CadDrawingAnnotation,
  CadDrawingDimension,
  CadDrawingSheet,
  CadDrawingView,
  CadRecomputeResult,
} from '../cad-types';
import { sampleStoryboard } from './animation';
import {
  drawingBendRows,
  drawingBomRows,
  drawingHoleRows,
  holeCallout,
  holeFeatures,
  toleranceText,
} from './drawing-tables';
import { findMaterial } from './materials';
import { sheetMetalFlatPattern } from './sheet-metal';

export {
  drawingBendRows,
  drawingBomRows,
  drawingHoleRows,
  fitDeviations,
  generalToleranceMm,
  holeCallout,
  renumberBalloons,
} from './drawing-tables';

/**
 * Drawing engine (Fusion parity §14): sheets/title blocks/borders,
 * base/projected/section/detail/auxiliary/break/broken-out/exploded/
 * flat-pattern views projected server-side from the recompute mesh
 * (feature + silhouette edges, midpoint-occlusion hidden-line
 * classification, tangent-edge classes, shaded faces), driven
 * dimensions with tolerances/fits, GD&T/datum/surface/weld/leader/
 * balloon/note/revision-cloud annotations, BOM/hole/bend/revision
 * tables, out-of-date detection by model hash, and print-scale
 * verification. Output is a layer-tagged primitive list per sheet;
 * `drawing-export.ts` renders SVG/DXF/PDF from it. Exact-curve HLR
 * (circles staying circles) is the OCCT-kernel upgrade path in
 * docs/plans/fusion360-editor.md §10 — tessellation edges are the
 * current geometry source, stated in the parity notes.
 */

export type Vec2 = [number, number];
export type Vec3 = [number, number, number];

export type DrawingPrimitive =
  | {
      kind: 'line';
      layer: string;
      a: Vec2;
      b: Vec2;
      dash?: string | undefined;
      widthMm?: number | undefined;
    }
  | {
      kind: 'polyline';
      layer: string;
      points: Vec2[];
      closed?: boolean;
      dash?: string;
      widthMm?: number | undefined;
    }
  | { kind: 'polygon'; layer: string; points: Vec2[]; fill: string; opacity?: number | undefined }
  | { kind: 'circle'; layer: string; centre: Vec2; radiusMm: number; dash?: string | undefined }
  | {
      kind: 'text';
      layer: string;
      at: Vec2;
      text: string;
      sizeMm: number;
      anchor?: 'start' | 'middle' | 'end';
      rotateDeg?: number;
    };

export interface DrawingBomRow {
  item: number;
  level: number;
  instanceId: string | null;
  definitionId: string;
  partNumber: string;
  description: string;
  material: string;
  quantity: number;
  massGrams: number | null;
}

export interface DrawingHoleRow {
  tag: string;
  featureId: string;
  xMm: number;
  yMm: number;
  diameterMm: number;
  depthMm: number | 'through';
  type: string;
  callout: string;
}

export interface DrawingBendRow {
  bend: number;
  edge: string;
  angleDeg: number;
  radiusMm: number;
  allowanceMm: number;
  deductionMm: number;
  direction: string;
}

export interface RenderedDrawingSheet {
  sheetId: string;
  name: string;
  widthMm: number;
  heightMm: number;
  primitives: DrawingPrimitive[];
}

export interface GeneratedDrawing {
  drawingId: string;
  name: string;
  standard: CadDrawing['standard'];
  modelHash: string;
  outOfDate: boolean;
  sheets: RenderedDrawingSheet[];
  bom: DrawingBomRow[];
  holes: DrawingHoleRow[];
  bends: DrawingBendRow[];
  warnings: string[];
  viewStats: Array<{ viewId: string; visibleEdges: number; hiddenEdges: number }>;
}

/** Sheet presets in mm (landscape width × height). */
export const DRAWING_SHEET_PRESETS: Record<string, { widthMm: number; heightMm: number }> = {
  A0: { widthMm: 1189, heightMm: 841 },
  A1: { widthMm: 841, heightMm: 594 },
  A2: { widthMm: 594, heightMm: 420 },
  A3: { widthMm: 420, heightMm: 297 },
  A4: { widthMm: 297, heightMm: 210 },
  'ANSI-A': { widthMm: 279.4, heightMm: 215.9 },
  'ANSI-B': { widthMm: 431.8, heightMm: 279.4 },
  'ANSI-C': { widthMm: 558.8, heightMm: 431.8 },
  'ANSI-D': { widthMm: 863.6, heightMm: 558.8 },
  'ANSI-E': { widthMm: 1117.6, heightMm: 863.6 },
};

export const DRAWING_GDT_SYMBOLS: Record<string, string> = {
  straightness: '⏤',
  flatness: '⏥',
  circularity: '○',
  cylindricity: '⌭',
  'profile-line': '⌒',
  'profile-surface': '⌓',
  angularity: '∠',
  perpendicularity: '⊥',
  parallelism: '∥',
  position: '⌖',
  concentricity: '◎',
  symmetry: '⌯',
  'circular-runout': '↗',
  'total-runout': '⇗',
};

export function drawingSheetSize(sheet: CadDrawingSheet): { widthMm: number; heightMm: number } {
  const preset = DRAWING_SHEET_PRESETS[sheet.preset] ?? DRAWING_SHEET_PRESETS.A3;
  let widthMm = sheet.preset === 'custom' ? (sheet.customWidthMm ?? 420) : preset.widthMm;
  let heightMm = sheet.preset === 'custom' ? (sheet.customHeightMm ?? 297) : preset.heightMm;
  if (sheet.orientation === 'portrait' && widthMm > heightMm)
    [widthMm, heightMm] = [heightMm, widthMm];
  if (sheet.orientation === 'landscape' && heightMm > widthMm)
    [widthMm, heightMm] = [heightMm, widthMm];
  return { widthMm, heightMm };
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`)
      .join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

/** Hash of everything a drawing depends on; mismatch = out of date. */
export function drawingModelHash(design: CadDesign): string {
  const relevant = {
    features: design.features,
    componentDefinitions: design.componentDefinitions,
    components: design.components,
    joints: design.joints,
    parameters: design.parameters,
    configurations: design.configurations,
    activeConfigurationId: design.activeConfigurationId,
    sheetMetalRule: design.sheetMetalRule,
    bodyMaterialId: design.bodyMaterialId,
    componentMaterialIds: design.componentMaterialIds,
    customMaterials: design.customMaterials,
  };
  const text = stableStringify(relevant);
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/** A starter drawing: A3 ISO, front/top/right views, overall dims, BOM. */
export function createDefaultDrawing(name = 'Drawing1'): CadDrawing {
  return {
    id: `drawing-${Date.now().toString(36)}`,
    name,
    standard: 'ISO',
    source: 'design',
    sheets: [
      {
        id: 'sheet-1',
        name: 'Sheet1',
        preset: 'A3',
        orientation: 'landscape',
        border: true,
        zones: true,
        revisionTable: true,
        printCalibration: true,
        titleBlock: {
          template: 'iso-standard',
          fields: {
            title: '{name}',
            partNumber: '{partNumber}',
            material: '{material}',
            mass: '{mass}',
            scale: '{scale}',
            standard: '{standard}',
            date: '{date}',
            revision: '{revision}',
          },
        },
      },
    ],
    views: [
      {
        id: 'view-front',
        name: 'Front',
        sheetId: 'sheet-1',
        kind: 'base',
        orientation: 'front',
        position: [130, 170],
        scale: 1,
        style: 'hidden-lines',
        centreMarks: true,
        threadCosmetic: true,
      },
      {
        id: 'view-top',
        name: 'Top',
        sheetId: 'sheet-1',
        kind: 'projected',
        parentViewId: 'view-front',
        projectedDirection: 'down',
        orientation: 'top',
        position: [130, 70],
        scale: 1,
        style: 'hidden-lines',
        centreMarks: true,
        threadCosmetic: true,
      },
      {
        id: 'view-right',
        name: 'Right',
        sheetId: 'sheet-1',
        kind: 'projected',
        parentViewId: 'view-front',
        projectedDirection: 'right',
        orientation: 'right',
        position: [260, 170],
        scale: 1,
        style: 'hidden-lines',
        centreMarks: true,
      },
    ],
    dimensions: [],
    annotations: [],
    tables: {
      bom: { enabled: true, mode: 'parts-only', sort: 'item', position: [300, 250] },
      holeTable: { enabled: true, position: [300, 190] },
      bendTable: { enabled: false, position: [300, 130] },
    },
    revisions: [
      { rev: 'A', date: new Date().toISOString().slice(0, 10), description: 'Initial release' },
    ],
    generalTolerance: 'medium',
  };
}

export function validateDrawing(drawing: CadDrawing): string[] {
  const problems: string[] = [];
  const sheetIds = new Set<string>();
  for (const sheet of drawing.sheets) {
    if (sheetIds.has(sheet.id)) problems.push(`duplicate sheet id ${sheet.id}`);
    sheetIds.add(sheet.id);
    const size = drawingSheetSize(sheet);
    if (!(size.widthMm > 0) || !(size.heightMm > 0)) problems.push(`sheet ${sheet.id} has no size`);
  }
  const viewIds = new Set<string>();
  for (const view of drawing.views) {
    if (viewIds.has(view.id)) problems.push(`duplicate view id ${view.id}`);
    viewIds.add(view.id);
    if (!sheetIds.has(view.sheetId))
      problems.push(`view ${view.id} references unknown sheet ${view.sheetId}`);
    if (!(view.scale > 0)) problems.push(`view ${view.id} scale must be positive`);
    if (
      view.kind === 'projected' &&
      view.parentViewId &&
      !drawing.views.some((v) => v.id === view.parentViewId)
    )
      problems.push(`view ${view.id} references unknown parent ${view.parentViewId}`);
    if ((view.kind === 'section' || view.kind === 'broken-out-section') && !view.section)
      problems.push(`section view ${view.id} has no section definition`);
    if (view.kind === 'detail' && !view.detail)
      problems.push(`detail view ${view.id} has no boundary`);
    if (view.kind === 'break' && view.break && view.break.toMm <= view.break.fromMm)
      problems.push(`break view ${view.id} interval is empty`);
  }
  for (const dimension of drawing.dimensions) {
    if (!viewIds.has(dimension.viewId))
      problems.push(`dimension ${dimension.id} references unknown view ${dimension.viewId}`);
    if (dimension.points.length < 2 && !dimension.holeFeatureId)
      problems.push(`dimension ${dimension.id} needs two anchor points or a hole feature`);
  }
  return problems;
}

/** 1:1 print verification: measured calibration bar vs expected. */
export function verifyPrintScale(input: { expectedMm: number; measuredMm: number }) {
  const errorPercent = ((input.measuredMm - input.expectedMm) / input.expectedMm) * 100;
  return {
    expectedMm: input.expectedMm,
    measuredMm: input.measuredMm,
    errorPercent,
    pass: Math.abs(errorPercent) <= 0.5,
    correctionFactor: input.expectedMm / input.measuredMm,
  };
}

// --- vector helpers -------------------------------------------------------
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale3 = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const length3 = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
const normalize = (a: Vec3): Vec3 => {
  const len = length3(a) || 1;
  return [a[0] / len, a[1] / len, a[2] / len];
};

interface ViewBasis {
  u: Vec3;
  v: Vec3;
  w: Vec3;
}

function basisFromNormal(normal: Vec3, upHint: Vec3 = [0, 0, 1]): ViewBasis {
  const w = normalize(normal);
  const up = Math.abs(dot(w, normalize(upHint))) > 0.95 ? ([0, 1, 0] as Vec3) : upHint;
  const u = normalize(cross(up, w));
  const v = cross(w, u);
  return { u, v, w };
}

const ORIENTATION_NORMALS: Record<string, Vec3> = {
  front: [0, -1, 0],
  back: [0, 1, 0],
  top: [0, 0, 1],
  bottom: [0, 0, -1],
  right: [1, 0, 0],
  left: [-1, 0, 0],
  isometric: [1, -1, 1],
};

function viewBasis(view: CadDrawingView, views: CadDrawingView[]): ViewBasis {
  if (view.kind === 'projected' && view.parentViewId) {
    const parent = views.find((v) => v.id === view.parentViewId);
    if (parent) {
      const p = viewBasis({ ...parent, kind: 'base' }, views);
      switch (view.projectedDirection ?? 'right') {
        case 'right':
          return { u: scale3(p.w, -1), v: p.v, w: p.u };
        case 'left':
          return { u: p.w, v: p.v, w: scale3(p.u, -1) };
        case 'up':
          return { u: p.u, v: scale3(p.w, -1), w: p.v };
        case 'down':
          return { u: p.u, v: p.w, w: scale3(p.v, -1) };
      }
    }
  }
  const normal = view.normal ?? ORIENTATION_NORMALS[view.orientation] ?? ORIENTATION_NORMALS.front;
  const up: Vec3 =
    view.up ??
    (view.orientation === 'top'
      ? [0, 1, 0]
      : view.orientation === 'bottom'
        ? [0, -1, 0]
        : [0, 0, 1]);
  return basisFromNormal(normal, up);
}

interface Triangle {
  points: [Vec3, Vec3, Vec3];
  normal: Vec3;
}

function meshTriangles(result: CadRecomputeResult): Triangle[] {
  const { positions, indices } = result.mesh;
  const triangles: Triangle[] = [];
  const vertex = (index: number): Vec3 => [
    positions[index * 3] ?? 0,
    positions[index * 3 + 1] ?? 0,
    positions[index * 3 + 2] ?? 0,
  ];
  for (let i = 0; i + 2 < indices.length; i += 3) {
    const points: [Vec3, Vec3, Vec3] = [
      vertex(indices[i]),
      vertex(indices[i + 1]),
      vertex(indices[i + 2]),
    ];
    const normal = cross(sub(points[1], points[0]), sub(points[2], points[0]));
    if (length3(normal) < 1e-12) continue;
    triangles.push({ points, normal: normalize(normal) });
  }
  if (triangles.length > 0) return triangles;
  // Empty mesh: draw the bounding box so the sheet is never blank.
  const { min, max } = result.mass.bbox;
  const corners: Vec3[] = [
    [min[0], min[1], min[2]],
    [max[0], min[1], min[2]],
    [max[0], max[1], min[2]],
    [min[0], max[1], min[2]],
    [min[0], min[1], max[2]],
    [max[0], min[1], max[2]],
    [max[0], max[1], max[2]],
    [min[0], max[1], max[2]],
  ];
  const faces = [
    [0, 1, 2, 3],
    [4, 7, 6, 5],
    [0, 4, 5, 1],
    [1, 5, 6, 2],
    [2, 6, 7, 3],
    [3, 7, 4, 0],
  ];
  for (const [a, b, c, d] of faces) {
    for (const tri of [
      [a, b, c],
      [a, c, d],
    ]) {
      const points = tri.map((i) => corners[i]) as [Vec3, Vec3, Vec3];
      triangles.push({
        points,
        normal: normalize(cross(sub(points[1], points[0]), sub(points[2], points[0]))),
      });
    }
  }
  return triangles;
}

interface ProjectedPoint {
  xy: Vec2;
  depth: number;
  model: Vec3;
}

const project = (point: Vec3, basis: ViewBasis): ProjectedPoint => ({
  xy: [dot(point, basis.u), dot(point, basis.v)],
  depth: dot(point, basis.w),
  model: point,
});

interface DrawingEdge {
  a: ProjectedPoint;
  b: ProjectedPoint;
  cls: 'visible' | 'hidden' | 'tangent' | 'section' | 'centre' | 'sketch' | 'cosmetic';
}

/** Feature/silhouette/tangent edges with hidden-line classification. */
function projectedEdges(
  triangles: Triangle[],
  basis: ViewBasis,
  warnings: string[],
): DrawingEdge[] {
  const key = (p: Vec3) => p.map((c) => Math.round(c * 1000)).join(',');
  const edgeMap = new Map<
    string,
    { a: Vec3; b: Vec3; normals: Vec3[]; triangleIndexes: number[] }
  >();
  triangles.forEach((triangle, triangleIndex) => {
    for (let e = 0; e < 3; e++) {
      const a = triangle.points[e];
      const b = triangle.points[(e + 1) % 3];
      const ka = key(a);
      const kb = key(b);
      const id = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
      const existing = edgeMap.get(id);
      if (existing) {
        existing.normals.push(triangle.normal);
        existing.triangleIndexes.push(triangleIndex);
      } else {
        edgeMap.set(id, { a, b, normals: [triangle.normal], triangleIndexes: [triangleIndex] });
      }
    }
  });

  const projectedTriangles = triangles.map((triangle) =>
    triangle.points.map((point) => project(point, basis)),
  );
  const edges = [...edgeMap.values()];
  const occluded = (mid: ProjectedPoint, own: Set<number>): boolean => {
    const stride = Math.max(1, Math.floor(projectedTriangles.length / 4000));
    for (let t = 0; t < projectedTriangles.length; t += stride) {
      if (own.has(t)) continue;
      const [p0, p1, p2] = projectedTriangles[t];
      const denom =
        (p1.xy[1] - p2.xy[1]) * (p0.xy[0] - p2.xy[0]) +
        (p2.xy[0] - p1.xy[0]) * (p0.xy[1] - p2.xy[1]);
      if (Math.abs(denom) < 1e-12) continue;
      const alpha =
        ((p1.xy[1] - p2.xy[1]) * (mid.xy[0] - p2.xy[0]) +
          (p2.xy[0] - p1.xy[0]) * (mid.xy[1] - p2.xy[1])) /
        denom;
      const beta =
        ((p2.xy[1] - p0.xy[1]) * (mid.xy[0] - p2.xy[0]) +
          (p0.xy[0] - p2.xy[0]) * (mid.xy[1] - p2.xy[1])) /
        denom;
      const gamma = 1 - alpha - beta;
      if (alpha < -1e-9 || beta < -1e-9 || gamma < -1e-9) continue;
      const depth = alpha * p0.depth + beta * p1.depth + gamma * p2.depth;
      if (depth > mid.depth + 1e-4) return true;
    }
    return false;
  };

  const result: DrawingEdge[] = [];
  const MaxEdges = 20000;
  if (edges.length > MaxEdges)
    warnings.push(`view edge count ${edges.length} capped at ${MaxEdges} for drawing generation`);
  for (const edge of edges.slice(0, MaxEdges)) {
    const [n0, n1] = edge.normals;
    const boundary = edge.normals.length === 1;
    const dihedral = n1 ? Math.acos(Math.min(1, Math.max(-1, dot(n0, n1)))) : Math.PI;
    const silhouette =
      n1 !== undefined && dot(n0, basis.w) * dot(n1, basis.w) < 0 && dihedral > 0.05;
    const tangent = !boundary && dihedral <= 0.26 && !silhouette;
    if (!boundary && !silhouette && !tangent && dihedral <= 0.26) continue;
    const a = project(edge.a, basis);
    const b = project(edge.b, basis);
    if (Math.hypot(a.xy[0] - b.xy[0], a.xy[1] - b.xy[1]) < 1e-9) continue;
    const mid: ProjectedPoint = {
      xy: [(a.xy[0] + b.xy[0]) / 2, (a.xy[1] + b.xy[1]) / 2],
      depth: (a.depth + b.depth) / 2,
      model: scale3(add(edge.a, edge.b), 0.5),
    };
    const hidden = occluded(mid, new Set(edge.triangleIndexes));
    result.push({ a, b, cls: tangent ? 'tangent' : hidden ? 'hidden' : 'visible' });
  }
  return result;
}

// --- segment clipping in projected (model-mm) space -----------------------
type Segment = { a: Vec2; b: Vec2; cls: DrawingEdge['cls'] };

function clipSegmentToRect(segment: Segment, min: Vec2, max: Vec2): Segment | null {
  const [x1, y1] = segment.a;
  const [x2, y2] = segment.b;
  const dx = x2 - x1;
  const dy = y2 - y1;
  let t0 = 0;
  let t1 = 1;
  const tests: Array<[number, number]> = [
    [-dx, x1 - min[0]],
    [dx, max[0] - x1],
    [-dy, y1 - min[1]],
    [dy, max[1] - y1],
  ];
  for (const [p, q] of tests) {
    if (Math.abs(p) < 1e-12) {
      if (q < 0) return null;
      continue;
    }
    const r = q / p;
    if (p < 0) t0 = Math.max(t0, r);
    else t1 = Math.min(t1, r);
    if (t0 > t1) return null;
  }
  return {
    ...segment,
    a: [x1 + dx * t0, y1 + dy * t0],
    b: [x1 + dx * t1, y1 + dy * t1],
  };
}

function clipSegmentToCircle(segment: Segment, centre: Vec2, radius: number): Segment | null {
  const d: Vec2 = [segment.b[0] - segment.a[0], segment.b[1] - segment.a[1]];
  const f: Vec2 = [segment.a[0] - centre[0], segment.a[1] - centre[1]];
  const a = d[0] * d[0] + d[1] * d[1];
  if (a < 1e-12) return Math.hypot(f[0], f[1]) <= radius ? segment : null;
  const b = 2 * (f[0] * d[0] + f[1] * d[1]);
  const c = f[0] * f[0] + f[1] * f[1] - radius * radius;
  const discriminant = b * b - 4 * a * c;
  if (discriminant < 0) return null;
  const root = Math.sqrt(discriminant);
  const t0 = Math.max(0, (-b - root) / (2 * a));
  const t1 = Math.min(1, (-b + root) / (2 * a));
  if (t0 > t1) return null;
  return {
    ...segment,
    a: [segment.a[0] + d[0] * t0, segment.a[1] + d[1] * t0],
    b: [segment.a[0] + d[0] * t1, segment.a[1] + d[1] * t1],
  };
}

/** Remove the broken interval and shift the far side toward the near. */
function applyBreak(segments: Segment[], view: CadDrawingView): Segment[] {
  if (!view.break) return segments;
  const { axis, fromMm, toMm } = view.break;
  const gap = view.break.gapMm ?? 4;
  const shift = toMm - fromMm - gap;
  const index = axis === 'horizontal' ? 0 : 1;
  const out: Segment[] = [];
  for (const segment of segments) {
    const lo = Math.min(segment.a[index], segment.b[index]);
    const hi = Math.max(segment.a[index], segment.b[index]);
    const pieces: Segment[] = [];
    if (lo < fromMm) {
      const clipped =
        index === 0
          ? clipSegmentToRect(segment, [-1e9, -1e9], [fromMm, 1e9])
          : clipSegmentToRect(segment, [-1e9, -1e9], [1e9, fromMm]);
      if (clipped) pieces.push(clipped);
    }
    if (hi > toMm) {
      const clipped =
        index === 0
          ? clipSegmentToRect(segment, [toMm, -1e9], [1e9, 1e9])
          : clipSegmentToRect(segment, [-1e9, toMm], [1e9, 1e9]);
      if (clipped) {
        const shifted: Segment = {
          ...clipped,
          a: [...clipped.a] as Vec2,
          b: [...clipped.b] as Vec2,
        };
        shifted.a[index] -= shift;
        shifted.b[index] -= shift;
        pieces.push(shifted);
      }
    }
    out.push(...pieces);
  }
  return out;
}

function clipPolygonToPlane(
  points: Vec3[],
  normal: Vec3,
  offset: number,
  keepBelow: boolean,
): Vec3[] {
  const out: Vec3[] = [];
  const distance = (p: Vec3) => dot(p, normal) - offset;
  for (let i = 0; i < points.length; i++) {
    const current = points[i];
    const next = points[(i + 1) % points.length];
    const dc = distance(current);
    const dn = distance(next);
    const inside = (d: number) => (keepBelow ? d <= 1e-9 : d >= -1e-9);
    if (inside(dc)) out.push(current);
    if (inside(dc) !== inside(dn)) {
      const t = dc / (dc - dn);
      out.push(add(current, scale3(sub(next, current), t)));
    }
  }
  return out;
}

interface ViewTransform {
  basis: ViewBasis;
  centre: Vec2;
  position: Vec2;
  scale: number;
  toSheet: (xy: Vec2) => Vec2;
  projectToSheet: (point: Vec3) => Vec2;
}

function viewTransform(
  view: CadDrawingView,
  basis: ViewBasis,
  bbox: CadRecomputeResult['mass']['bbox'],
): ViewTransform {
  const centreModel: Vec3 = [
    (bbox.min[0] + bbox.max[0]) / 2,
    (bbox.min[1] + bbox.max[1]) / 2,
    (bbox.min[2] + bbox.max[2]) / 2,
  ];
  const centre = project(centreModel, basis).xy;
  const toSheet = (xy: Vec2): Vec2 => [
    view.position[0] + (xy[0] - centre[0]) * view.scale,
    view.position[1] + (xy[1] - centre[1]) * view.scale,
  ];
  return {
    basis,
    centre,
    position: view.position,
    scale: view.scale,
    toSheet,
    projectToSheet: (point) => toSheet(project(point, basis).xy),
  };
}

const EDGE_LAYERS: Record<DrawingEdge['cls'], { layer: string; dash?: string; widthMm?: number }> =
  {
    visible: { layer: 'VISIBLE', widthMm: 0.5 },
    hidden: { layer: 'HIDDEN', dash: '4 2', widthMm: 0.25 },
    tangent: { layer: 'TANGENT', dash: '8 2 2 2', widthMm: 0.18 },
    section: { layer: 'SECTION', widthMm: 0.7 },
    centre: { layer: 'CENTRE', dash: '12 3 3 3', widthMm: 0.18 },
    sketch: { layer: 'SKETCH', dash: '2 2', widthMm: 0.18 },
    cosmetic: { layer: 'COSMETIC', dash: '6 2', widthMm: 0.18 },
  };

function segmentPrimitive(segment: Segment, transform: ViewTransform): DrawingPrimitive {
  const style = EDGE_LAYERS[segment.cls];
  return {
    kind: 'line',
    layer: style.layer,
    a: transform.toSheet(segment.a),
    b: transform.toSheet(segment.b),
    dash: style.dash,
    widthMm: style.widthMm,
  };
}

interface ViewContext {
  design: CadDesign;
  drawing: CadDrawing;
  result: CadRecomputeResult;
  triangles: Triangle[];
  warnings: string[];
  properties: Record<string, string>;
}

function renderView(
  view: CadDrawingView,
  context: ViewContext,
): { primitives: DrawingPrimitive[]; transform: ViewTransform; visible: number; hidden: number } {
  const { design, result, triangles, warnings } = context;
  const basis = viewBasis(view, context.drawing.views);
  const transform = viewTransform(view, basis, result.mass.bbox);
  const primitives: DrawingPrimitive[] = [];
  let visible = 0;
  let hidden = 0;

  if (view.kind === 'flat-pattern') {
    try {
      const pattern = sheetMetalFlatPattern(design);
      const outline = pattern.outline.map((point) => [point[0], point[1]] as Vec2);
      const centre: Vec2 = [
        outline.reduce((sum, p) => sum + p[0], 0) / outline.length,
        outline.reduce((sum, p) => sum + p[1], 0) / outline.length,
      ];
      const toSheet = (point: Vec2): Vec2 => [
        view.position[0] + (point[0] - centre[0]) * view.scale,
        view.position[1] + (point[1] - centre[1]) * view.scale,
      ];
      primitives.push({
        kind: 'polyline',
        layer: 'VISIBLE',
        points: outline.map(toSheet),
        closed: true,
        widthMm: 0.5,
      });
      for (const bend of pattern.bends) {
        primitives.push({
          kind: 'line',
          layer: 'CENTRE',
          a: toSheet(bend.line[0]),
          b: toSheet(bend.line[1]),
          dash: EDGE_LAYERS.centre.dash,
          widthMm: 0.18,
        });
        if (view.flatPattern?.bendAnnotations !== false) {
          const mid = toSheet([
            (bend.line[0][0] + bend.line[1][0]) / 2,
            (bend.line[0][1] + bend.line[1][1]) / 2,
          ]);
          primitives.push({
            kind: 'text',
            layer: 'ANNOTATION',
            at: [mid[0] + 2, mid[1] + 2],
            text: `${bend.direction.toUpperCase()} ${bend.angle.toFixed(0)}° R${bend.bendRadius.toFixed(1)}`,
            sizeMm: 3,
          });
        }
      }
      visible = pattern.outline.length;
    } catch (error) {
      warnings.push(
        `flat-pattern view ${view.id}: ${error instanceof Error ? error.message : 'unavailable'}`,
      );
    }
    return { primitives, transform, visible, hidden };
  }

  if (view.kind === 'exploded') {
    const instances = result.assembly?.instances ?? [];
    if (instances.length === 0)
      warnings.push(`exploded view ${view.id} needs an assembly; showing the design body`);
    let factor = view.exploded?.factor ?? 1.5;
    const storyboard = view.exploded?.storyboardId
      ? (design.storyboards ?? []).find((entry) => entry.id === view.exploded?.storyboardId)
      : undefined;
    if (storyboard) {
      const sample = sampleStoryboard(
        storyboard,
        view.exploded?.storyboardTimeSec ?? storyboard.durationSec,
      );
      factor = 1 + sample.explodeFactor * Math.max(0.1, factor - 1);
    }
    const centreModel = result.mass.centroid;
    for (const instance of instances) {
      const offset = view.exploded?.offsets?.[instance.instanceId] ?? [0, 0, 0];
      const shift = add(
        scale3(sub(instance.mass.centroid, centreModel), factor - 1),
        offset as Vec3,
      );
      const { min, max } = instance.mass.bbox;
      const corners: Vec3[] = [];
      for (const x of [min[0], max[0]])
        for (const y of [min[1], max[1]])
          for (const z of [min[2], max[2]]) corners.push(add([x, y, z], shift));
      const boxEdges: Array<[number, number]> = [
        [0, 1],
        [0, 2],
        [0, 4],
        [1, 3],
        [1, 5],
        [2, 3],
        [2, 6],
        [3, 7],
        [4, 5],
        [4, 6],
        [5, 7],
        [6, 7],
      ];
      for (const [a, b] of boxEdges) {
        primitives.push({
          kind: 'line',
          layer: 'VISIBLE',
          a: transform.projectToSheet(corners[a]),
          b: transform.projectToSheet(corners[b]),
          widthMm: 0.4,
        });
        visible++;
      }
      primitives.push({
        kind: 'text',
        layer: 'ANNOTATION',
        at: transform.projectToSheet(add(instance.mass.centroid, shift)),
        text: instance.name,
        sizeMm: 3,
        anchor: 'middle',
      });
    }
    if (instances.length > 0) return { primitives, transform, visible, hidden };
  }

  const section = view.section;
  const isSection = view.kind === 'section' || view.kind === 'broken-out-section';
  let viewTriangles = triangles;
  const sectionSegments: Segment[] = [];
  const hatchPolygons: Vec2[][] = [];
  if (isSection && section) {
    const normal = normalize(section.planeNormal ?? basis.w);
    const keepBelow = (section.keepSide ?? 'below') === 'below';
    const offsetAt = (point: Vec3): number => {
      if (section.mode === 'offset' && section.offsetSteps?.length) {
        const x = dot(point, basis.u);
        for (const step of section.offsetSteps) if (x <= step.untilXMm) return step.offsetMm;
        return section.offsetSteps[section.offsetSteps.length - 1].offsetMm;
      }
      return section.offsetMm;
    };
    const clipped: Triangle[] = [];
    for (const triangle of triangles) {
      const centroid = scale3(
        add(add(triangle.points[0], triangle.points[1]), triangle.points[2]),
        1 / 3,
      );
      const offset = offsetAt(centroid);
      let polygon = clipPolygonToPlane(triangle.points, normal, offset, keepBelow);
      if (section.mode === 'half') {
        // Only the right half (projected x beyond centre) is sectioned.
        const centreX = transform.centre[0];
        const rightSide = polygon.filter((p) => dot(p, basis.u) >= centreX);
        const leftSide = triangle.points.filter((p) => dot(p, basis.u) < centreX);
        polygon = [...leftSide, ...rightSide];
      }
      if (section.mode === 'broken-out' && view.detail) {
        const detailCentre = project(view.detail.centre, basis).xy;
        const radius = view.detail.radiusMm ?? 20;
        const centroidXy = project(centroid, basis).xy;
        const inside =
          Math.hypot(centroidXy[0] - detailCentre[0], centroidXy[1] - detailCentre[1]) <= radius;
        if (!inside) polygon = triangle.points;
      }
      for (let i = 1; i + 1 < polygon.length; i++) {
        clipped.push({
          points: [polygon[0], polygon[i], polygon[i + 1]],
          normal: triangle.normal,
        });
      }
      // Intersection of the triangle with the cutting plane.
      const distances = triangle.points.map((p) => dot(p, normal) - offset);
      const crossings: Vec3[] = [];
      for (let e = 0; e < 3; e++) {
        const a = triangle.points[e];
        const b = triangle.points[(e + 1) % 3];
        const da = distances[e];
        const db = distances[(e + 1) % 3];
        if ((da < 0 && db > 0) || (da > 0 && db < 0)) {
          crossings.push(add(a, scale3(sub(b, a), da / (da - db))));
        }
      }
      if (crossings.length >= 2) {
        sectionSegments.push({
          a: project(crossings[0], basis).xy,
          b: project(crossings[1], basis).xy,
          cls: 'section',
        });
        hatchPolygons.push(
          clipPolygonToPlane(triangle.points, normal, offset, keepBelow).map(
            (p) => project(p, basis).xy,
          ),
        );
      }
    }
    viewTriangles = clipped;
  }

  if (view.style === 'shaded' || view.style === 'shaded-hidden') {
    const light = normalize([0.4, -0.6, 0.8]);
    const shaded = viewTriangles
      .map((triangle) => ({
        triangle,
        depth: triangle.points.reduce((sum, p) => sum + dot(p, basis.w), 0) / 3,
      }))
      .sort((a, b) => a.depth - b.depth)
      .slice(-10000);
    for (const { triangle } of shaded) {
      const shade = 0.55 + 0.4 * Math.abs(dot(triangle.normal, light));
      const grey = Math.round(255 * (1 - shade * 0.55));
      primitives.push({
        kind: 'polygon',
        layer: 'SHADED',
        points: triangle.points.map((p) => transform.projectToSheet(p)),
        fill: `rgb(${grey},${grey},${grey})`,
        opacity: 0.9,
      });
    }
  }

  let segments: Segment[] = projectedEdges(viewTriangles, basis, warnings).map((edge) => ({
    a: edge.a.xy,
    b: edge.b.xy,
    cls: edge.cls,
  }));
  segments.push(...sectionSegments);

  if (view.kind === 'detail' && view.detail) {
    const centre = project(view.detail.centre, basis).xy;
    if (view.detail.shape === 'circle') {
      const radius = view.detail.radiusMm ?? 20;
      segments = segments
        .map((segment) => clipSegmentToCircle(segment, centre, radius))
        .filter((s): s is Segment => s !== null);
      primitives.push({
        kind: 'circle',
        layer: 'ANNOTATION',
        centre: transform.toSheet(centre),
        radiusMm: radius * view.scale,
        dash: '6 3',
      });
    } else {
      const halfW = (view.detail.widthMm ?? 40) / 2;
      const halfH = (view.detail.heightMm ?? 40) / 2;
      segments = segments
        .map((segment) =>
          clipSegmentToRect(
            segment,
            [centre[0] - halfW, centre[1] - halfH],
            [centre[0] + halfW, centre[1] + halfH],
          ),
        )
        .filter((s): s is Segment => s !== null);
      const corner = transform.toSheet([centre[0] - halfW, centre[1] - halfH]);
      primitives.push({
        kind: 'polyline',
        layer: 'ANNOTATION',
        points: [
          corner,
          transform.toSheet([centre[0] + halfW, centre[1] - halfH]),
          transform.toSheet([centre[0] + halfW, centre[1] + halfH]),
          transform.toSheet([centre[0] - halfW, centre[1] + halfH]),
        ],
        closed: true,
        dash: '6 3',
      });
    }
    primitives.push({
      kind: 'text',
      layer: 'ANNOTATION',
      at: [view.position[0], view.position[1] - ((view.detail.radiusMm ?? 20) * view.scale + 6)],
      text: `DETAIL ${view.detail.label}  ${scaleLabel(view.scale)}`,
      sizeMm: 3.5,
      anchor: 'middle',
    });
  }

  if (view.kind === 'break') segments = applyBreak(segments, view);

  for (const segment of segments) {
    if (segment.cls === 'hidden' && view.style === 'no-hidden-lines') continue;
    if (segment.cls === 'tangent') {
      if ((view.tangentEdges ?? 'show') === 'hide') continue;
      if (view.tangentEdges === 'phantom') segment.cls = 'centre';
    }
    if (segment.cls === 'hidden') hidden++;
    else visible++;
    primitives.push(segmentPrimitive(segment, transform));
  }

  // Hatch inside sectioned material.
  if (isSection && section && (section.hatchPattern ?? 'ansi31') !== 'none') {
    const angle = ((section.hatchAngleDeg ?? 45) * Math.PI) / 180;
    const spacing = section.hatchScaleMm ?? 3;
    const direction: Vec2 = [Math.cos(angle), Math.sin(angle)];
    const normal2: Vec2 = [-direction[1], direction[0]];
    const angles = section.hatchPattern === 'cross' ? [angle, angle + Math.PI / 2] : [angle];
    for (const hatchAngle of angles) {
      const dir: Vec2 = [Math.cos(hatchAngle), Math.sin(hatchAngle)];
      const nor: Vec2 = [-dir[1], dir[0]];
      for (const polygon of hatchPolygons) {
        if (polygon.length < 3) continue;
        const offsets = polygon.map((p) => p[0] * nor[0] + p[1] * nor[1]);
        const minOffset = Math.min(...offsets);
        const maxOffset = Math.max(...offsets);
        for (
          let offset = Math.ceil(minOffset / spacing) * spacing;
          offset <= maxOffset;
          offset += spacing
        ) {
          const hits: Vec2[] = [];
          for (let e = 0; e < polygon.length; e++) {
            const a = polygon[e];
            const b = polygon[(e + 1) % polygon.length];
            const da = a[0] * nor[0] + a[1] * nor[1] - offset;
            const db = b[0] * nor[0] + b[1] * nor[1] - offset;
            if ((da <= 0 && db > 0) || (da > 0 && db <= 0)) {
              const t = da / (da - db);
              hits.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
            }
          }
          if (hits.length >= 2) {
            primitives.push({
              kind: 'line',
              layer: 'HATCH',
              a: transform.toSheet(hits[0]),
              b: transform.toSheet(hits[1]),
              widthMm: 0.18,
            });
          }
        }
      }
    }
    void direction;
    void normal2;
    primitives.push({
      kind: 'text',
      layer: 'ANNOTATION',
      at: [view.position[0], view.position[1] - 42 * view.scale],
      text: `SECTION ${section.label}-${section.label}`,
      sizeMm: 3.5,
      anchor: 'middle',
    });
  }

  // Centre marks/lines + thread cosmetics from hole features.
  const bbox = result.mass.bbox;
  if (view.centreLines) {
    const centreSheet = transform.toSheet(transform.centre);
    const extent = 60 * view.scale;
    primitives.push(
      {
        kind: 'line',
        layer: 'CENTRE',
        a: [centreSheet[0] - extent, centreSheet[1]],
        b: [centreSheet[0] + extent, centreSheet[1]],
        dash: EDGE_LAYERS.centre.dash,
        widthMm: 0.18,
      },
      {
        kind: 'line',
        layer: 'CENTRE',
        a: [centreSheet[0], centreSheet[1] - extent],
        b: [centreSheet[0], centreSheet[1] + extent],
        dash: EDGE_LAYERS.centre.dash,
        widthMm: 0.18,
      },
    );
  }
  if (view.centreMarks || view.threadCosmetic) {
    for (const hole of holeFeatures(design)) {
      const top: Vec3 = [hole.position[0], hole.position[1], bbox.max[2]];
      const bottom: Vec3 = [hole.position[0], hole.position[1], bbox.min[2]];
      const topSheet = transform.projectToSheet(top);
      const facingZ = Math.abs(basis.w[2]) > 0.9;
      if (view.centreMarks) {
        if (facingZ) {
          const arm = (hole.diameter / 2 + 3) * view.scale;
          primitives.push(
            {
              kind: 'line',
              layer: 'CENTRE',
              a: [topSheet[0] - arm, topSheet[1]],
              b: [topSheet[0] + arm, topSheet[1]],
              dash: EDGE_LAYERS.centre.dash,
              widthMm: 0.18,
            },
            {
              kind: 'line',
              layer: 'CENTRE',
              a: [topSheet[0], topSheet[1] - arm],
              b: [topSheet[0], topSheet[1] + arm],
              dash: EDGE_LAYERS.centre.dash,
              widthMm: 0.18,
            },
          );
        } else {
          primitives.push({
            kind: 'line',
            layer: 'CENTRE',
            a: transform.projectToSheet([top[0], top[1], bbox.max[2] + 4]),
            b: transform.projectToSheet([bottom[0], bottom[1], bbox.min[2] - 4]),
            dash: EDGE_LAYERS.centre.dash,
            widthMm: 0.18,
          });
        }
      }
      if (view.threadCosmetic && facingZ) {
        primitives.push({
          kind: 'circle',
          layer: 'COSMETIC',
          centre: topSheet,
          radiusMm: (hole.diameter / 2) * view.scale,
          dash: '6 2',
        });
        if (hole.counterboreDiameter) {
          primitives.push({
            kind: 'circle',
            layer: 'COSMETIC',
            centre: topSheet,
            radiusMm: (hole.counterboreDiameter / 2) * view.scale,
            dash: '6 2',
          });
        }
      }
    }
  }

  if (view.sketchOverlay) {
    for (const feature of design.features) {
      if (feature.kind !== 'sketch') continue;
      for (const entity of feature.entities) {
        if (entity.type === 'line') {
          primitives.push(
            segmentPrimitive(
              {
                a: project([entity.x1, entity.y1, 0], basis).xy,
                b: project([entity.x2, entity.y2, 0], basis).xy,
                cls: 'sketch',
              },
              transform,
            ),
          );
        } else if (entity.type === 'circle') {
          const points: Vec2[] = [];
          for (let i = 0; i <= 48; i++) {
            const angle = (i / 48) * Math.PI * 2;
            points.push(
              transform.projectToSheet([
                entity.cx + entity.r * Math.cos(angle),
                entity.cy + entity.r * Math.sin(angle),
                0,
              ]),
            );
          }
          primitives.push({
            kind: 'polyline',
            layer: 'SKETCH',
            points,
            dash: '2 2',
            widthMm: 0.18,
          });
        } else {
          const points: Vec2[] = [];
          for (let i = 0; i <= 24; i++) {
            const t = i / 24;
            const x =
              (1 - t) * (1 - t) * entity.x1 + 2 * (1 - t) * t * entity.xm + t * t * entity.x2;
            const y =
              (1 - t) * (1 - t) * entity.y1 + 2 * (1 - t) * t * entity.ym + t * t * entity.y2;
            points.push(transform.projectToSheet([x, y, 0]));
          }
          primitives.push({
            kind: 'polyline',
            layer: 'SKETCH',
            points,
            dash: '2 2',
            widthMm: 0.18,
          });
        }
      }
    }
  }

  if (view.interferenceDisplay) {
    for (const pair of result.assembly?.interference ?? []) {
      primitives.push({
        kind: 'text',
        layer: 'ANNOTATION',
        at: [view.position[0], view.position[1] + 45 * view.scale],
        text: `INTERFERENCE ${pair.a} × ${pair.b}: ${pair.volume.toFixed(1)} mm³`,
        sizeMm: 3,
        anchor: 'middle',
      });
    }
  }

  primitives.push({
    kind: 'text',
    layer: 'ANNOTATION',
    at: [view.position[0], view.position[1] - 52 * view.scale],
    text: `${view.name.toUpperCase()}  ${scaleLabel(view.scale)}`,
    sizeMm: 3,
    anchor: 'middle',
  });
  return { primitives, transform, visible, hidden };
}

export function scaleLabel(scale: number): string {
  if (scale >= 1) return `${trimNumber(scale)}:1`;
  return `1:${trimNumber(1 / scale)}`;
}

function trimNumber(value: number): string {
  return Number.isInteger(value)
    ? String(value)
    : value.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
}

function dimensionValue(
  dimension: CadDrawingDimension,
  transform: ViewTransform,
  design: CadDesign,
): { value: number; text: string } {
  const precision = dimension.precision ?? 2;
  const hole = dimension.holeFeatureId
    ? holeFeatures(design).find((h) => h.id === dimension.holeFeatureId)
    : undefined;
  let value = 0;
  let prefix = dimension.prefix ?? '';
  const points = dimension.points.map((point) => project(point, transform.basis).xy);
  switch (dimension.kind) {
    case 'linear-horizontal':
      value = Math.abs((points[1]?.[0] ?? 0) - (points[0]?.[0] ?? 0));
      break;
    case 'linear-vertical':
      value = Math.abs((points[1]?.[1] ?? 0) - (points[0]?.[1] ?? 0));
      break;
    case 'ordinate':
      value = Math.abs(points[1]?.[0] ?? 0);
      break;
    case 'diameter':
      value = hole
        ? hole.diameter
        : 2 *
          Math.hypot(
            (points[1]?.[0] ?? 0) - (points[0]?.[0] ?? 0),
            (points[1]?.[1] ?? 0) - (points[0]?.[1] ?? 0),
          );
      prefix = `⌀${prefix}`;
      break;
    case 'radius':
      value = hole
        ? hole.diameter / 2
        : Math.hypot(
            (points[1]?.[0] ?? 0) - (points[0]?.[0] ?? 0),
            (points[1]?.[1] ?? 0) - (points[0]?.[1] ?? 0),
          );
      prefix = `R${prefix}`;
      break;
    case 'angle': {
      const [a, vertex, b] = dimension.points;
      const va = sub(a, vertex);
      const vb = sub(b, vertex);
      value =
        (Math.acos(Math.min(1, Math.max(-1, dot(normalize(va), normalize(vb))))) * 180) / Math.PI;
      break;
    }
    case 'arc-length': {
      const [centre, start, end] = dimension.points;
      const radius = length3(sub(start, centre));
      const angle = Math.acos(
        Math.min(1, Math.max(-1, dot(normalize(sub(start, centre)), normalize(sub(end, centre))))),
      );
      value = radius * angle;
      prefix = `⌒${prefix}`;
      break;
    }
    default:
      value =
        points.length >= 2
          ? Math.hypot(points[1][0] - points[0][0], points[1][1] - points[0][1])
          : 0;
  }
  const suffix = dimension.kind === 'angle' ? '°' : (dimension.suffix ?? '');
  const measured = `${prefix}${value.toFixed(precision)}${suffix}${toleranceText(dimension, value)}`;
  const text = dimension.overrideValue
    ? `${dimension.overrideValue} (override, measured ${measured})`
    : hole && (dimension.kind === 'diameter' || dimension.kind === 'radius')
      ? `${measured} ${holeCallout(hole)}`
      : measured;
  return { value, text };
}

function arrow(at: Vec2, direction: Vec2, layer = 'DIMENSION'): DrawingPrimitive {
  const len = Math.hypot(direction[0], direction[1]) || 1;
  const d: Vec2 = [direction[0] / len, direction[1] / len];
  const perpendicular: Vec2 = [-d[1], d[0]];
  const size = 3;
  return {
    kind: 'polygon',
    layer,
    points: [
      at,
      [
        at[0] - d[0] * size + perpendicular[0] * size * 0.3,
        at[1] - d[1] * size + perpendicular[1] * size * 0.3,
      ],
      [
        at[0] - d[0] * size - perpendicular[0] * size * 0.3,
        at[1] - d[1] * size - perpendicular[1] * size * 0.3,
      ],
    ],
    fill: 'black',
  };
}

function renderDimension(
  dimension: CadDrawingDimension,
  transform: ViewTransform,
  design: CadDesign,
): DrawingPrimitive[] {
  const primitives: DrawingPrimitive[] = [];
  const offset = dimension.offsetMm ?? 10;
  const sheetPoints = dimension.points.map((point) => transform.projectToSheet(point));
  const { text } = dimensionValue(dimension, transform, design);

  const linear = (a: Vec2, b: Vec2, label: string, vertical: boolean) => {
    const lineA: Vec2 = vertical ? [a[0] - offset, a[1]] : [a[0], a[1] - offset];
    const lineB: Vec2 = vertical ? [b[0] - offset, b[1]] : [b[0], b[1] - offset];
    primitives.push(
      { kind: 'line', layer: 'DIMENSION', a, b: lineA, widthMm: 0.18 },
      { kind: 'line', layer: 'DIMENSION', a: b, b: lineB, widthMm: 0.18 },
      { kind: 'line', layer: 'DIMENSION', a: lineA, b: lineB, widthMm: 0.25 },
      arrow(lineA, [lineA[0] - lineB[0], lineA[1] - lineB[1]]),
      arrow(lineB, [lineB[0] - lineA[0], lineB[1] - lineA[1]]),
      {
        kind: 'text',
        layer: 'DIMENSION',
        at: [(lineA[0] + lineB[0]) / 2, (lineA[1] + lineB[1]) / 2 + 1.5],
        text: label,
        sizeMm: 3.2,
        anchor: 'middle',
      },
    );
  };

  switch (dimension.kind) {
    case 'linear-horizontal':
    case 'linear-aligned':
      linear(sheetPoints[0], sheetPoints[1], text, false);
      break;
    case 'linear-vertical':
      linear(sheetPoints[0], sheetPoints[1], text, true);
      break;
    case 'baseline':
      for (let i = 1; i < sheetPoints.length; i++) {
        const subDimension = {
          ...dimension,
          points: [dimension.points[0], dimension.points[i]],
          offsetMm: offset + (i - 1) * 7,
        };
        primitives.push(
          ...renderDimension({ ...subDimension, kind: 'linear-horizontal' }, transform, design),
        );
      }
      break;
    case 'chain':
      for (let i = 1; i < sheetPoints.length; i++) {
        const subDimension = {
          ...dimension,
          points: [dimension.points[i - 1], dimension.points[i]],
        };
        primitives.push(
          ...renderDimension({ ...subDimension, kind: 'linear-horizontal' }, transform, design),
        );
      }
      break;
    case 'ordinate': {
      const at = sheetPoints[1] ?? sheetPoints[0];
      primitives.push(
        { kind: 'line', layer: 'DIMENSION', a: at, b: [at[0], at[1] - offset], widthMm: 0.18 },
        {
          kind: 'text',
          layer: 'DIMENSION',
          at: [at[0], at[1] - offset - 4],
          text,
          sizeMm: 3.2,
          anchor: 'middle',
        },
      );
      break;
    }
    case 'diameter':
    case 'radius': {
      const centre = sheetPoints[0];
      const edge = sheetPoints[1] ?? [centre[0] + 10, centre[1]];
      const labelAt: Vec2 = [edge[0] + offset, edge[1] + offset];
      primitives.push(
        { kind: 'line', layer: 'DIMENSION', a: centre, b: edge, widthMm: 0.18 },
        { kind: 'line', layer: 'DIMENSION', a: edge, b: labelAt, widthMm: 0.18 },
        arrow(edge, [edge[0] - centre[0], edge[1] - centre[1]]),
        { kind: 'text', layer: 'DIMENSION', at: labelAt, text, sizeMm: 3.2 },
      );
      break;
    }
    case 'angle':
    case 'arc-length': {
      const vertex = sheetPoints[dimension.kind === 'angle' ? 1 : 0];
      primitives.push(
        { kind: 'line', layer: 'DIMENSION', a: vertex, b: sheetPoints[0], widthMm: 0.18 },
        {
          kind: 'line',
          layer: 'DIMENSION',
          a: vertex,
          b: sheetPoints[sheetPoints.length - 1],
          widthMm: 0.18,
        },
        {
          kind: 'text',
          layer: 'DIMENSION',
          at: [vertex[0] + offset, vertex[1] + offset],
          text,
          sizeMm: 3.2,
        },
      );
      break;
    }
  }
  return primitives;
}

function substituteProperties(text: string, properties: Record<string, string>): string {
  return text.replace(/\{(\w+)\}/g, (_match, key: string) => properties[key] ?? `{${key}}`);
}

function renderAnnotation(
  annotation: CadDrawingAnnotation,
  transform: ViewTransform | null,
  properties: Record<string, string>,
): DrawingPrimitive[] {
  const primitives: DrawingPrimitive[] = [];
  const at = annotation.position;
  const anchor =
    annotation.anchor && transform ? transform.projectToSheet(annotation.anchor) : null;
  const leader = (to: Vec2) => {
    if (!anchor) return;
    primitives.push(
      { kind: 'line', layer: 'ANNOTATION', a: anchor, b: to, widthMm: 0.25 },
      arrow(anchor, [anchor[0] - to[0], anchor[1] - to[1]], 'ANNOTATION'),
    );
  };
  switch (annotation.kind) {
    case 'gdt': {
      const symbol = DRAWING_GDT_SYMBOLS[annotation.symbol ?? ''] ?? annotation.symbol ?? '⌖';
      const cells = [
        symbol,
        `${annotation.modifiers?.includes('diameter') ? '⌀' : ''}${(annotation.toleranceMm ?? 0).toFixed(2)}${annotation.modifiers
          ?.filter((m) => m !== 'diameter')
          .map((m) => ` (${m})`)
          .join('')}`,
        ...(annotation.datums ?? []),
      ];
      let x = at[0];
      leader([at[0], at[1] + 3.5]);
      for (const cell of cells) {
        const width = Math.max(8, cell.length * 2.2 + 3);
        primitives.push(
          {
            kind: 'polyline',
            layer: 'ANNOTATION',
            points: [
              [x, at[1]],
              [x + width, at[1]],
              [x + width, at[1] + 7],
              [x, at[1] + 7],
            ],
            closed: true,
            widthMm: 0.35,
          },
          {
            kind: 'text',
            layer: 'ANNOTATION',
            at: [x + width / 2, at[1] + 2.2],
            text: cell,
            sizeMm: 3.2,
            anchor: 'middle',
          },
        );
        x += width;
      }
      break;
    }
    case 'datum': {
      leader([at[0] + 4, at[1]]);
      primitives.push(
        {
          kind: 'polygon',
          layer: 'ANNOTATION',
          points: [
            [at[0], at[1]],
            [at[0] + 4, at[1] - 2],
            [at[0] + 4, at[1] + 2],
          ],
          fill: 'black',
        },
        {
          kind: 'polyline',
          layer: 'ANNOTATION',
          points: [
            [at[0] + 4, at[1] - 3.5],
            [at[0] + 11, at[1] - 3.5],
            [at[0] + 11, at[1] + 3.5],
            [at[0] + 4, at[1] + 3.5],
          ],
          closed: true,
          widthMm: 0.35,
        },
        {
          kind: 'text',
          layer: 'ANNOTATION',
          at: [at[0] + 7.5, at[1] - 1.2],
          text: annotation.datumLetter ?? 'A',
          sizeMm: 3.5,
          anchor: 'middle',
        },
      );
      break;
    }
    case 'surface-texture': {
      leader(at);
      primitives.push(
        {
          kind: 'polyline',
          layer: 'ANNOTATION',
          points: [
            [at[0] - 4, at[1] + 6],
            [at[0], at[1]],
            [at[0] + 7, at[1] + 9],
          ],
          widthMm: 0.35,
        },
        {
          kind: 'line',
          layer: 'ANNOTATION',
          a: [at[0] - 4, at[1] + 6],
          b: [at[0] + 10, at[1] + 6],
          widthMm: 0.25,
        },
        {
          kind: 'text',
          layer: 'ANNOTATION',
          at: [at[0] + 1, at[1] + 7],
          text: `Ra ${(annotation.raMicrometers ?? 3.2).toFixed(1)}${annotation.lay ? ` ${annotation.lay}` : ''}${annotation.cutoffMm ? ` λc ${annotation.cutoffMm}` : ''}`,
          sizeMm: 3,
        },
      );
      break;
    }
    case 'weld': {
      const symbols: Record<string, string> = {
        fillet: '△',
        groove: '∨',
        spot: '○',
        plug: '⊓',
        seam: '⌒',
      };
      leader(at);
      primitives.push(
        { kind: 'line', layer: 'ANNOTATION', a: at, b: [at[0] + 34, at[1]], widthMm: 0.35 },
        {
          kind: 'text',
          layer: 'ANNOTATION',
          at: [at[0] + 2, at[1] + 2],
          text: `${symbols[annotation.weldType ?? 'fillet']} ${annotation.weldSizeMm ?? ''}${annotation.weldLengthMm ? `×${annotation.weldLengthMm}` : ''} ${annotation.text ?? ''}`.trim(),
          sizeMm: 3.2,
        },
      );
      if (annotation.tailNote)
        primitives.push({
          kind: 'text',
          layer: 'ANNOTATION',
          at: [at[0] + 36, at[1] - 1],
          text: annotation.tailNote,
          sizeMm: 3,
        });
      break;
    }
    case 'balloon': {
      leader(at);
      primitives.push(
        { kind: 'circle', layer: 'ANNOTATION', centre: at, radiusMm: 5 },
        {
          kind: 'text',
          layer: 'ANNOTATION',
          at: [at[0], at[1] - 1.4],
          text: String(annotation.bomItem ?? '?'),
          sizeMm: 4,
          anchor: 'middle',
        },
      );
      break;
    }
    case 'leader': {
      leader(at);
      primitives.push({
        kind: 'text',
        layer: 'ANNOTATION',
        at: [at[0] + 2, at[1] - 1],
        text: substituteProperties(annotation.text ?? '', properties),
        sizeMm: 3.2,
      });
      break;
    }
    case 'note': {
      const lines = substituteProperties(annotation.text ?? '', properties).split('\n');
      lines.forEach((line, index) => {
        primitives.push({
          kind: 'text',
          layer: 'ANNOTATION',
          at: [at[0], at[1] - index * 4.5],
          text: line,
          sizeMm: 3.2,
        });
      });
      break;
    }
    case 'revision-cloud': {
      const points = annotation.cloudPoints ?? [];
      if (points.length >= 2) {
        const cloud: Vec2[] = [];
        for (let i = 0; i < points.length; i++) {
          const a = points[i];
          const b = points[(i + 1) % points.length];
          const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
          const bumps = Math.max(1, Math.round(length / 8));
          for (let bump = 0; bump < bumps; bump++) {
            const t0 = bump / bumps;
            const t1 = (bump + 0.5) / bumps;
            const mid: Vec2 = [a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1];
            const normal: Vec2 = [-(b[1] - a[1]) / (length || 1), (b[0] - a[0]) / (length || 1)];
            cloud.push([a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0]);
            cloud.push([mid[0] + normal[0] * 2, mid[1] + normal[1] * 2]);
          }
        }
        primitives.push({
          kind: 'polyline',
          layer: 'REVISION',
          points: cloud,
          closed: true,
          widthMm: 0.4,
        });
        const tagAt = points[0];
        primitives.push(
          {
            kind: 'polyline',
            layer: 'REVISION',
            points: [
              [tagAt[0], tagAt[1] + 10],
              [tagAt[0] - 4, tagAt[1] + 3],
              [tagAt[0] + 4, tagAt[1] + 3],
            ],
            closed: true,
            widthMm: 0.4,
          },
          {
            kind: 'text',
            layer: 'REVISION',
            at: [tagAt[0], tagAt[1] + 4.5],
            text: annotation.deltaTag ?? '1',
            sizeMm: 3,
            anchor: 'middle',
          },
        );
      }
      break;
    }
  }
  return primitives;
}

function renderTable(
  position: Vec2,
  title: string,
  headers: string[],
  rows: string[][],
  columnWidths: number[],
): DrawingPrimitive[] {
  const primitives: DrawingPrimitive[] = [];
  const rowHeight = 6;
  const width = columnWidths.reduce((sum, w) => sum + w, 0);
  const height = rowHeight * (rows.length + 2);
  const top = position[1];
  primitives.push(
    {
      kind: 'polyline',
      layer: 'TABLE',
      points: [
        [position[0], top - height],
        [position[0] + width, top - height],
        [position[0] + width, top],
        [position[0], top],
      ],
      closed: true,
      widthMm: 0.4,
    },
    { kind: 'text', layer: 'TABLE', at: [position[0] + 2, top - 4.2], text: title, sizeMm: 3.5 },
  );
  const allRows = [headers, ...rows];
  allRows.forEach((row, rowIndex) => {
    const y = top - rowHeight * (rowIndex + 2);
    primitives.push({
      kind: 'line',
      layer: 'TABLE',
      a: [position[0], y + rowHeight],
      b: [position[0] + width, y + rowHeight],
      widthMm: 0.2,
    });
    let x = position[0];
    row.forEach((cell, columnIndex) => {
      primitives.push({
        kind: 'text',
        layer: 'TABLE',
        at: [x + 1.5, y + 1.8],
        text: cell,
        sizeMm: 2.8,
      });
      x += columnWidths[columnIndex];
      if (columnIndex < row.length - 1)
        primitives.push({
          kind: 'line',
          layer: 'TABLE',
          a: [x, top - rowHeight],
          b: [x, top - height],
          widthMm: 0.2,
        });
    });
  });
  return primitives;
}

function renderSheetChrome(
  sheet: CadDrawingSheet,
  drawing: CadDrawing,
  properties: Record<string, string>,
): DrawingPrimitive[] {
  const { widthMm, heightMm } = drawingSheetSize(sheet);
  const primitives: DrawingPrimitive[] = [];
  const margin = sheet.preset.startsWith('A') && drawing.standard === 'ISO' ? 10 : 12.7;
  if (sheet.border !== false) {
    primitives.push({
      kind: 'polyline',
      layer: 'BORDER',
      points: [
        [margin, margin],
        [widthMm - margin, margin],
        [widthMm - margin, heightMm - margin],
        [margin, heightMm - margin],
      ],
      closed: true,
      widthMm: 0.7,
    });
    if (sheet.zones) {
      const columns = Math.max(2, Math.round(widthMm / 100));
      const rows = Math.max(2, Math.round(heightMm / 100));
      for (let i = 0; i < columns; i++) {
        const x = margin + ((widthMm - 2 * margin) * (i + 0.5)) / columns;
        primitives.push(
          {
            kind: 'text',
            layer: 'BORDER',
            at: [x, heightMm - margin / 2 - 1.5],
            text: String(i + 1),
            sizeMm: 3,
            anchor: 'middle',
          },
          {
            kind: 'text',
            layer: 'BORDER',
            at: [x, margin / 2 - 1.5],
            text: String(i + 1),
            sizeMm: 3,
            anchor: 'middle',
          },
        );
      }
      for (let i = 0; i < rows; i++) {
        const y = margin + ((heightMm - 2 * margin) * (i + 0.5)) / rows;
        const letter = String.fromCharCode(65 + rows - 1 - i);
        primitives.push(
          {
            kind: 'text',
            layer: 'BORDER',
            at: [margin / 2, y - 1.5],
            text: letter,
            sizeMm: 3,
            anchor: 'middle',
          },
          {
            kind: 'text',
            layer: 'BORDER',
            at: [widthMm - margin / 2, y - 1.5],
            text: letter,
            sizeMm: 3,
            anchor: 'middle',
          },
        );
      }
    }
  }
  if (sheet.printCalibration) {
    const y = margin + 4;
    primitives.push(
      { kind: 'line', layer: 'BORDER', a: [margin + 2, y], b: [margin + 102, y], widthMm: 0.4 },
      {
        kind: 'line',
        layer: 'BORDER',
        a: [margin + 2, y - 2],
        b: [margin + 2, y + 2],
        widthMm: 0.4,
      },
      {
        kind: 'line',
        layer: 'BORDER',
        a: [margin + 102, y - 2],
        b: [margin + 102, y + 2],
        widthMm: 0.4,
      },
      {
        kind: 'text',
        layer: 'BORDER',
        at: [margin + 52, y + 2],
        text: '100 mm print calibration',
        sizeMm: 2.5,
        anchor: 'middle',
      },
    );
  }
  const titleBlock = sheet.titleBlock;
  if (titleBlock) {
    const fields = { ...titleBlock.fields, ...(titleBlock.customFields ?? {}) };
    const entries = Object.entries(fields);
    const blockWidth = 170;
    const rowHeight = 7;
    const blockHeight = Math.max(28, entries.length * rowHeight + 7);
    const x = widthMm - margin - blockWidth;
    const y = margin;
    primitives.push({
      kind: 'polyline',
      layer: 'TITLE',
      points: [
        [x, y],
        [x + blockWidth, y],
        [x + blockWidth, y + blockHeight],
        [x, y + blockHeight],
      ],
      closed: true,
      widthMm: 0.6,
    });
    entries.forEach(([key, value], index) => {
      const rowY = y + blockHeight - (index + 1) * rowHeight;
      primitives.push(
        { kind: 'line', layer: 'TITLE', a: [x, rowY], b: [x + blockWidth, rowY], widthMm: 0.2 },
        {
          kind: 'text',
          layer: 'TITLE',
          at: [x + 2, rowY + 2],
          text: key.toUpperCase(),
          sizeMm: 2.4,
        },
        {
          kind: 'text',
          layer: 'TITLE',
          at: [x + 45, rowY + 2],
          text: substituteProperties(value, properties),
          sizeMm: 3,
        },
      );
    });
    primitives.push({
      kind: 'text',
      layer: 'TITLE',
      at: [x + 2, y + 2],
      text: `GENERAL TOLERANCE ISO 2768-${(drawing.generalTolerance ?? 'medium')[0].toUpperCase()} · ${drawing.standard} · ${sheet.preset}`,
      sizeMm: 2.4,
    });
  }
  if (sheet.revisionTable && drawing.revisions?.length) {
    primitives.push(
      ...renderTable(
        [widthMm - margin - 170, heightMm - margin],
        'REVISIONS',
        ['REV', 'DATE', 'DESCRIPTION', 'BY'],
        drawing.revisions.map((revision) => [
          revision.rev,
          revision.date,
          revision.description,
          revision.author ?? '',
        ]),
        [14, 26, 100, 30],
      ),
    );
  }
  return primitives;
}

export function generateDrawing(input: {
  design: CadDesign;
  drawing: CadDrawing;
  result: CadRecomputeResult;
  designName?: string | undefined;
}): GeneratedDrawing {
  const { design, drawing, result } = input;
  const warnings = validateDrawing(drawing);
  const modelHash = drawingModelHash(design);
  const material = findMaterial(design, design.bodyMaterialId);
  const config = design.configurations?.find((c) => c.id === design.activeConfigurationId);
  const properties: Record<string, string> = {
    name: input.designName ?? drawing.name,
    title: input.designName ?? drawing.name,
    partNumber: config?.partNumber ?? drawing.properties?.partNumber ?? '—',
    material: material?.name ?? '—',
    mass: material ? `${((result.mass.volume / 1000) * material.density).toFixed(1)} g` : '—',
    volume: `${result.mass.volume.toFixed(1)} mm³`,
    scale: drawing.views[0] ? scaleLabel(drawing.views[0].scale) : '1:1',
    standard: drawing.standard,
    date: new Date().toISOString().slice(0, 10),
    revision: drawing.revisions?.[drawing.revisions.length - 1]?.rev ?? 'A',
    ...(drawing.properties ?? {}),
  };
  const triangles = meshTriangles(result);
  const bom = drawingBomRows(design, result, drawing);
  const holes = drawingHoleRows(design);
  const bends = drawingBendRows(design);
  const context: ViewContext = { design, drawing, result, triangles, warnings, properties };
  const transforms = new Map<string, ViewTransform>();
  const viewStats: GeneratedDrawing['viewStats'] = [];

  const sheets = drawing.sheets.map((sheet) => {
    const size = drawingSheetSize(sheet);
    const primitives = renderSheetChrome(sheet, drawing, properties);
    for (const view of drawing.views.filter((v) => v.sheetId === sheet.id)) {
      const rendered = renderView(view, context);
      transforms.set(view.id, rendered.transform);
      viewStats.push({
        viewId: view.id,
        visibleEdges: rendered.visible,
        hiddenEdges: rendered.hidden,
      });
      primitives.push(...rendered.primitives);
    }
    for (const dimension of drawing.dimensions) {
      const view = drawing.views.find((v) => v.id === dimension.viewId);
      if (!view || view.sheetId !== sheet.id) continue;
      const transform = transforms.get(view.id);
      if (transform) primitives.push(...renderDimension(dimension, transform, design));
    }
    for (const annotation of drawing.annotations) {
      const view = annotation.viewId
        ? drawing.views.find((v) => v.id === annotation.viewId)
        : undefined;
      if (view && view.sheetId !== sheet.id) continue;
      if (!view && sheet.id !== drawing.sheets[0]?.id) continue;
      primitives.push(
        ...renderAnnotation(
          annotation,
          view ? (transforms.get(view.id) ?? null) : null,
          properties,
        ),
      );
    }
    if (sheet.id === drawing.sheets[0]?.id) {
      if (drawing.tables?.bom?.enabled) {
        primitives.push(
          ...renderTable(
            drawing.tables.bom.position,
            'PARTS LIST',
            ['ITEM', 'PART NUMBER', 'DESCRIPTION', 'MATERIAL', 'QTY', 'MASS'],
            bom.map((row) => [
              String(row.item),
              row.partNumber,
              `${'  '.repeat(row.level)}${row.description}`,
              row.material,
              String(row.quantity),
              row.massGrams === null ? '—' : `${row.massGrams.toFixed(1)} g`,
            ]),
            [14, 34, 52, 36, 14, 24],
          ),
        );
      }
      if (drawing.tables?.holeTable?.enabled && holes.length > 0) {
        primitives.push(
          ...renderTable(
            drawing.tables.holeTable.position,
            'HOLE TABLE',
            ['TAG', 'X', 'Y', '⌀', 'DEPTH', 'TYPE'],
            holes.map((hole) => [
              hole.tag,
              hole.xMm.toFixed(2),
              hole.yMm.toFixed(2),
              hole.diameterMm.toFixed(2),
              hole.depthMm === 'through' ? 'THRU' : hole.depthMm.toFixed(2),
              hole.type,
            ]),
            [14, 22, 22, 18, 22, 30],
          ),
        );
      }
      if (drawing.tables?.bendTable?.enabled && bends.length > 0) {
        primitives.push(
          ...renderTable(
            drawing.tables.bendTable.position,
            'BEND TABLE',
            ['BEND', 'EDGE', 'ANGLE', 'RADIUS', 'ALLOWANCE', 'DIR'],
            bends.map((bend) => [
              String(bend.bend),
              bend.edge,
              `${bend.angleDeg.toFixed(0)}°`,
              bend.radiusMm.toFixed(2),
              bend.allowanceMm.toFixed(2),
              bend.direction,
            ]),
            [16, 24, 22, 24, 30, 18],
          ),
        );
      }
    }
    return {
      sheetId: sheet.id,
      name: sheet.name,
      widthMm: size.widthMm,
      heightMm: size.heightMm,
      primitives,
    };
  });

  return {
    drawingId: drawing.id,
    name: drawing.name,
    standard: drawing.standard,
    modelHash,
    outOfDate: drawing.generatedHash !== undefined && drawing.generatedHash !== modelHash,
    sheets,
    bom,
    holes,
    bends,
    warnings,
    viewStats,
  };
}
