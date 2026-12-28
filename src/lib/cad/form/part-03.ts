/** Part 3 of 4 — split from ../form.ts; entry re-exports all parts. */
import type { CadAxis, CadFormBody, CadFormPrimitive, CadFormSelectionMode } from '../../cad-types';
import type { Vec3 } from './part-01';
import {
  add,
  bodyEdgeKey,
  centroid,
  clampInt,
  cross,
  dot,
  finite,
  length,
  scale,
  sub,
  unit,
} from './part-01';
import { cloneBody, gridBody, weldCoincident } from './part-02';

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
  const creaseKeys = new Set((body.creases ?? []).map(([a, b]) => bodyEdgeKey(a, b)));
  const map = new Map<string, FormEdge>();
  body.faces.forEach((face, faceIndex) => {
    face.forEach((a, i) => {
      const b = face[(i + 1) % face.length] as number;
      const key = bodyEdgeKey(a, b);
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

export const rotateAbout = (point: Vec3, centre: Vec3, axis: CadAxis, degrees: number): Vec3 => {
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
    mode?: CadFormSelectionMode | undefined;
    ids?: number[] | undefined;
    translate?: Vec3 | undefined;
    rotateDeg?: number | undefined;
    axis?: CadAxis | undefined;
    scaleFactor?: number | undefined;
    falloffMm?: number | undefined;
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
export function subdivideFormBody(body: CadFormBody, levels = 1): CadFormBody {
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
      edgePointIndex.set(bodyEdgeKey(edge.a, edge.b), pushVertex(point));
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
          edgePointIndex.get(bodyEdgeKey(corner, next)) as number,
          facePointIds[faceIndex] as number,
          edgePointIndex.get(bodyEdgeKey(prev, corner)) as number,
        ]);
      });
    });
    const creases: Array<[number, number]> = [];
    for (const edge of edges) {
      if (!edge.crease) continue;
      const mid = edgePointIndex.get(bodyEdgeKey(edge.a, edge.b)) as number;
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
      (edge) =>
        !used.has(bodyEdgeKey(edge.a, edge.b)) && (edge.a === current || edge.b === current),
    );
    if (!next) break;
    used.add(bodyEdgeKey(next.a, next.b));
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
  const key = bodyEdgeKey(edge.a, edge.b);
  const creases = (body.creases ?? []).filter(([a, b]) => bodyEdgeKey(a, b) !== key);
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

export const reflect = (point: Vec3, plane: 'XY' | 'XZ' | 'YZ'): Vec3 =>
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

export function vertexNormals(body: CadFormBody): Vec3[] {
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
export function interpolateFormBody(body: CadFormBody, levels = 2) {
  const expanded = expandFormSymmetry(body);
  const smooth = subdivideFormBody(expanded, clampInt(levels, 2, 1, 4));
  return {
    body: smooth,
    controlVertices: expanded.vertices.length,
    limitVertices: smooth.vertices.length,
    limitFaces: smooth.faces.length,
  };
}

/** Convert a B-rep face extent (origin + u/v axes) to a form net. */
export function formFromFaceGrid(input: {
  origin?: Vec3 | undefined;
  uAxis?: Vec3 | undefined;
  vAxis?: Vec3 | undefined;
  width?: number | undefined;
  height?: number | undefined;
  segments?: number | undefined;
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

export function segmentIntersectsTriangle(p: Vec3, q: Vec3, tri: Vec3[]): boolean {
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
