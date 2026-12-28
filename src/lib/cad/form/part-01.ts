/** Part 1 of 4 — split from ../form.ts; entry re-exports all parts. */
import type {
  CadAxis,
  CadFormConvertTarget,
  CadFormDisplayMode,
  CadFormOperation,
  CadFormPrimitive,
  CadFormSelectionMode,
} from '../../cad-types';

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
export const FORM_OPERATIONS = [
  'create',
  'edit',
  'insertEdge',
  'insertPoint',
  'subdivide',
  'bridge',
  'fillHole',
  'crease',
  'uncrease',
  'weld',
  'mergeEdges',
  'symmetry',
  'mirrorSymmetry',
  'circularSymmetry',
  'clearSymmetry',
  'thicken',
  'pull',
  'interpolate',
  'convert',
  'convertFace',
  'finishSolid',
  'finishSurface',
] as const;

export function formCatalogue() {
  return {
    primitives: [...FORM_PRIMITIVES],
    displayModes: [...FORM_DISPLAY_MODES],
    selectionModes: [...FORM_SELECTION_MODES],
    convertTargets: [...FORM_CONVERT_TARGETS],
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
      // Body-model operations (FORM_OPERATIONS) not listed above.
      'create',
      'uncrease',
      'mirrorSymmetry',
      'clearSymmetry',
      'interpolate',
      'convertFace',
      'finishSolid',
      'finishSurface',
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

export const finite = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;
export const clampInt = (value: unknown, fallback: number, lo: number, hi: number): number =>
  Math.max(lo, Math.min(hi, Math.round(finite(value, fallback))));
export const vec = (value: unknown, fallback: Vec3): Vec3 =>
  Array.isArray(value) && value.length === 3
    ? [finite(value[0], fallback[0]), finite(value[1], fallback[1]), finite(value[2], fallback[2])]
    : [...fallback];
export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const length = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]);
export const centroid = (points: Vec3[]): Vec3 =>
  points.length === 0
    ? [0, 0, 0]
    : scale(
        points.reduce<Vec3>((acc, p) => add(acc, p), [0, 0, 0]),
        1 / points.length,
      );
export const edgeKey = (a: number, b: number): string => (a < b ? `${a}-${b}` : `${b}-${a}`);
export const unit = (a: Vec3): Vec3 => {
  const len = length(a);
  return len < 1e-12 ? [0, 0, 1] : scale(a, 1 / len);
};
/** Body-model edge key (crease pairs); net model uses edgeKey above. */
export const bodyEdgeKey = (a: number, b: number): string => (a < b ? `${a}:${b}` : `${b}:${a}`);

export function rotate(point: Vec3, axis: CadAxis, angleDeg: number, pivot: Vec3): Vec3 {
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
export class NetBuilder {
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

export function edgeFaceCounts(net: FormNet): Map<string, number> {
  const counts = new Map<string, number>();
  for (const face of net.faces) {
    for (let i = 0; i < face.length; i++) {
      const key = edgeKey(face[i] as number, face[(i + 1) % face.length] as number);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  return counts;
}

export function netSelectionVertices(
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

export const PLANE_AXIS: Record<FormSymmetryPlane, number> = { XY: 2, XZ: 1, YZ: 0 };

export function mirrorPoint(p: Vec3, symmetry: NonNullable<FormState['symmetry']>): Vec3 {
  const axis = PLANE_AXIS[symmetry.plane];
  const out: Vec3 = [...p];
  out[axis] = 2 * symmetry.offset - (out[axis] as number);
  return out;
}

export function applyEdit(
  net: FormNet,
  op: Extract<CadFormOperation, { op: 'edit' }>,
  state: FormState,
  warnings: string[],
): void {
  const mode = FORM_SELECTION_MODES.includes(op.selectionMode as CadFormSelectionMode)
    ? (op.selectionMode as CadFormSelectionMode)
    : 'vertex';
  const selected = netSelectionVertices(net, op.selection ?? [], mode);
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

export function splitFaceAtEdge(net: FormNet, a: number, b: number, mid: number): void {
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

export function weldVertices(net: FormNet, groups: number[][]): void {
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
export function subdivideFormNet(net: FormNet): FormNet {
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

export function subdivideSelected(net: FormNet, faces: number[]): FormNet {
  const selected = new Set(faces.filter((f) => net.faces[f]));
  if (selected.size === 0) return subdivideFormNet(net);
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
