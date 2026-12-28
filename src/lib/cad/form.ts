/**
 * Form / T-spline sculpting engine (Fusion parity §6, slice 33;
 * contract docs/plans/cad-form.md). Pure quad control-net model
 * shared by the panel, cad.form.* procedures (auto-MCP) and tests;
 * the OCCT kernel re-derives the finished B-rep from the same net.
 * Units mm/degrees. Junk-tolerant: resolvers warn, never throw.
 */

import type {
  CadAxis,
  CadFormBody,
  CadFormDisplayMode,
  CadFormPrimitive,
  CadFormSelectionMode,
  CadFormSymmetry,
} from '../cad-types';

export type {
  CadFormBody,
  CadFormDisplayMode,
  CadFormPrimitive,
  CadFormSelectionMode,
  CadFormSymmetry,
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
  'mirrorSymmetry',
  'circularSymmetry',
  'clearSymmetry',
  'thicken',
  'pull',
  'interpolate',
  'convertFace',
  'finishSolid',
  'finishSurface',
] as const;

export function formCatalogue() {
  return {
    primitives: [...FORM_PRIMITIVES],
    displayModes: [...FORM_DISPLAY_MODES],
    selectionModes: [...FORM_SELECTION_MODES],
    operations: [...FORM_OPERATIONS],
  };
}

const finite = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;
const clampInt = (value: unknown, fallback: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, Math.round(finite(value, fallback))));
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
const unit = (a: Vec3): Vec3 => {
  const len = length(a);
  return len < 1e-12 ? [0, 0, 1] : scale(a, 1 / len);
};
const centroid = (points: Vec3[]): Vec3 =>
  points.length
    ? scale(
        points.reduce<Vec3>((sum, p) => add(sum, p), [0, 0, 0]),
        1 / points.length,
      )
    : [0, 0, 0];
const edgeKey = (a: number, b: number): string => (a < b ? `${a}:${b}` : `${b}:${a}`);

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

const cloneBody = (body: CadFormBody): CadFormBody =>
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

function gridBody(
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

/**
 * Form primitive control net. `size` is the principal extent (mm);
 * segments set net density (Fusion length/width/height faces).
 */
export function formPrimitive(
  kind: CadFormPrimitive,
  size = 40,
  segments = 4,
): { body: CadFormBody; warnings: string[] } {
  const warnings: string[] = [];
  const extent = Math.max(0.1, finite(size, 40));
  const seg = clampInt(segments, 4, 1, 32);
  const half = extent / 2;
  let body: CadFormBody;
  if (kind === 'plane') {
    body = gridBody(seg + 1, seg + 1, (r, c) => [
      -half + (extent * c) / seg,
      -half + (extent * r) / seg,
      0,
    ]);
  } else if (kind === 'box' || kind === 'quadball') {
    const facesDef: Array<(u: number, v: number) => Vec3> = [
      (u, v) => [u, v, half],
      (u, v) => [v, u, -half],
      (u, v) => [u, -half, v],
      (u, v) => [v, half, u],
      (u, v) => [-half, u, v],
      (u, v) => [half, v, u],
    ];
    const vertices: Vec3[] = [];
    const faces: number[][] = [];
    for (const facePoint of facesDef) {
      const base = vertices.length;
      for (let r = 0; r <= seg; r++) {
        for (let c = 0; c <= seg; c++) {
          vertices.push(facePoint(-half + (extent * c) / seg, -half + (extent * r) / seg));
        }
      }
      for (let r = 0; r < seg; r++) {
        for (let c = 0; c < seg; c++) {
          const a = base + r * (seg + 1) + c;
          faces.push([a, a + 1, a + seg + 2, a + seg + 1]);
        }
      }
    }
    body = weldCoincident({
      vertices,
      faces,
      creases: [],
      symmetry: null,
      displayMode: 'smoothBox',
    });
    if (kind === 'quadball') {
      body = {
        ...body,
        vertices: body.vertices.map((v) => scale(unit(v), half)),
      };
    }
  } else if (kind === 'cylinder' || kind === 'pipe') {
    const radial = Math.max(4, seg * 2);
    const bend = kind === 'pipe' ? extent * 0.6 : 0;
    const side = gridBody(
      seg + 1,
      radial,
      (r, c) => {
        const t = r / seg;
        const angle = (2 * Math.PI * c) / radial;
        const centre: Vec3 = [bend * t * t, 0, -half + extent * t];
        return add(centre, [half * 0.5 * Math.cos(angle), half * 0.5 * Math.sin(angle), 0]);
      },
      true,
    );
    if (kind === 'pipe') {
      body = side;
    } else {
      const vertices = [...side.vertices, [0, 0, -half] as Vec3, [0, 0, half] as Vec3];
      const faces = [...side.faces];
      const bottomCentre = vertices.length - 2;
      const topCentre = vertices.length - 1;
      for (let c = 0; c < radial; c++) {
        const next = (c + 1) % radial;
        faces.push([bottomCentre, next, c]);
        const topBase = seg * radial;
        faces.push([topCentre, topBase + c, topBase + next]);
      }
      body = weldCoincident({ ...side, vertices, faces });
    }
  } else if (kind === 'sphere') {
    const radial = Math.max(4, seg * 2);
    body = gridBody(
      seg + 1,
      radial,
      (r, c) => {
        const phi = (Math.PI * r) / seg;
        const theta = (2 * Math.PI * c) / radial;
        return [
          half * Math.sin(phi) * Math.cos(theta),
          half * Math.sin(phi) * Math.sin(theta),
          half * Math.cos(phi),
        ];
      },
      true,
    );
  } else if (kind === 'torus') {
    const radial = Math.max(4, seg * 2);
    const major = half * 0.7;
    const minor = half * 0.3;
    body = gridBody(
      radial,
      radial,
      (r, c) => {
        const theta = (2 * Math.PI * c) / radial;
        const phi = (2 * Math.PI * r) / radial;
        const ring = major + minor * Math.cos(phi);
        return [ring * Math.cos(theta), ring * Math.sin(theta), minor * Math.sin(phi)];
      },
      true,
      true,
    );
  } else {
    warnings.push(`unknown form primitive: ${String(kind)}`);
    body = formPrimitive('box', extent, seg).body;
  }
  return { body, warnings };
}

export interface FormEdge {
  a: number;
  b: number;
  faces: number[];
  boundary: boolean;
  crease: boolean;
}

export function formEdges(body: CadFormBody): FormEdge[] {
  const creaseKeys = new Set((body.creases ?? []).map(([a, b]) => edgeKey(a, b)));
  const map = new Map<string, FormEdge>();
  body.faces.forEach((face, faceIndex) => {
    face.forEach((a, i) => {
      const b = face[(i + 1) % face.length] as number;
      const key = edgeKey(a, b);
      const edge = map.get(key) ?? {
        a: Math.min(a, b),
        b: Math.max(a, b),
        faces: [],
        boundary: false,
        crease: creaseKeys.has(key),
      };
      edge.faces.push(faceIndex);
      map.set(key, edge);
    });
  });
  return [...map.values()].map((edge) => ({ ...edge, boundary: edge.faces.length === 1 }));
}

/** Expand a face/edge/vertex selection to its vertex set. */
export function selectionVertices(
  body: CadFormBody,
  mode: CadFormSelectionMode,
  ids: number[],
): number[] {
  const edges = formEdges(body);
  const picked = new Set<number>();
  for (const id of ids) {
    if (mode === 'vertex' && body.vertices[id]) picked.add(id);
    if (mode === 'face') for (const v of body.faces[id] ?? []) picked.add(v);
    if (mode === 'edge' && edges[id]) {
      picked.add(edges[id].a);
      picked.add(edges[id].b);
    }
  }
  return [...picked].sort((a, b) => a - b);
}

const rotateAbout = (point: Vec3, centre: Vec3, axis: CadAxis, degrees: number): Vec3 => {
  const axisVec: Vec3 = axis === 'x' ? [1, 0, 0] : axis === 'y' ? [0, 1, 0] : [0, 0, 1];
  const rad = (degrees * Math.PI) / 180;
  const rel = sub(point, centre);
  return add(
    centre,
    add(
      add(scale(rel, Math.cos(rad)), scale(cross(axisVec, rel), Math.sin(rad))),
      scale(axisVec, dot(axisVec, rel) * (1 - Math.cos(rad))),
    ),
  );
};

/**
 * Edit form: translate/rotate/scale the selection about its
 * centroid (the triad), soft-modification falloff radius (mm)
 * blending neighbours in with a smoothstep weight.
 */
export function editForm(
  body: CadFormBody,
  edit: {
    mode?: CadFormSelectionMode;
    ids?: number[];
    translate?: Vec3;
    rotateDeg?: number;
    axis?: CadAxis;
    scaleFactor?: number;
    falloffMm?: number;
  },
): { body: CadFormBody; warnings: string[] } {
  const warnings: string[] = [];
  const selected = selectionVertices(body, edit.mode ?? 'vertex', edit.ids ?? []);
  if (!selected.length) {
    warnings.push('edit form needs a face, edge or vertex selection');
    return { body: cloneBody(body), warnings };
  }
  const centre = centroid(selected.map((i) => body.vertices[i] as Vec3));
  const falloff = Math.max(0, finite(edit.falloffMm, 0));
  const translate = edit.translate ?? [0, 0, 0];
  const rotateDeg = finite(edit.rotateDeg, 0);
  const scaleFactor = Math.max(0.01, finite(edit.scaleFactor, 1));
  const axis = edit.axis ?? 'z';
  const vertices = body.vertices.map((vertex, index) => {
    let weight = selected.includes(index) ? 1 : 0;
    if (!weight && falloff > 0) {
      const nearest = Math.min(
        ...selected.map((i) => length(sub(vertex, body.vertices[i] as Vec3))),
      );
      const t = Math.min(1, Math.max(0, 1 - nearest / falloff));
      weight = t * t * (3 - 2 * t);
    }
    if (!weight) return vertex;
    let moved = add(vertex, scale(translate, weight));
    if (rotateDeg) moved = rotateAbout(moved, centre, axis, rotateDeg * weight);
    if (scaleFactor !== 1) {
      const factor = 1 + (scaleFactor - 1) * weight;
      moved = add(centre, scale(sub(moved, centre), factor));
    }
    return moved;
  });
  return { body: { ...cloneBody(body), vertices }, warnings };
}

/** Insert edge: split a quad across opposite edge midpoints. */
export function insertFormEdge(
  body: CadFormBody,
  faceIndex: number,
): { body: CadFormBody; warnings: string[] } {
  const face = body.faces[faceIndex];
  if (!face || face.length !== 4) {
    return { body: cloneBody(body), warnings: ['insert edge needs a quad face'] };
  }
  const vertices = [...body.vertices];
  const mid = (a: number, b: number): number => {
    vertices.push(scale(add(body.vertices[a] as Vec3, body.vertices[b] as Vec3), 0.5));
    return vertices.length - 1;
  };
  const m01 = mid(face[0] as number, face[1] as number);
  const m23 = mid(face[2] as number, face[3] as number);
  const faces = body.faces.filter((_, i) => i !== faceIndex);
  faces.push([face[0] as number, m01, m23, face[3] as number]);
  faces.push([m01, face[1] as number, face[2] as number, m23]);
  return { body: weldCoincident({ ...cloneBody(body), vertices, faces }), warnings: [] };
}

/** Insert point: centroid vertex fanned to the face corners. */
export function insertFormPoint(
  body: CadFormBody,
  faceIndex: number,
): { body: CadFormBody; warnings: string[] } {
  const face = body.faces[faceIndex];
  if (!face) return { body: cloneBody(body), warnings: ['insert point needs a face'] };
  const vertices = [...body.vertices, centroid(face.map((i) => body.vertices[i] as Vec3))];
  const centre = vertices.length - 1;
  const faces = body.faces.filter((_, i) => i !== faceIndex);
  face.forEach((a, i) => {
    faces.push([a, face[(i + 1) % face.length] as number, centre]);
  });
  return { body: { ...cloneBody(body), vertices, faces }, warnings: [] };
}

/** One Catmull-Clark step; crease/boundary edges stay sharp. */
export function subdivideForm(body: CadFormBody, levels = 1): CadFormBody {
  let current = cloneBody(body);
  for (let level = 0; level < clampInt(levels, 1, 0, 4); level++) {
    const edges = formEdges(current);
    const facePoints = current.faces.map((face) =>
      centroid(face.map((i) => current.vertices[i] as Vec3)),
    );
    const edgePointIndex = new Map<string, number>();
    const vertices: Vec3[] = [];
    const pushVertex = (point: Vec3): number => {
      vertices.push(point);
      return vertices.length - 1;
    };
    const facePointIds = facePoints.map(pushVertex);
    for (const edge of edges) {
      const a = current.vertices[edge.a] as Vec3;
      const b = current.vertices[edge.b] as Vec3;
      const point =
        edge.crease || edge.boundary
          ? scale(add(a, b), 0.5)
          : scale(
              add(
                add(a, b),
                edge.faces.reduce<Vec3>((sum, f) => add(sum, facePoints[f] as Vec3), [0, 0, 0]),
              ),
              1 / (2 + edge.faces.length),
            );
      edgePointIndex.set(edgeKey(edge.a, edge.b), pushVertex(point));
    }
    const vertexNeighbours = new Map<number, number[]>();
    const vertexFaces = new Map<number, number[]>();
    const vertexCreases = new Map<number, number[]>();
    for (const edge of edges) {
      vertexNeighbours.set(edge.a, [...(vertexNeighbours.get(edge.a) ?? []), edge.b]);
      vertexNeighbours.set(edge.b, [...(vertexNeighbours.get(edge.b) ?? []), edge.a]);
      if (edge.crease || edge.boundary) {
        vertexCreases.set(edge.a, [...(vertexCreases.get(edge.a) ?? []), edge.b]);
        vertexCreases.set(edge.b, [...(vertexCreases.get(edge.b) ?? []), edge.a]);
      }
    }
    current.faces.forEach((face, faceIndex) => {
      for (const v of face) vertexFaces.set(v, [...(vertexFaces.get(v) ?? []), faceIndex]);
    });
    const vertexPointIds = current.vertices.map((vertex, index) => {
      const sharp = vertexCreases.get(index) ?? [];
      if (sharp.length >= 2) {
        const neighbours = sharp.slice(0, 2).map((i) => current.vertices[i] as Vec3);
        return pushVertex(
          scale(add(scale(vertex, 6), add(neighbours[0] as Vec3, neighbours[1] as Vec3)), 1 / 8),
        );
      }
      if (sharp.length === 1) return pushVertex(vertex);
      const faceAvg = centroid((vertexFaces.get(index) ?? []).map((f) => facePoints[f] as Vec3));
      const edgeAvg = centroid(
        (vertexNeighbours.get(index) ?? []).map((i) =>
          scale(add(vertex, current.vertices[i] as Vec3), 0.5),
        ),
      );
      const n = Math.max(1, (vertexFaces.get(index) ?? []).length);
      return pushVertex(scale(add(add(faceAvg, scale(edgeAvg, 2)), scale(vertex, n - 3)), 1 / n));
    });
    const faces: number[][] = [];
    current.faces.forEach((face, faceIndex) => {
      face.forEach((corner, i) => {
        const next = face[(i + 1) % face.length] as number;
        const prev = face[(i - 1 + face.length) % face.length] as number;
        faces.push([
          vertexPointIds[corner] as number,
          edgePointIndex.get(edgeKey(corner, next)) as number,
          facePointIds[faceIndex] as number,
          edgePointIndex.get(edgeKey(prev, corner)) as number,
        ]);
      });
    });
    const creases: Array<[number, number]> = [];
    for (const edge of edges) {
      if (!edge.crease) continue;
      const mid = edgePointIndex.get(edgeKey(edge.a, edge.b)) as number;
      creases.push([vertexPointIds[edge.a] as number, mid]);
      creases.push([mid, vertexPointIds[edge.b] as number]);
    }
    current = {
      ...current,
      vertices,
      faces,
      creases,
    };
  }
  return current;
}

/** Bridge two faces: remove both, quad-strip their loops together. */
export function bridgeForm(
  body: CadFormBody,
  faceA: number,
  faceB: number,
): { body: CadFormBody; warnings: string[] } {
  const a = body.faces[faceA];
  const b = body.faces[faceB];
  if (!a || !b || faceA === faceB || a.length !== b.length) {
    return { body: cloneBody(body), warnings: ['bridge needs two distinct equal-count faces'] };
  }
  const reversed = [...b].reverse();
  const faces = body.faces.filter((_, i) => i !== faceA && i !== faceB);
  a.forEach((corner, i) => {
    const next = a[(i + 1) % a.length] as number;
    faces.push([corner, next, reversed[(i + 1) % a.length] as number, reversed[i] as number]);
  });
  return { body: { ...cloneBody(body), faces }, warnings: [] };
}

/** Fill hole: fan the first boundary loop to its centroid. */
export function fillFormHole(body: CadFormBody): { body: CadFormBody; warnings: string[] } {
  const boundary = formEdges(body).filter((edge) => edge.boundary);
  if (!boundary.length) return { body: cloneBody(body), warnings: ['form body has no hole'] };
  const loop: number[] = [boundary[0]?.a as number];
  const used = new Set<string>();
  let current = boundary[0]?.a as number;
  for (let guard = 0; guard <= boundary.length; guard++) {
    const next = boundary.find(
      (edge) => !used.has(edgeKey(edge.a, edge.b)) && (edge.a === current || edge.b === current),
    );
    if (!next) break;
    used.add(edgeKey(next.a, next.b));
    current = next.a === current ? next.b : next.a;
    if (current === loop[0]) break;
    loop.push(current);
  }
  if (loop.length < 3) return { body: cloneBody(body), warnings: ['boundary loop is degenerate'] };
  const vertices = [...body.vertices, centroid(loop.map((i) => body.vertices[i] as Vec3))];
  const centre = vertices.length - 1;
  const faces = [...body.faces];
  loop.forEach((a, i) => {
    faces.push([loop[(i + 1) % loop.length] as number, a, centre]);
  });
  return { body: { ...cloneBody(body), vertices, faces }, warnings: [] };
}

export function setFormCrease(
  body: CadFormBody,
  edgeIndex: number,
  crease: boolean,
): { body: CadFormBody; warnings: string[] } {
  const edge = formEdges(body)[edgeIndex];
  if (!edge) return { body: cloneBody(body), warnings: ['crease needs an edge'] };
  const key = edgeKey(edge.a, edge.b);
  const creases = (body.creases ?? []).filter(([a, b]) => edgeKey(a, b) !== key);
  if (crease) creases.push([edge.a, edge.b]);
  return { body: { ...cloneBody(body), creases }, warnings: [] };
}

/** Weld two vertices (merge edges welds both endpoint pairs). */
export function weldFormVertices(
  body: CadFormBody,
  a: number,
  b: number,
): { body: CadFormBody; warnings: string[] } {
  if (!body.vertices[a] || !body.vertices[b] || a === b) {
    return { body: cloneBody(body), warnings: ['weld needs two distinct vertices'] };
  }
  const vertices = body.vertices.map((vertex, index) =>
    index === a || index === b
      ? scale(add(body.vertices[a] as Vec3, body.vertices[b] as Vec3), 0.5)
      : vertex,
  );
  return {
    body: weldCoincident({ ...cloneBody(body), vertices }, 1e-9),
    warnings: [],
  };
}

export function mergeFormEdges(
  body: CadFormBody,
  edgeA: number,
  edgeB: number,
): { body: CadFormBody; warnings: string[] } {
  const edges = formEdges(body);
  const first = edges[edgeA];
  const second = edges[edgeB];
  if (!first || !second || edgeA === edgeB) {
    return { body: cloneBody(body), warnings: ['merge edges needs two distinct edges'] };
  }
  const step = weldFormVertices(body, first.a, second.b);
  return weldFormVertices(step.body, first.b, second.a);
}

const reflect = (point: Vec3, plane: 'XY' | 'XZ' | 'YZ'): Vec3 =>
  plane === 'XY'
    ? [point[0], point[1], -point[2]]
    : plane === 'XZ'
      ? [point[0], -point[1], point[2]]
      : [-point[0], point[1], point[2]];

/** Expand mirror/circular symmetry copies and weld the seams. */
export function expandFormSymmetry(body: CadFormBody): CadFormBody {
  const symmetry = body.symmetry;
  if (!symmetry) return cloneBody(body);
  const transforms: Array<(point: Vec3) => Vec3> =
    symmetry.kind === 'mirror'
      ? [(p) => p, (p) => reflect(p, symmetry.plane)]
      : Array.from(
          { length: symmetry.count },
          (_, i) => (p: Vec3) =>
            rotateAbout(p, [0, 0, 0], symmetry.axis, (360 * i) / symmetry.count),
        );
  const vertices: Vec3[] = [];
  const faces: number[][] = [];
  const creases: Array<[number, number]> = [];
  transforms.forEach((transform, copy) => {
    const base = vertices.length;
    for (const vertex of body.vertices) vertices.push(transform(vertex));
    for (const face of body.faces) {
      const mapped = face.map((i) => base + i);
      faces.push(copy && symmetry.kind === 'mirror' ? [...mapped].reverse() : mapped);
    }
    for (const [a, b] of body.creases ?? []) creases.push([base + a, base + b]);
  });
  return weldCoincident({ ...cloneBody(body), vertices, faces, creases, symmetry: null });
}

/** Clear symmetry: bake the expanded copies into the stored net. */
export function clearFormSymmetry(body: CadFormBody): CadFormBody {
  return expandFormSymmetry(body);
}

function vertexNormals(body: CadFormBody): Vec3[] {
  const normals = body.vertices.map((): Vec3 => [0, 0, 0]);
  for (const face of body.faces) {
    const points = face.map((i) => body.vertices[i] as Vec3);
    const normal = cross(
      sub(points[1] as Vec3, points[0] as Vec3),
      sub(points[2] as Vec3, points[0] as Vec3),
    );
    for (const index of face) normals[index] = add(normals[index] as Vec3, normal);
  }
  return normals.map(unit);
}

/** Thicken: offset copy along vertex normals plus boundary walls. */
export function thickenForm(
  body: CadFormBody,
  thickness: number,
  direction: 'inside' | 'outside' | 'both' = 'outside',
): { body: CadFormBody; warnings: string[] } {
  const wall = Math.abs(finite(thickness, 0));
  if (!wall) return { body: cloneBody(body), warnings: ['thicken needs a wall thickness'] };
  const normals = vertexNormals(body);
  const offset = (sign: number, amount: number): Vec3[] =>
    body.vertices.map((vertex, index) => add(vertex, scale(normals[index] as Vec3, sign * amount)));
  const outer =
    direction === 'inside' ? body.vertices : offset(1, direction === 'both' ? wall / 2 : wall);
  const inner =
    direction === 'outside' ? body.vertices : offset(-1, direction === 'both' ? wall / 2 : wall);
  const vertices = [...outer, ...inner];
  const base = outer.length;
  const faces = [
    ...body.faces,
    ...body.faces.map((face) => [...face].reverse().map((i) => base + i)),
  ];
  for (const edge of formEdges(body).filter((e) => e.boundary)) {
    faces.push([edge.a, edge.b, base + edge.b, base + edge.a]);
  }
  return {
    body: weldCoincident({ ...cloneBody(body), vertices, faces, symmetry: null }),
    warnings: [],
  };
}

/** Pull form vertices toward the nearest reference (scan) points. */
export function pullForm(
  body: CadFormBody,
  referencePoints: Vec3[],
  strength = 1,
): { body: CadFormBody; warnings: string[] } {
  const references = (referencePoints ?? []).filter(
    (p) => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite),
  );
  if (!references.length) {
    return { body: cloneBody(body), warnings: ['pull needs reference points'] };
  }
  const amount = Math.min(1, Math.max(0, finite(strength, 1)));
  const vertices = body.vertices.map((vertex) => {
    const nearest = references.reduce((best, point) =>
      length(sub(point, vertex)) < length(sub(best, vertex)) ? point : best,
    );
    return add(vertex, scale(sub(nearest, vertex), amount));
  });
  return { body: { ...cloneBody(body), vertices }, warnings: [] };
}

/** Interpolate: limit-surface approximation via subdivision levels. */
export function interpolateForm(body: CadFormBody, levels = 2) {
  const expanded = expandFormSymmetry(body);
  const smooth = subdivideForm(expanded, clampInt(levels, 2, 1, 4));
  return {
    body: smooth,
    controlVertices: expanded.vertices.length,
    limitVertices: smooth.vertices.length,
    limitFaces: smooth.faces.length,
  };
}

/** Convert a B-rep face extent (origin + u/v axes) to a form net. */
export function formFromFaceGrid(input: {
  origin?: Vec3;
  uAxis?: Vec3;
  vAxis?: Vec3;
  width?: number;
  height?: number;
  segments?: number;
}): CadFormBody {
  const origin = input.origin ?? [0, 0, 0];
  const u = unit(input.uAxis ?? [1, 0, 0]);
  const v = unit(input.vAxis ?? [0, 1, 0]);
  const width = Math.max(0.1, finite(input.width, 40));
  const height = Math.max(0.1, finite(input.height, 40));
  const seg = clampInt(input.segments, 4, 1, 32);
  return gridBody(seg + 1, seg + 1, (r, c) =>
    add(origin, add(scale(u, (width * c) / seg), scale(v, (height * r) / seg))),
  );
}

function segmentIntersectsTriangle(p: Vec3, q: Vec3, tri: Vec3[]): boolean {
  const [a, b, c] = tri as [Vec3, Vec3, Vec3];
  const direction = sub(q, p);
  const edge1 = sub(b, a);
  const edge2 = sub(c, a);
  const h = cross(direction, edge2);
  const det = dot(edge1, h);
  if (Math.abs(det) < 1e-12) return false;
  const inv = 1 / det;
  const s = sub(p, a);
  const u = inv * dot(s, h);
  if (u < 0 || u > 1) return false;
  const r = cross(s, edge1);
  const v = inv * dot(direction, r);
  if (v < 0 || u + v > 1) return false;
  const t = inv * dot(edge2, r);
  return t > 1e-9 && t < 1 - 1e-9;
}

function trianglesIntersect(first: Vec3[], second: Vec3[]): boolean {
  for (let i = 0; i < 3; i++) {
    if (segmentIntersectsTriangle(first[i] as Vec3, first[(i + 1) % 3] as Vec3, second))
      return true;
    if (segmentIntersectsTriangle(second[i] as Vec3, second[(i + 1) % 3] as Vec3, first))
      return true;
  }
  return false;
}

/**
 * Validation readout: closed/open, boundary/non-manifold edges,
 * star points (extraordinary valence), T-junctions (vertex lying
 * on a foreign edge), self-intersection pairs, Euler number.
 */
export function validateForm(body: CadFormBody) {
  const expanded = expandFormSymmetry(body);
  const edges = formEdges(expanded);
  const boundaryEdges = edges.filter((edge) => edge.boundary).length;
  const nonManifoldEdges = edges.filter((edge) => edge.faces.length > 2).length;
  const valence = new Map<number, number>();
  for (const edge of edges) {
    valence.set(edge.a, (valence.get(edge.a) ?? 0) + 1);
    valence.set(edge.b, (valence.get(edge.b) ?? 0) + 1);
  }
  const boundaryVertices = new Set(
    edges.filter((edge) => edge.boundary).flatMap((edge) => [edge.a, edge.b]),
  );
  const starPoints = [...valence.entries()]
    .filter(([vertex, degree]) => !boundaryVertices.has(vertex) && degree !== 4)
    .map(([vertex]) => vertex);
  let tJunctions = 0;
  expanded.vertices.forEach((vertex, index) => {
    for (const edge of edges) {
      if (edge.a === index || edge.b === index) continue;
      const a = expanded.vertices[edge.a] as Vec3;
      const b = expanded.vertices[edge.b] as Vec3;
      const ab = sub(b, a);
      const t = dot(sub(vertex, a), ab) / Math.max(1e-12, dot(ab, ab));
      if (t <= 1e-6 || t >= 1 - 1e-6) continue;
      const projected = add(a, scale(ab, t));
      if (length(sub(vertex, projected)) < 1e-6) tJunctions++;
    }
  });
  const triangles: Array<{ indices: number[]; points: Vec3[] }> = [];
  for (const face of expanded.faces) {
    for (let i = 1; i + 1 < face.length; i++) {
      const indices = [face[0] as number, face[i] as number, face[i + 1] as number];
      triangles.push({ indices, points: indices.map((v) => expanded.vertices[v] as Vec3) });
    }
  }
  let selfIntersections = 0;
  for (let i = 0; i < triangles.length; i++) {
    for (let j = i + 1; j < triangles.length; j++) {
      const first = triangles[i] as (typeof triangles)[number];
      const second = triangles[j] as (typeof triangles)[number];
      if (first.indices.some((v) => second.indices.includes(v))) continue;
      if (trianglesIntersect(first.points, second.points)) selfIntersections++;
    }
  }
  const warnings: string[] = [];
  if (nonManifoldEdges) warnings.push(`${nonManifoldEdges} non-manifold edges`);
  if (tJunctions) warnings.push(`${tJunctions} T-junctions on foreign edges`);
  if (selfIntersections) warnings.push(`${selfIntersections} self-intersecting face pairs`);
  return {
    vertices: expanded.vertices.length,
    faces: expanded.faces.length,
    edges: edges.length,
    closed: boundaryEdges === 0 && expanded.faces.length > 0,
    boundaryEdges,
    nonManifoldEdges,
    starPoints,
    tJunctions,
    selfIntersections,
    euler: expanded.vertices.length - edges.length + expanded.faces.length,
    warnings,
  };
}

export function resolveForm(feature: Record<string, unknown>) {
  const warnings: string[] = [];
  if (feature.kind !== 'form') warnings.push(`unknown form feature kind: ${String(feature.kind)}`);
  const { body, warnings: bodyWarnings } = normalizeFormBody(feature.body);
  warnings.push(...bodyWarnings);
  const finish = feature.finish === 'surface' ? 'surface' : 'solid';
  const thickenMm = Math.abs(finite(feature.thickenMm, 0));
  const validation = validateForm(body);
  if (finish === 'solid' && !validation.closed && !thickenMm) {
    warnings.push('open form finishes as a surface unless thickened');
  }
  return {
    finish,
    thickenMm,
    subdivision: clampInt(feature.subdivision, 1, 0, 4),
    displayMode: body.displayMode ?? 'smoothBox',
    symmetry: body.symmetry ?? null,
    validation,
    warnings,
  };
}

export function formBrowser(features: Array<Record<string, unknown>>) {
  return features
    .filter((feature) => feature.kind === 'form')
    .map((feature) => {
      const resolved = resolveForm(feature);
      return {
        id: String(feature.id ?? ''),
        name: String(feature.name ?? 'Form'),
        finish: resolved.finish,
        closed: resolved.validation.closed,
        faces: resolved.validation.faces,
        suppressed: Boolean(feature.suppressed),
      };
    });
}
