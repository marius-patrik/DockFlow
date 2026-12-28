/**
 * Form / T-spline sculpting engine (Fusion parity §6, slice 33;
 * contract .agents/notes/plans/cad-form-sculpting.md). Pure
 * control-net generation, operation replay, Catmull-Clark smooth
 * surface and analysis shared by the panel, the cad.form.*
 * procedures (auto-MCP) and tests; the OCCT kernel re-derives the
 * body from the same feature fields. Units mm/degrees.
 * Junk-tolerant: warnings, never throws.
 */

import type {
  CadAxis,
  CadFormConvertTarget,
  CadFormDisplayMode,
  CadFormFeature,
  CadFormOperation,
  CadFormPrimitive,
  CadFormSelectionMode,
} from '../cad-types';

export type {
  CadFormConvertTarget,
  CadFormDisplayMode,
  CadFormOperation,
  CadFormPrimitive,
  CadFormSelectionMode,
};
export type Vec3 = [number, number, number];

export const FORM_PRIMITIVES: CadFormPrimitive[] = [
  'box',
  'cylinder',
  'sphere',
  'torus',
  'quadball',
  'plane',
  'pipe',
];
export const FORM_DISPLAY_MODES: CadFormDisplayMode[] = ['smooth', 'box', 'smoothBox'];
export const FORM_SELECTION_MODES: CadFormSelectionMode[] = ['face', 'edge', 'vertex'];
export const FORM_CONVERT_TARGETS: CadFormConvertTarget[] = ['solid', 'surface'];
export const FORM_SYMMETRY_PLANES = ['XY', 'XZ', 'YZ'] as const;
export type FormSymmetryPlane = (typeof FORM_SYMMETRY_PLANES)[number];

export function formCatalogue() {
  return {
    primitives: FORM_PRIMITIVES,
    displayModes: FORM_DISPLAY_MODES,
    selectionModes: FORM_SELECTION_MODES,
    convertTargets: FORM_CONVERT_TARGETS,
    symmetryPlanes: [...FORM_SYMMETRY_PLANES],
    operations: [
      'edit',
      'insertEdge',
      'insertPoint',
      'subdivide',
      'bridge',
      'fillHole',
      'crease',
      'weld',
      'mergeEdges',
      'symmetry',
      'circularSymmetry',
      'thicken',
      'pull',
      'convert',
    ],
    maxSegments: 64,
  };
}

export interface FormNet {
  vertices: Vec3[];
  faces: number[][];
  /** Creased edges as sorted "a-b" vertex-index keys. */
  creases: string[];
}

export interface FormState {
  symmetry: { plane: FormSymmetryPlane; offset: number } | null;
  thicken: { thickness: number; direction: 'inside' | 'outside' | 'both' } | null;
  convert: CadFormConvertTarget | null;
}

const finite = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;
const clampInt = (value: unknown, fallback: number, lo: number, hi: number): number =>
  Math.max(lo, Math.min(hi, Math.round(finite(value, fallback))));
const vec = (value: unknown, fallback: Vec3): Vec3 =>
  Array.isArray(value) && value.length === 3
    ? [finite(value[0], fallback[0]), finite(value[1], fallback[1]), finite(value[2], fallback[2])]
    : [...fallback];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const length = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]);
const centroid = (points: Vec3[]): Vec3 =>
  points.length === 0
    ? [0, 0, 0]
    : scale(
        points.reduce<Vec3>((acc, p) => add(acc, p), [0, 0, 0]),
        1 / points.length,
      );
export const edgeKey = (a: number, b: number): string => (a < b ? `${a}-${b}` : `${b}-${a}`);

function rotate(point: Vec3, axis: CadAxis, angleDeg: number, pivot: Vec3): Vec3 {
  const t = (angleDeg * Math.PI) / 180;
  const c = Math.cos(t);
  const s = Math.sin(t);
  const [x, y, z] = sub(point, pivot);
  const rotated: Vec3 =
    axis === 'x'
      ? [x, y * c - z * s, y * s + z * c]
      : axis === 'y'
        ? [x * c + z * s, y, -x * s + z * c]
        : [x * c - y * s, x * s + y * c, z];
  return add(rotated, pivot);
}

/** Vertex-deduping net builder (shared corners stay shared). */
class NetBuilder {
  vertices: Vec3[] = [];
  faces: number[][] = [];
  private index = new Map<string, number>();
  vertex(p: Vec3): number {
    const key = p.map((v) => Math.round(v * 1e6)).join(',');
    const existing = this.index.get(key);
    if (existing !== undefined) return existing;
    const id = this.vertices.length;
    this.vertices.push(p);
    this.index.set(key, id);
    return id;
  }
  face(points: Vec3[]): void {
    const ids = points.map((p) => this.vertex(p));
    if (new Set(ids).size >= 3) this.faces.push(ids);
  }
  grid(rows: Vec3[][], wrapU = false, wrapV = false, flip = false): void {
    const nv = rows.length;
    const nu = rows[0]?.length ?? 0;
    const rowCount = wrapV ? nv : nv - 1;
    const colCount = wrapU ? nu : nu - 1;
    for (let j = 0; j < rowCount; j++) {
      for (let i = 0; i < colCount; i++) {
        const a = rows[j]?.[i];
        const b = rows[j]?.[(i + 1) % nu];
        const c = rows[(j + 1) % nv]?.[(i + 1) % nu];
        const d = rows[(j + 1) % nv]?.[i];
        if (a && b && c && d) this.face(flip ? [a, d, c, b] : [a, b, c, d]);
      }
    }
  }
  net(): FormNet {
    return { vertices: this.vertices, faces: this.faces, creases: [] };
  }
}

/**
 * Control net for a form primitive. `size` semantics: box/plane
 * extents; cylinder/pipe [diameter, -, height]; sphere/quadball
 * diameters; torus [major diameter, minor diameter, -].
 */
export function formPrimitiveNet(
  primitive: CadFormPrimitive,
  sizeInput: Vec3,
  segmentsInput?: [number, number],
  originInput?: Vec3,
): FormNet {
  const size = vec(sizeInput, [40, 40, 40]).map((v) => Math.max(0.1, Math.abs(v))) as Vec3;
  const origin = vec(originInput, [0, 0, 0]);
  const u = clampInt(segmentsInput?.[0], 4, 1, 64);
  const v = clampInt(segmentsInput?.[1], 4, 1, 64);
  const b = new NetBuilder();
  const at = (p: Vec3): Vec3 => add(p, origin);
  if (primitive === 'plane') {
    const rows: Vec3[][] = [];
    for (let j = 0; j <= v; j++) {
      const row: Vec3[] = [];
      for (let i = 0; i <= u; i++) {
        row.push(at([(i / u - 0.5) * size[0], (j / v - 0.5) * size[1], 0]));
      }
      rows.push(row);
    }
    b.grid(rows);
  } else if (primitive === 'box' || primitive === 'quadball') {
    // Six subdivided faces of a cube; quadball projects to a sphere.
    const half: Vec3 = [size[0] / 2, size[1] / 2, size[2] / 2];
    // Shared edges must match: one density for every box face.
    const n = Math.max(u, v);
    const project = (p: Vec3): Vec3 => {
      if (primitive === 'box') return at(p);
      const d = length([p[0] / half[0], p[1] / half[1], p[2] / half[2]]) || 1;
      return at([p[0] / d, p[1] / d, p[2] / d]);
    };
    const facesDef: Array<{ fixed: number; sign: 1 | -1 }> = [
      { fixed: 2, sign: 1 },
      { fixed: 2, sign: -1 },
      { fixed: 1, sign: 1 },
      { fixed: 1, sign: -1 },
      { fixed: 0, sign: 1 },
      { fixed: 0, sign: -1 },
    ];
    for (const { fixed, sign } of facesDef) {
      const others = [0, 1, 2].filter((axis) => axis !== fixed);
      const rows: Vec3[][] = [];
      for (let j = 0; j <= n; j++) {
        const row: Vec3[] = [];
        for (let i = 0; i <= n; i++) {
          const p: Vec3 = [0, 0, 0];
          p[fixed] = sign * half[fixed];
          p[others[0] as number] = (i / n - 0.5) * 2 * half[others[0] as number];
          p[others[1] as number] = (j / n - 0.5) * 2 * half[others[1] as number];
          row.push(project(p));
        }
        rows.push(row);
      }
      // Wind faces outward: flip when (fixed axis, sign) pair inverts.
      b.grid(rows, false, false, (fixed === 1) === sign > 0);
    }
  } else if (primitive === 'cylinder' || primitive === 'pipe') {
    const r = size[0] / 2;
    const rows: Vec3[][] = [];
    for (let j = 0; j <= v; j++) {
      const row: Vec3[] = [];
      for (let i = 0; i < u; i++) {
        const t = (i / u) * Math.PI * 2;
        row.push(at([r * Math.cos(t), r * Math.sin(t), (j / v - 0.5) * size[2]]));
      }
      rows.push(row);
    }
    b.grid(rows, true);
    if (primitive === 'cylinder') {
      const bottom = rows[0] ?? [];
      const top = rows[v] ?? [];
      const cb = at([0, 0, -size[2] / 2]);
      const ct = at([0, 0, size[2] / 2]);
      for (let i = 0; i < u; i++) {
        const next = (i + 1) % u;
        if (bottom[i] && bottom[next]) b.face([cb, bottom[next], bottom[i]]);
        if (top[i] && top[next]) b.face([ct, top[i], top[next]]);
      }
    }
  } else if (primitive === 'sphere') {
    const radii: Vec3 = [size[0] / 2, size[1] / 2, size[2] / 2];
    const rows: Vec3[][] = [];
    for (let j = 1; j < v; j++) {
      const phi = (j / v) * Math.PI;
      const row: Vec3[] = [];
      for (let i = 0; i < u; i++) {
        const t = (i / u) * Math.PI * 2;
        row.push(
          at([
            radii[0] * Math.sin(phi) * Math.cos(t),
            radii[1] * Math.sin(phi) * Math.sin(t),
            radii[2] * Math.cos(phi),
          ]),
        );
      }
      rows.push(row);
    }
    b.grid(rows, true, false, true);
    const topPole = at([0, 0, radii[2]]);
    const bottomPole = at([0, 0, -radii[2]]);
    const first = rows[0] ?? [];
    const last = rows[rows.length - 1] ?? [];
    for (let i = 0; i < u; i++) {
      const next = (i + 1) % u;
      if (first[i] && first[next]) b.face([topPole, first[i], first[next]]);
      if (last[i] && last[next]) b.face([bottomPole, last[next], last[i]]);
    }
  } else {
    // torus
    const major = size[0] / 2;
    const minor = Math.max(0.05, size[1] / 2);
    const rows: Vec3[][] = [];
    for (let j = 0; j < v; j++) {
      const phi = (j / v) * Math.PI * 2;
      const row: Vec3[] = [];
      for (let i = 0; i < u; i++) {
        const t = (i / u) * Math.PI * 2;
        const ring = major + minor * Math.cos(phi);
        row.push(at([ring * Math.cos(t), ring * Math.sin(t), minor * Math.sin(phi)]));
      }
      rows.push(row);
    }
    b.grid(rows, true, true);
  }
  return b.net();
}

/** Grid net seeded from a planar rectangle (B-rep face → form). */
export function formNetFromRect(min: Vec3, max: Vec3, segmentsInput?: [number, number]): FormNet {
  const u = clampInt(segmentsInput?.[0], 4, 1, 64);
  const v = clampInt(segmentsInput?.[1], 4, 1, 64);
  const b = new NetBuilder();
  const rows: Vec3[][] = [];
  for (let j = 0; j <= v; j++) {
    const row: Vec3[] = [];
    for (let i = 0; i <= u; i++) {
      row.push([
        min[0] + ((max[0] - min[0]) * i) / u,
        min[1] + ((max[1] - min[1]) * j) / v,
        min[2] + ((max[2] - min[2]) * (i + j)) / (u + v),
      ]);
    }
    rows.push(row);
  }
  b.grid(rows);
  return b.net();
}

function edgeFaceCounts(net: FormNet): Map<string, number> {
  const counts = new Map<string, number>();
  for (const face of net.faces) {
    for (let i = 0; i < face.length; i++) {
      const key = edgeKey(face[i] as number, face[(i + 1) % face.length] as number);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  return counts;
}

function selectionVertices(
  net: FormNet,
  selection: number[],
  mode: CadFormSelectionMode,
): number[] {
  const out = new Set<number>();
  for (const index of selection) {
    if (!Number.isInteger(index) || index < 0) continue;
    if (mode === 'vertex') {
      if (index < net.vertices.length) out.add(index);
    } else if (mode === 'face') {
      for (const vertex of net.faces[index] ?? []) out.add(vertex);
    } else {
      // Edge selection indexes the sorted unique edge list.
      const edges = [...edgeFaceCounts(net).keys()].sort();
      const key = edges[index];
      if (key) for (const part of key.split('-')) out.add(Number(part));
    }
  }
  return [...out];
}

const PLANE_AXIS: Record<FormSymmetryPlane, number> = { XY: 2, XZ: 1, YZ: 0 };

function mirrorPoint(p: Vec3, symmetry: NonNullable<FormState['symmetry']>): Vec3 {
  const axis = PLANE_AXIS[symmetry.plane];
  const out: Vec3 = [...p];
  out[axis] = 2 * symmetry.offset - (out[axis] as number);
  return out;
}

function applyEdit(
  net: FormNet,
  op: Extract<CadFormOperation, { op: 'edit' }>,
  state: FormState,
  warnings: string[],
): void {
  const mode = FORM_SELECTION_MODES.includes(op.selectionMode as CadFormSelectionMode)
    ? (op.selectionMode as CadFormSelectionMode)
    : 'vertex';
  const selected = selectionVertices(net, op.selection ?? [], mode);
  if (selected.length === 0) {
    warnings.push('edit operation has an empty selection');
    return;
  }
  const pivot = centroid(selected.map((i) => net.vertices[i] as Vec3));
  const translation = vec(op.translation, [0, 0, 0]);
  const scaleFactors = vec(op.scale, [1, 1, 1]);
  const axis: CadAxis = op.rotationAxis === 'x' || op.rotationAxis === 'y' ? op.rotationAxis : 'z';
  const angle = finite(op.rotationAngle, 0);
  const falloff = Math.max(0, finite(op.falloffRadius, 0));
  const transform = (p: Vec3): Vec3 => {
    const scaled: Vec3 = [
      pivot[0] + (p[0] - pivot[0]) * scaleFactors[0],
      pivot[1] + (p[1] - pivot[1]) * scaleFactors[1],
      pivot[2] + (p[2] - pivot[2]) * scaleFactors[2],
    ];
    return add(rotate(scaled, axis, angle, pivot), translation);
  };
  const selectedSet = new Set(selected);
  const moved = new Map<number, Vec3>();
  net.vertices.forEach((p, i) => {
    let weight = selectedSet.has(i) ? 1 : 0;
    if (weight === 0 && falloff > 0) {
      const nearest = Math.min(...selected.map((s) => length(sub(p, net.vertices[s] as Vec3))));
      if (nearest < falloff) {
        const t = 1 - nearest / falloff;
        weight = t * t * (3 - 2 * t); // smoothstep soft modification
      }
    }
    if (weight > 0) moved.set(i, add(p, scale(sub(transform(p), p), weight)));
  });
  for (const [i, p] of moved) net.vertices[i] = p;
  if (state.symmetry) {
    // Mirror the displacement onto counterpart vertices.
    for (const [i, p] of moved) {
      const target = mirrorPoint(p, state.symmetry);
      let best = -1;
      let bestDistance = Number.POSITIVE_INFINITY;
      net.vertices.forEach((q, j) => {
        if (j === i || moved.has(j)) return;
        const d = length(sub(q, target));
        if (d < bestDistance) {
          bestDistance = d;
          best = j;
        }
      });
      if (best >= 0 && bestDistance < 1e-6 + falloff) net.vertices[best] = target;
    }
  }
}

function splitFaceAtEdge(net: FormNet, a: number, b: number, mid: number): void {
  net.faces = net.faces.flatMap((face) => {
    const ia = face.indexOf(a);
    const ib = face.indexOf(b);
    if (ia < 0 || ib < 0 || face.length < 3) return [face];
    const withMid: number[] = [];
    for (let i = 0; i < face.length; i++) {
      withMid.push(face[i] as number);
      const next = face[(i + 1) % face.length] as number;
      if ((face[i] === a && next === b) || (face[i] === b && next === a)) withMid.push(mid);
    }
    return [withMid];
  });
}

function weldVertices(net: FormNet, groups: number[][]): void {
  const remap = new Map<number, number>();
  for (const group of groups) {
    const valid = group.filter((i) => i >= 0 && i < net.vertices.length);
    if (valid.length < 2) continue;
    const target = valid[0] as number;
    net.vertices[target] = centroid(valid.map((i) => net.vertices[i] as Vec3));
    for (const i of valid.slice(1)) remap.set(i, target);
  }
  if (remap.size === 0) return;
  net.faces = net.faces
    .map((face) => {
      const mapped = face.map((i) => remap.get(i) ?? i);
      return mapped.filter((value, i) => value !== mapped[(i + 1) % mapped.length]);
    })
    .filter((face) => new Set(face).size >= 3);
  net.creases = net.creases
    .map((key) => {
      const [a, b] = key.split('-').map(Number) as [number, number];
      return edgeKey(remap.get(a) ?? a, remap.get(b) ?? b);
    })
    .filter((key, i, all) => all.indexOf(key) === i && !key.endsWith(`-${key.split('-')[0]}`));
}

/** Catmull-Clark subdivision, crease/boundary aware (smooth surface). */
export function subdivideForm(net: FormNet): FormNet {
  const creases = new Set(net.creases);
  const counts = edgeFaceCounts(net);
  const facePoints = net.faces.map((face) => centroid(face.map((i) => net.vertices[i] as Vec3)));
  const edgePoints = new Map<string, Vec3>();
  const edgeFaces = new Map<string, number[]>();
  net.faces.forEach((face, faceIndex) => {
    for (let i = 0; i < face.length; i++) {
      const key = edgeKey(face[i] as number, face[(i + 1) % face.length] as number);
      const list = edgeFaces.get(key) ?? [];
      list.push(faceIndex);
      edgeFaces.set(key, list);
    }
  });
  for (const [key, faces] of edgeFaces) {
    const [a, b] = key.split('-').map(Number) as [number, number];
    const pa = net.vertices[a] as Vec3;
    const pb = net.vertices[b] as Vec3;
    if (creases.has(key) || faces.length !== 2) {
      edgePoints.set(key, scale(add(pa, pb), 0.5));
    } else {
      edgePoints.set(
        key,
        scale(
          add(
            add(pa, pb),
            add(facePoints[faces[0] as number] as Vec3, facePoints[faces[1] as number] as Vec3),
          ),
          0.25,
        ),
      );
    }
  }
  const vertexFaces = new Map<number, number[]>();
  const vertexEdges = new Map<number, string[]>();
  net.faces.forEach((face, faceIndex) => {
    for (const vertex of face) {
      const list = vertexFaces.get(vertex) ?? [];
      list.push(faceIndex);
      vertexFaces.set(vertex, list);
    }
  });
  for (const key of edgeFaces.keys()) {
    const [a, b] = key.split('-').map(Number) as [number, number];
    for (const vertex of [a, b]) {
      const list = vertexEdges.get(vertex) ?? [];
      list.push(key);
      vertexEdges.set(vertex, list);
    }
  }
  const newVertices: Vec3[] = [];
  const vertexIds = new Map<number, number>();
  net.vertices.forEach((p, i) => {
    const faces = vertexFaces.get(i) ?? [];
    const edges = vertexEdges.get(i) ?? [];
    const creaseEdges = edges.filter((key) => creases.has(key));
    const boundaryEdges = edges.filter((key) => counts.get(key) !== 2);
    let point: Vec3;
    if (creaseEdges.length >= 2 || boundaryEdges.length >= 2) {
      point = p; // corner / boundary vertex stays
    } else if (creaseEdges.length === 1 || boundaryEdges.length === 1) {
      const key = (creaseEdges[0] ?? boundaryEdges[0]) as string;
      const [a, b] = key.split('-').map(Number) as [number, number];
      const other = net.vertices[a === i ? b : a] as Vec3;
      point = scale(add(scale(p, 3), other), 0.25);
    } else if (faces.length === 0) {
      point = p;
    } else {
      const n = faces.length;
      const faceAvg = centroid(faces.map((f) => facePoints[f] as Vec3));
      const edgeAvg = centroid(
        edges.map((key) => {
          const [a, b] = key.split('-').map(Number) as [number, number];
          return scale(add(net.vertices[a] as Vec3, net.vertices[b] as Vec3), 0.5);
        }),
      );
      point = scale(add(add(faceAvg, scale(edgeAvg, 2)), scale(p, n - 3)), 1 / n);
    }
    vertexIds.set(i, newVertices.length);
    newVertices.push(point);
  });
  const edgeIds = new Map<string, number>();
  for (const [key, point] of edgePoints) {
    edgeIds.set(key, newVertices.length);
    newVertices.push(point);
  }
  const faceIds = facePoints.map((point) => {
    const id = newVertices.length;
    newVertices.push(point);
    return id;
  });
  const newFaces: number[][] = [];
  const newCreases = new Set<string>();
  net.faces.forEach((face, faceIndex) => {
    for (let i = 0; i < face.length; i++) {
      const current = face[i] as number;
      const next = face[(i + 1) % face.length] as number;
      const prev = face[(i - 1 + face.length) % face.length] as number;
      const quad = [
        vertexIds.get(current) as number,
        edgeIds.get(edgeKey(current, next)) as number,
        faceIds[faceIndex] as number,
        edgeIds.get(edgeKey(prev, current)) as number,
      ];
      newFaces.push(quad);
      if (creases.has(edgeKey(current, next))) {
        newCreases.add(edgeKey(quad[0] as number, quad[1] as number));
      }
      if (creases.has(edgeKey(prev, current))) {
        newCreases.add(edgeKey(quad[3] as number, quad[0] as number));
      }
    }
  });
  return { vertices: newVertices, faces: newFaces, creases: [...newCreases] };
}

function subdivideSelected(net: FormNet, faces: number[]): FormNet {
  const selected = new Set(faces.filter((f) => net.faces[f]));
  if (selected.size === 0) return subdivideForm(net);
  const vertices = [...net.vertices];
  const midpoint = new Map<string, number>();
  const midId = (a: number, b: number): number => {
    const key = edgeKey(a, b);
    const existing = midpoint.get(key);
    if (existing !== undefined) return existing;
    const id = vertices.length;
    vertices.push(scale(add(net.vertices[a] as Vec3, net.vertices[b] as Vec3), 0.5));
    midpoint.set(key, id);
    return id;
  };
  const out: number[][] = [];
  net.faces.forEach((face, faceIndex) => {
    if (!selected.has(faceIndex)) {
      out.push(face);
      return;
    }
    const centre = vertices.length;
    vertices.push(centroid(face.map((i) => net.vertices[i] as Vec3)));
    for (let i = 0; i < face.length; i++) {
      const current = face[i] as number;
      const next = face[(i + 1) % face.length] as number;
      const prev = face[(i - 1 + face.length) % face.length] as number;
      out.push([current, midId(current, next), centre, midId(prev, current)]);
    }
  });
  return { vertices, faces: out, creases: net.creases };
}

function boundaryLoop(net: FormNet): number[] {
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
          op.faces && op.faces.length > 0 ? subdivideSelected(net, op.faces) : subdivideForm(net);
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

function triangulate(net: FormNet): Array<[Vec3, Vec3, Vec3]> {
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

function segmentHitsTriangle(p: Vec3, q: Vec3, tri: [Vec3, Vec3, Vec3]): boolean {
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
export function interpolateForm(net: FormNet, levels = 1): FormNet {
  let current = net;
  const count = clampInt(levels, 1, 0, 3);
  for (let i = 0; i < count; i++) current = subdivideForm(current);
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
}

/** Resolve a form feature: primitive net + operation replay + analysis. */
export function resolveForm(feature: Partial<CadFormFeature>): ResolvedForm {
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
  const smooth = interpolateForm(net, 1);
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
