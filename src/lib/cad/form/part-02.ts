/** Part 2 of 4 — split from ../form.ts; entry re-exports all parts. */
import type {
  CadAxis,
  CadFormBody,
  CadFormDisplayMode,
  CadFormFeature,
  CadFormOperation,
  CadFormPrimitive,
  CadFormSelectionMode,
  CadFormSymmetry,
} from '../../cad-types';
import type { FormNet, FormState, FormSymmetryPlane, Vec3 } from './part-01';
import {
  add,
  applyEdit,
  centroid,
  clampInt,
  cross,
  dot,
  edgeFaceCounts,
  edgeKey,
  FORM_DISPLAY_MODES,
  FORM_PRIMITIVES,
  FORM_SELECTION_MODES,
  FORM_SYMMETRY_PLANES,
  finite,
  formPrimitiveNet,
  length,
  mirrorPoint,
  rotate,
  scale,
  splitFaceAtEdge,
  sub,
  subdivideFormNet,
  subdivideSelected,
  vec,
  weldVertices,
} from './part-01';
import type { validateForm } from './part-04';

export function boundaryLoop(net: FormNet): number[] {
  const counts = edgeFaceCounts(net);
  const next = new Map<number, number>();
  for (const face of net.faces) {
    for (let i = 0; i < face.length; i++) {
      const a = face[i] as number;
      const b = face[(i + 1) % face.length] as number;
      if (counts.get(edgeKey(a, b)) === 1) next.set(a, b);
    }
  }
  const start = next.keys().next().value as number | undefined;
  if (start === undefined) return [];
  const loop = [start];
  let current = next.get(start);
  while (current !== undefined && current !== start && loop.length <= next.size + 1) {
    loop.push(current);
    current = next.get(current);
  }
  return loop;
}

/** Replay form operations in order (edit-form session). */
export function applyFormOperations(
  input: FormNet,
  operations: CadFormOperation[],
): { net: FormNet; state: FormState; warnings: string[] } {
  let net: FormNet = {
    vertices: input.vertices.map((p) => [...p] as Vec3),
    faces: input.faces.map((f) => [...f]),
    creases: [...input.creases],
  };
  const state: FormState = { symmetry: null, thicken: null, convert: null };
  const warnings: string[] = [];
  for (const op of operations ?? []) {
    switch (op?.op) {
      case 'edit':
        applyEdit(net, op, state, warnings);
        break;
      case 'insertEdge': {
        const [a, b] = op.edge ?? [];
        if (a === undefined || b === undefined || !net.vertices[a] || !net.vertices[b]) {
          warnings.push('insertEdge needs two valid vertices');
          break;
        }
        const mid = net.vertices.length;
        net.vertices.push(scale(add(net.vertices[a] as Vec3, net.vertices[b] as Vec3), 0.5));
        splitFaceAtEdge(net, a, b, mid);
        break;
      }
      case 'insertPoint': {
        const face = net.faces[op.face];
        if (!face) {
          warnings.push('insertPoint needs a valid face');
          break;
        }
        const u = Math.max(0, Math.min(1, finite(op.u, 0.5)));
        const v = Math.max(0, Math.min(1, finite(op.v, 0.5)));
        const corners = face.map((i) => net.vertices[i] as Vec3);
        const point =
          corners.length === 4
            ? add(
                add(
                  scale(corners[0] as Vec3, (1 - u) * (1 - v)),
                  scale(corners[1] as Vec3, u * (1 - v)),
                ),
                add(scale(corners[2] as Vec3, u * v), scale(corners[3] as Vec3, (1 - u) * v)),
              )
            : centroid(corners);
        const id = net.vertices.length;
        net.vertices.push(point);
        net.faces.splice(
          op.face,
          1,
          ...face.map((vertex, i) => [vertex, face[(i + 1) % face.length] as number, id]),
        );
        break;
      }
      case 'subdivide':
        net =
          op.faces && op.faces.length > 0
            ? subdivideSelected(net, op.faces)
            : subdivideFormNet(net);
        break;
      case 'bridge': {
        const a = (op.a ?? []).filter((i) => net.vertices[i]);
        const b = (op.b ?? []).filter((i) => net.vertices[i]);
        if (a.length < 2 || a.length !== b.length) {
          warnings.push('bridge needs two equal-length vertex loops');
          break;
        }
        for (let i = 0; i < a.length; i++) {
          const next = (i + 1) % a.length;
          net.faces.push([a[i] as number, a[next] as number, b[next] as number, b[i] as number]);
        }
        break;
      }
      case 'fillHole': {
        const loop = op.loop && op.loop.length >= 3 ? op.loop : boundaryLoop(net);
        if (loop.length < 3) {
          warnings.push('fillHole found no boundary loop');
          break;
        }
        const centre = net.vertices.length;
        net.vertices.push(centroid(loop.map((i) => net.vertices[i] as Vec3)));
        for (let i = 0; i < loop.length; i++) {
          net.faces.push([loop[(i + 1) % loop.length] as number, loop[i] as number, centre]);
        }
        break;
      }
      case 'crease': {
        const creases = new Set(net.creases);
        for (const [a, b] of op.edges ?? []) {
          if (op.creased === false) creases.delete(edgeKey(a, b));
          else creases.add(edgeKey(a, b));
        }
        net.creases = [...creases];
        break;
      }
      case 'weld':
        weldVertices(net, [op.vertices ?? []]);
        break;
      case 'mergeEdges': {
        const [a0, a1] = op.a ?? [];
        const [b0, b1] = op.b ?? [];
        if ([a0, a1, b0, b1].some((i) => i === undefined || !net.vertices[i])) {
          warnings.push('mergeEdges needs two valid edges');
          break;
        }
        const direct =
          length(sub(net.vertices[a0 as number] as Vec3, net.vertices[b0 as number] as Vec3)) +
          length(sub(net.vertices[a1 as number] as Vec3, net.vertices[b1 as number] as Vec3));
        const crossed =
          length(sub(net.vertices[a0 as number] as Vec3, net.vertices[b1 as number] as Vec3)) +
          length(sub(net.vertices[a1 as number] as Vec3, net.vertices[b0 as number] as Vec3));
        weldVertices(
          net,
          direct <= crossed
            ? [
                [a0 as number, b0 as number],
                [a1 as number, b1 as number],
              ]
            : [
                [a0 as number, b1 as number],
                [a1 as number, b0 as number],
              ],
        );
        break;
      }
      case 'symmetry': {
        if (op.clear) {
          state.symmetry = null;
          break;
        }
        const plane = FORM_SYMMETRY_PLANES.includes(op.plane as FormSymmetryPlane)
          ? (op.plane as FormSymmetryPlane)
          : 'YZ';
        state.symmetry = { plane, offset: finite(op.offset, 0) };
        // Snap counterpart pairs onto exact mirror positions.
        const snapshot = net.vertices.map((p) => [...p] as Vec3);
        net.vertices = snapshot.map((p) => {
          const mirrored = mirrorPoint(p, state.symmetry as NonNullable<FormState['symmetry']>);
          let best = Number.POSITIVE_INFINITY;
          for (const q of snapshot) best = Math.min(best, length(sub(q, mirrored)));
          return best < 1e-6 ? p : scale(add(p, mirrored), 0.5);
        });
        break;
      }
      case 'circularSymmetry': {
        const count = clampInt(op.count, 2, 2, 64);
        const axis: CadAxis = op.axis === 'x' || op.axis === 'y' ? op.axis : 'z';
        const pivot = centroid(net.vertices);
        const baseVertices = net.vertices.length;
        const baseFaces = net.faces.map((f) => [...f]);
        for (let copy = 1; copy < count; copy++) {
          const angle = (360 / count) * copy;
          for (const p of net.vertices.slice(0, baseVertices)) {
            net.vertices.push(rotate(p, axis, angle, pivot));
          }
          for (const face of baseFaces) {
            net.faces.push(face.map((i) => i + copy * baseVertices));
          }
        }
        break;
      }
      case 'thicken': {
        const thickness = finite(op.thickness, 0);
        if (thickness <= 0) warnings.push('thicken needs a positive wall thickness');
        state.thicken = {
          thickness: Math.max(0, thickness),
          direction:
            op.direction === 'inside' || op.direction === 'both' ? op.direction : 'outside',
        };
        break;
      }
      case 'pull': {
        const reference = (op.referencePoints ?? []).map((p) => vec(p, [0, 0, 0]));
        if (reference.length === 0) {
          warnings.push('pull needs reference points');
          break;
        }
        const strength = Math.max(0, Math.min(1, finite(op.strength, 1)));
        net.vertices = net.vertices.map((p) => {
          let nearest = reference[0] as Vec3;
          let best = Number.POSITIVE_INFINITY;
          for (const q of reference) {
            const d = length(sub(q, p));
            if (d < best) {
              best = d;
              nearest = q;
            }
          }
          return add(p, scale(sub(nearest, p), strength));
        });
        break;
      }
      case 'convert':
        state.convert = op.target === 'surface' ? 'surface' : 'solid';
        break;
      default:
        warnings.push(`unknown form operation: ${String((op as { op?: unknown })?.op)}`);
    }
  }
  return { net, state, warnings };
}

export function triangulate(net: FormNet): Array<[Vec3, Vec3, Vec3]> {
  const triangles: Array<[Vec3, Vec3, Vec3]> = [];
  for (const face of net.faces) {
    for (let i = 1; i + 1 < face.length; i++) {
      triangles.push([
        net.vertices[face[0] as number] as Vec3,
        net.vertices[face[i] as number] as Vec3,
        net.vertices[face[i + 1] as number] as Vec3,
      ]);
    }
  }
  return triangles;
}

export function segmentHitsTriangle(p: Vec3, q: Vec3, tri: [Vec3, Vec3, Vec3]): boolean {
  const [a, b, c] = tri;
  const e1 = sub(b, a);
  const e2 = sub(c, a);
  const direction = sub(q, p);
  const h = cross(direction, e2);
  const det = dot(e1, h);
  if (Math.abs(det) < 1e-12) return false;
  const inv = 1 / det;
  const s = sub(p, a);
  const u = inv * dot(s, h);
  if (u < 1e-9 || u > 1 - 1e-9) return false;
  const r = cross(s, e1);
  const v = inv * dot(direction, r);
  if (v < 1e-9 || u + v > 1 - 1e-9) return false;
  const t = inv * dot(e2, r);
  return t > 1e-9 && t < 1 - 1e-9;
}

export interface FormAnalysis {
  vertexCount: number;
  faceCount: number;
  edgeCount: number;
  closed: boolean;
  boundaryEdgeCount: number;
  starPoints: number[];
  tJunctions: Array<{ vertex: number; edge: [number, number] }>;
  selfIntersections: Array<[number, number]>;
  area: number;
  volume: number;
  bbox: { min: Vec3; max: Vec3 };
  creaseCount: number;
  warnings: string[];
}

/** Topology + geometry analysis; star/T-junction/self-intersection. */
export function analyzeForm(net: FormNet): FormAnalysis {
  const warnings: string[] = [];
  const counts = edgeFaceCounts(net);
  const boundaryEdgeCount = [...counts.values()].filter((c) => c !== 2).length;
  const valence = new Map<number, number>();
  for (const key of counts.keys()) {
    const [a, b] = key.split('-').map(Number) as [number, number];
    valence.set(a, (valence.get(a) ?? 0) + 1);
    valence.set(b, (valence.get(b) ?? 0) + 1);
  }
  const boundaryVertices = new Set<number>();
  for (const [key, count] of counts) {
    if (count !== 2) for (const part of key.split('-')) boundaryVertices.add(Number(part));
  }
  const starPoints = [...valence.entries()]
    .filter(([vertex, degree]) => degree !== 4 && !boundaryVertices.has(vertex))
    .map(([vertex]) => vertex)
    .sort((a, b) => a - b);
  const tJunctions: FormAnalysis['tJunctions'] = [];
  for (const key of counts.keys()) {
    const [a, b] = key.split('-').map(Number) as [number, number];
    const pa = net.vertices[a] as Vec3;
    const pb = net.vertices[b] as Vec3;
    const edge = sub(pb, pa);
    const edgeLength2 = dot(edge, edge);
    if (edgeLength2 === 0) continue;
    net.vertices.forEach((p, vertex) => {
      if (vertex === a || vertex === b) return;
      const t = dot(sub(p, pa), edge) / edgeLength2;
      if (t <= 1e-9 || t >= 1 - 1e-9) return;
      const projected = add(pa, scale(edge, t));
      if (length(sub(p, projected)) < 1e-7) tJunctions.push({ vertex, edge: [a, b] });
    });
  }
  const triangles = triangulate(net);
  const triangleIds: Array<[number, number, number]> = [];
  for (const face of net.faces) {
    for (let i = 1; i + 1 < face.length; i++) {
      triangleIds.push([face[0] as number, face[i] as number, face[i + 1] as number]);
    }
  }
  const selfIntersections: Array<[number, number]> = [];
  const cap = 400;
  if (triangles.length > cap) {
    warnings.push(`self-intersection check bounded to first ${cap} triangles`);
  }
  const checked = triangles.slice(0, cap);
  const bounds = checked.map((tri) => ({
    min: [0, 1, 2].map((axis) => Math.min(...tri.map((p) => p[axis] as number))),
    max: [0, 1, 2].map((axis) => Math.max(...tri.map((p) => p[axis] as number))),
  }));
  for (let i = 0; i < checked.length; i++) {
    for (let j = i + 1; j < checked.length; j++) {
      const a = checked[i] as [Vec3, Vec3, Vec3];
      const b = checked[j] as [Vec3, Vec3, Vec3];
      const idsA = triangleIds[i] as [number, number, number];
      const idsB = triangleIds[j] as [number, number, number];
      if (idsA.some((id) => idsB.includes(id))) continue;
      const boundA = bounds[i] as { min: number[]; max: number[] };
      const boundB = bounds[j] as { min: number[]; max: number[] };
      if (
        [0, 1, 2].some(
          (axis) =>
            (boundA.max[axis] as number) < (boundB.min[axis] as number) ||
            (boundB.max[axis] as number) < (boundA.min[axis] as number),
        )
      )
        continue;
      const hits =
        a.some((p, k) => segmentHitsTriangle(p, a[(k + 1) % 3] as Vec3, b)) ||
        b.some((p, k) => segmentHitsTriangle(p, b[(k + 1) % 3] as Vec3, a));
      if (hits) selfIntersections.push([i, j]);
    }
  }
  let area = 0;
  let volume = 0;
  for (const [a, b, c] of triangles) {
    area += length(cross(sub(b, a), sub(c, a))) / 2;
    volume += dot(a, cross(b, c)) / 6;
  }
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const p of net.vertices) {
    for (let axis = 0; axis < 3; axis++) {
      min[axis] = Math.min(min[axis] as number, p[axis] as number);
      max[axis] = Math.max(max[axis] as number, p[axis] as number);
    }
  }
  if (selfIntersections.length > 0) {
    warnings.push(`form self-intersects in ${selfIntersections.length} triangle pair(s)`);
  }
  return {
    vertexCount: net.vertices.length,
    faceCount: net.faces.length,
    edgeCount: counts.size,
    closed: net.faces.length > 0 && boundaryEdgeCount === 0,
    boundaryEdgeCount,
    starPoints,
    tJunctions,
    selfIntersections,
    area,
    volume: Math.abs(volume),
    bbox: { min, max },
    creaseCount: net.creases.length,
    warnings,
  };
}

/** Smooth display / interpolated surface through the control points. */
export function interpolateFormNet(net: FormNet, levels = 1): FormNet {
  let current = net;
  const count = clampInt(levels, 1, 0, 3);
  for (let i = 0; i < count; i++) current = subdivideFormNet(current);
  return current;
}

export interface ResolvedForm {
  primitive: CadFormPrimitive;
  displayMode: CadFormDisplayMode;
  selectionMode: CadFormSelectionMode;
  net: FormNet;
  smooth: { vertexCount: number; faceCount: number };
  analysis: FormAnalysis;
  state: FormState;
  warnings: string[];
  /** Body-model resolution (present for body features; derived otherwise). */
  body: CadFormBody;
  finish: 'solid' | 'surface';
  thickenMm: number;
  subdivision: number;
  symmetry: CadFormSymmetry | null;
  validation: ReturnType<typeof validateForm>;
}

/** Resolve a form feature: primitive net + operation replay + analysis. */
export function resolveFormNet(
  feature: Partial<CadFormFeature>,
): Omit<ResolvedForm, 'body' | 'finish' | 'thickenMm' | 'subdivision' | 'symmetry' | 'validation'> {
  const warnings: string[] = [];
  const primitive = FORM_PRIMITIVES.includes(feature.primitive as CadFormPrimitive)
    ? (feature.primitive as CadFormPrimitive)
    : 'box';
  if (feature.primitive !== undefined && primitive !== feature.primitive) {
    warnings.push(`unknown form primitive: ${String(feature.primitive)}`);
  }
  const base = formPrimitiveNet(
    primitive,
    vec(feature.size, [40, 40, 40]),
    feature.segments,
    feature.origin,
  );
  const { net, state, warnings: opWarnings } = applyFormOperations(base, feature.operations ?? []);
  const analysis = analyzeForm(net);
  const smooth = interpolateFormNet(net, 1);
  return {
    primitive,
    displayMode: FORM_DISPLAY_MODES.includes(feature.displayMode as CadFormDisplayMode)
      ? (feature.displayMode as CadFormDisplayMode)
      : 'smoothBox',
    selectionMode: FORM_SELECTION_MODES.includes(feature.selectionMode as CadFormSelectionMode)
      ? (feature.selectionMode as CadFormSelectionMode)
      : 'vertex',
    net,
    smooth: { vertexCount: smooth.vertices.length, faceCount: smooth.faces.length },
    analysis,
    state,
    warnings: [...warnings, ...opWarnings, ...analysis.warnings],
  };
}

// --- Body model (CadFormBody) ------------------------------------------------

export function normalizeFormBody(input: unknown): { body: CadFormBody; warnings: string[] } {
  const warnings: string[] = [];
  const raw = (input ?? {}) as Record<string, unknown>;
  const vertices: Vec3[] = [];
  if (Array.isArray(raw.vertices)) {
    for (const v of raw.vertices.slice(0, 20000)) {
      if (Array.isArray(v) && v.length === 3 && v.every((c) => Number.isFinite(c))) {
        vertices.push([v[0] as number, v[1] as number, v[2] as number]);
      }
    }
  }
  const faces: number[][] = [];
  if (Array.isArray(raw.faces)) {
    for (const face of raw.faces.slice(0, 20000)) {
      if (!Array.isArray(face)) continue;
      const indices = face.filter(
        (i): i is number =>
          Number.isInteger(i) && (i as number) >= 0 && (i as number) < vertices.length,
      );
      if (indices.length >= 3 && new Set(indices).size === indices.length) faces.push(indices);
    }
  }
  if (!vertices.length || !faces.length) warnings.push('form body needs vertices and faces');
  const creases: Array<[number, number]> = [];
  if (Array.isArray(raw.creases)) {
    for (const pair of raw.creases.slice(0, 20000)) {
      if (
        Array.isArray(pair) &&
        pair.length === 2 &&
        pair.every(
          (i) => Number.isInteger(i) && (i as number) >= 0 && (i as number) < vertices.length,
        )
      ) {
        creases.push([pair[0] as number, pair[1] as number]);
      }
    }
  }
  let symmetry: CadFormSymmetry | null = null;
  const rawSymmetry = raw.symmetry as Record<string, unknown> | null | undefined;
  if (rawSymmetry?.kind === 'mirror' && ['XY', 'XZ', 'YZ'].includes(rawSymmetry.plane as string)) {
    symmetry = { kind: 'mirror', plane: rawSymmetry.plane as 'XY' | 'XZ' | 'YZ' };
  } else if (
    rawSymmetry?.kind === 'circular' &&
    ['x', 'y', 'z'].includes(rawSymmetry.axis as string)
  ) {
    symmetry = {
      kind: 'circular',
      axis: rawSymmetry.axis as CadAxis,
      count: clampInt(rawSymmetry.count, 4, 2, 64),
    };
  }
  const displayMode = FORM_DISPLAY_MODES.includes(raw.displayMode as CadFormDisplayMode)
    ? (raw.displayMode as CadFormDisplayMode)
    : 'smoothBox';
  return { body: { vertices, faces, creases, symmetry, displayMode }, warnings };
}

export const cloneBody = (body: CadFormBody): CadFormBody =>
  normalizeFormBody(JSON.parse(JSON.stringify(body))).body;

/** Weld coincident vertices (primitive construction + symmetry bake). */
export function weldCoincident(body: CadFormBody, epsilon = 1e-6): CadFormBody {
  const vertices: Vec3[] = [];
  const remap = new Map<number, number>();
  body.vertices.forEach((vertex, index) => {
    const found = vertices.findIndex((v) => length(sub(v, vertex)) <= epsilon);
    if (found >= 0) remap.set(index, found);
    else {
      remap.set(index, vertices.length);
      vertices.push(vertex);
    }
  });
  const faces = body.faces
    .map((face) => [...new Set(face.map((i) => remap.get(i) as number))])
    .filter((face) => face.length >= 3);
  const creases = (body.creases ?? [])
    .map(([a, b]): [number, number] => [remap.get(a) as number, remap.get(b) as number])
    .filter(([a, b]) => a !== b);
  return { ...body, vertices, faces, creases };
}

export function gridBody(
  rows: number,
  cols: number,
  point: (row: number, col: number) => Vec3,
  wrapCols = false,
  wrapRows = false,
): CadFormBody {
  const vertices: Vec3[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) vertices.push(point(r, c));
  const faces: number[][] = [];
  const rowCount = wrapRows ? rows : rows - 1;
  const colCount = wrapCols ? cols : cols - 1;
  for (let r = 0; r < rowCount; r++) {
    for (let c = 0; c < colCount; c++) {
      const r2 = (r + 1) % rows;
      const c2 = (c + 1) % cols;
      faces.push([r * cols + c, r * cols + c2, r2 * cols + c2, r2 * cols + c]);
    }
  }
  return weldCoincident({ vertices, faces, creases: [], symmetry: null, displayMode: 'smoothBox' });
}
