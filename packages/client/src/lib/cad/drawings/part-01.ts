/** Part 1 of 5 — split from ../drawings.ts; entry re-exports all parts. */
import type {
  CadDesign,
  CadDrawing,
  CadDrawingSheet,
  CadDrawingView,
  CadRecomputeResult,
} from '../../cad-types';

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
  const preset = DRAWING_SHEET_PRESETS[sheet.preset] ?? { widthMm: 420, heightMm: 297 };
  let widthMm = sheet.preset === 'custom' ? (sheet.customWidthMm ?? 420) : preset.widthMm;
  let heightMm = sheet.preset === 'custom' ? (sheet.customHeightMm ?? 297) : preset.heightMm;
  if (sheet.orientation === 'portrait' && widthMm > heightMm)
    [widthMm, heightMm] = [heightMm, widthMm];
  if (sheet.orientation === 'landscape' && heightMm > widthMm)
    [widthMm, heightMm] = [heightMm, widthMm];
  return { widthMm, heightMm };
}

export function stableStringify(value: unknown): string {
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
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const scale3 = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const length3 = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
export const normalize = (a: Vec3): Vec3 => {
  const len = length3(a) || 1;
  return [a[0] / len, a[1] / len, a[2] / len];
};

export interface ViewBasis {
  u: Vec3;
  v: Vec3;
  w: Vec3;
}

export function basisFromNormal(normal: Vec3, upHint: Vec3 = [0, 0, 1]): ViewBasis {
  const w = normalize(normal);
  const up = Math.abs(dot(w, normalize(upHint))) > 0.95 ? ([0, 1, 0] as Vec3) : upHint;
  const u = normalize(cross(up, w));
  const v = cross(w, u);
  return { u, v, w };
}

export const ORIENTATION_NORMALS: Record<string, Vec3> = {
  front: [0, -1, 0],
  back: [0, 1, 0],
  top: [0, 0, 1],
  bottom: [0, 0, -1],
  right: [1, 0, 0],
  left: [-1, 0, 0],
  isometric: [1, -1, 1],
};

export function viewBasis(view: CadDrawingView, views: CadDrawingView[]): ViewBasis {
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
  const normal = view.normal ?? ORIENTATION_NORMALS[view.orientation] ?? [0, -1, 0];
  const up: Vec3 =
    view.up ??
    (view.orientation === 'top'
      ? [0, 1, 0]
      : view.orientation === 'bottom'
        ? [0, -1, 0]
        : [0, 0, 1]);
  return basisFromNormal(normal, up);
}

export interface Triangle {
  points: [Vec3, Vec3, Vec3];
  normal: Vec3;
}

export function meshTriangles(result: CadRecomputeResult): Triangle[] {
  const { positions, indices } = result.mesh;
  const triangles: Triangle[] = [];
  const vertex = (index: number): Vec3 => [
    positions[index * 3] ?? 0,
    positions[index * 3 + 1] ?? 0,
    positions[index * 3 + 2] ?? 0,
  ];
  for (let i = 0; i + 2 < indices.length; i += 3) {
    const points: [Vec3, Vec3, Vec3] = [
      vertex(indices[i] ?? 0),
      vertex(indices[i + 1] ?? 0),
      vertex(indices[i + 2] ?? 0),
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
  const faces: Array<[number, number, number, number]> = [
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

export interface ProjectedPoint {
  xy: Vec2;
  depth: number;
  model: Vec3;
}

export const project = (point: Vec3, basis: ViewBasis): ProjectedPoint => ({
  xy: [dot(point, basis.u), dot(point, basis.v)],
  depth: dot(point, basis.w),
  model: point,
});

export interface DrawingEdge {
  a: ProjectedPoint;
  b: ProjectedPoint;
  cls: 'visible' | 'hidden' | 'tangent' | 'section' | 'centre' | 'sketch' | 'cosmetic';
}

/** Feature/silhouette/tangent edges with hidden-line classification. */
export function projectedEdges(
  triangles: Triangle[],
  basis: ViewBasis,
  warnings: string[],
): DrawingEdge[] {
  const key = (p: Vec3) => p.map((c) => Math.round(c * 1000)).join(',');
  const edgeMap = new Map<
    string,
    { a: Vec3; b: Vec3; normals: [Vec3, ...Vec3[]]; triangleIndexes: number[] }
  >();
  triangles.forEach((triangle, triangleIndex) => {
    for (let e = 0; e < 3; e++) {
      const a = triangle.points[e]!;
      const b = triangle.points[(e + 1) % 3]!;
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
      const [p0, p1, p2] = projectedTriangles[t]! as [
        ProjectedPoint,
        ProjectedPoint,
        ProjectedPoint,
      ];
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
export type Segment = { a: Vec2; b: Vec2; cls: DrawingEdge['cls'] };

export function clipSegmentToRect(segment: Segment, min: Vec2, max: Vec2): Segment | null {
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

export function clipSegmentToCircle(
  segment: Segment,
  centre: Vec2,
  radius: number,
): Segment | null {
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
