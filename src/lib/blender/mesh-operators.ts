import { bevelEdges, loopCut } from './bevel-loop-cut';
import { bevelVertices } from './bevel-vertices';
import { bisectMesh } from './bisect-mesh';
import { knifeCut } from './knife-mesh';
import { faceCentroid, faceNormal, meshEdges } from './mesh-geometry';
import type { BlenderMesh, Vec3 } from './scene-types';

export { faceNormal, meshEdges } from './mesh-geometry';

/** Mesh modelling operators (.agents/notes/plans/blender-editor.md slice 2,
 * parity §4). Pure functions over the editable mesh model: shared
 * vertices, polygon faces, derived edges. The server executes them
 * (blender.meshOperator) so MCP agents and the panel share one path;
 * the client only echoes selection. */

export type MeshOperator =
  | { type: 'extrudeFaces'; faceIndices: number[]; distance: number; individual?: boolean }
  | { type: 'insetFaces'; faceIndices: number[]; thickness: number }
  | { type: 'subdivide'; faceIndices?: number[] }
  | { type: 'pokeFaces'; faceIndices: number[] }
  | { type: 'triangulate'; faceIndices?: number[] }
  | { type: 'bridgeFaces'; faceA: number; faceB: number }
  | { type: 'deleteFaces'; faceIndices: number[] }
  | { type: 'deleteVertices'; vertexIndices: number[] }
  | { type: 'flipNormals'; faceIndices?: number[] }
  | { type: 'recalculateNormals' }
  | { type: 'mergeByDistance'; threshold: number }
  | {
      type: 'transformVertices';
      vertexIndices: number[];
      translation: Vec3;
      proportionalRadius?: number;
      falloff?: 'smooth' | 'linear' | 'constant' | 'sharp';
    }
  | { type: 'smoothVertices'; vertexIndices?: number[]; factor: number; repeat: number }
  | { type: 'mirror'; axis: 0 | 1 | 2; mergeThreshold?: number }
  | { type: 'shadeSmooth'; smooth: boolean }
  | {
      type: 'bevelEdges';
      edges: Array<[number, number]>;
      width: number;
      segments?: number;
      profile?: number;
      clampOverlap?: boolean;
    }
  | {
      type: 'loopCut';
      edge: [number, number];
      cuts?: number;
      factor?: number;
      smoothness?: number;
      even?: boolean;
      flipped?: boolean;
    }
  | {
      type: 'bevelVertices';
      vertexIndices: number[];
      width: number;
      segments?: number;
      profile?: number;
      clampOverlap?: boolean;
    }
  | {
      type: 'knifeCut';
      points: Vec3[];
      viewDirection?: Vec3;
      cutThrough?: boolean;
      snap?: 'none' | 'vertex' | 'midpoint';
      snapDistance?: number;
      angleSnapDegrees?: number;
      axis?: 0 | 1 | 2 | null;
    }
  | {
      type: 'bisect';
      point: Vec3;
      normal: Vec3;
      fill?: boolean | undefined;
      clearInner?: boolean;
      clearOuter?: boolean;
    };

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const length = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
const normalize = (a: Vec3): Vec3 => {
  const len = length(a) || 1;
  return scale(a, 1 / len);
};

function validFaces(mesh: BlenderMesh, indices: number[]): number[] {
  return [...new Set(indices)].filter((i) => i >= 0 && i < mesh.faces.length);
}

function cloneMesh(mesh: BlenderMesh): BlenderMesh {
  return {
    vertices: mesh.vertices.map((v) => [...v] as Vec3),
    faces: mesh.faces.map((f) => [...f]),
    ...(mesh.shadeSmooth !== undefined ? { shadeSmooth: mesh.shadeSmooth } : {}),
  };
}

function extrudeFaces(
  mesh: BlenderMesh,
  faceIndices: number[],
  distance: number,
  individual: boolean,
): BlenderMesh {
  const selected = validFaces(mesh, faceIndices);
  if (selected.length === 0) return mesh;
  const next = cloneMesh(mesh);
  if (individual) {
    for (const faceIndex of selected) {
      const face = mesh.faces[faceIndex] as number[];
      const offset = scale(faceNormal(mesh, face), distance);
      const cap = face.map((v) => {
        next.vertices.push(add(mesh.vertices[v] as Vec3, offset));
        return next.vertices.length - 1;
      });
      for (let i = 0; i < face.length; i++) {
        const j = (i + 1) % face.length;
        next.faces.push([face[i] as number, face[j] as number, cap[j] as number, cap[i] as number]);
      }
      next.faces[faceIndex] = cap;
    }
    return next;
  }
  // Region: one offset direction (average normal), shared cap vertices,
  // side walls only on boundary edges of the selected region.
  const avg: Vec3 = [0, 0, 0];
  for (const faceIndex of selected) {
    const n = faceNormal(mesh, mesh.faces[faceIndex] as number[]);
    avg[0] += n[0];
    avg[1] += n[1];
    avg[2] += n[2];
  }
  const offset = scale(normalize(avg), distance);
  const duplicated = new Map<number, number>();
  const duplicate = (v: number) => {
    let copy = duplicated.get(v);
    if (copy === undefined) {
      next.vertices.push(add(mesh.vertices[v] as Vec3, offset));
      copy = next.vertices.length - 1;
      duplicated.set(v, copy);
    }
    return copy;
  };
  const selectedSet = new Set(selected);
  const edgeUse = new Map<string, number>();
  for (const faceIndex of selected) {
    const face = mesh.faces[faceIndex] as number[];
    for (let i = 0; i < face.length; i++) {
      const a = face[i] as number;
      const b = face[(i + 1) % face.length] as number;
      const key = a < b ? `${a}-${b}` : `${b}-${a}`;
      edgeUse.set(key, (edgeUse.get(key) ?? 0) + 1);
    }
  }
  for (const faceIndex of selected) {
    const face = mesh.faces[faceIndex] as number[];
    for (let i = 0; i < face.length; i++) {
      const a = face[i] as number;
      const b = face[(i + 1) % face.length] as number;
      const key = a < b ? `${a}-${b}` : `${b}-${a}`;
      if (edgeUse.get(key) === 1) {
        next.faces.push([a, b, duplicate(b), duplicate(a)]);
      }
    }
    next.faces[faceIndex] = face.map(duplicate);
  }
  void selectedSet;
  return next;
}

function insetFaces(mesh: BlenderMesh, faceIndices: number[], thickness: number): BlenderMesh {
  const next = cloneMesh(mesh);
  for (const faceIndex of validFaces(mesh, faceIndices)) {
    const face = mesh.faces[faceIndex] as number[];
    const centroid = faceCentroid(mesh, face);
    // Apothem: shortest centroid-to-edge distance, so thickness is the
    // real inset distance on regular faces.
    let apothem = Number.POSITIVE_INFINITY;
    for (let i = 0; i < face.length; i++) {
      const a = mesh.vertices[face[i] as number] as Vec3;
      const b = mesh.vertices[face[(i + 1) % face.length] as number] as Vec3;
      const edge = sub(b, a);
      const t = Math.max(
        0,
        Math.min(
          1,
          ((centroid[0] - a[0]) * edge[0] +
            (centroid[1] - a[1]) * edge[1] +
            (centroid[2] - a[2]) * edge[2]) /
            (length(edge) ** 2 || 1),
        ),
      );
      apothem = Math.min(apothem, length(sub(centroid, add(a, scale(edge, t)))));
    }
    const factor = apothem > 0 ? Math.max(0, (apothem - thickness) / apothem) : 0;
    const inner = face.map((v) => {
      const p = mesh.vertices[v] as Vec3;
      next.vertices.push(add(centroid, scale(sub(p, centroid), factor)));
      return next.vertices.length - 1;
    });
    for (let i = 0; i < face.length; i++) {
      const j = (i + 1) % face.length;
      next.faces.push([
        face[i] as number,
        face[j] as number,
        inner[j] as number,
        inner[i] as number,
      ]);
    }
    next.faces[faceIndex] = inner;
  }
  return next;
}

function subdivide(mesh: BlenderMesh, faceIndices?: number[]): BlenderMesh {
  const selected = new Set(
    faceIndices ? validFaces(mesh, faceIndices) : mesh.faces.map((_, i) => i),
  );
  const next = cloneMesh(mesh);
  next.faces = [];
  const midpointCache = new Map<string, number>();
  const midpoint = (a: number, b: number) => {
    const key = a < b ? `${a}-${b}` : `${b}-${a}`;
    let index = midpointCache.get(key);
    if (index === undefined) {
      const pa = mesh.vertices[a] as Vec3;
      const pb = mesh.vertices[b] as Vec3;
      next.vertices.push(scale(add(pa, pb), 0.5));
      index = next.vertices.length - 1;
      midpointCache.set(key, index);
    }
    return index;
  };
  mesh.faces.forEach((face, faceIndex) => {
    if (!selected.has(faceIndex)) {
      next.faces.push([...face]);
      return;
    }
    next.vertices.push(faceCentroid(mesh, face));
    const centre = next.vertices.length - 1;
    for (let i = 0; i < face.length; i++) {
      const a = face[i] as number;
      const b = face[(i + 1) % face.length] as number;
      const prev = face[(i - 1 + face.length) % face.length] as number;
      next.faces.push([a, midpoint(a, b), centre, midpoint(prev, a)]);
    }
  });
  return next;
}

function pokeFaces(mesh: BlenderMesh, faceIndices: number[]): BlenderMesh {
  const selected = new Set(validFaces(mesh, faceIndices));
  const next = cloneMesh(mesh);
  next.faces = [];
  mesh.faces.forEach((face, faceIndex) => {
    if (!selected.has(faceIndex)) {
      next.faces.push([...face]);
      return;
    }
    next.vertices.push(faceCentroid(mesh, face));
    const centre = next.vertices.length - 1;
    for (let i = 0; i < face.length; i++) {
      next.faces.push([face[i] as number, face[(i + 1) % face.length] as number, centre]);
    }
  });
  return next;
}

function triangulate(mesh: BlenderMesh, faceIndices?: number[]): BlenderMesh {
  const selected = new Set(
    faceIndices ? validFaces(mesh, faceIndices) : mesh.faces.map((_, i) => i),
  );
  const next = cloneMesh(mesh);
  next.faces = [];
  mesh.faces.forEach((face, faceIndex) => {
    if (!selected.has(faceIndex) || face.length <= 3) {
      next.faces.push([...face]);
      return;
    }
    for (let i = 1; i < face.length - 1; i++) {
      next.faces.push([face[0] as number, face[i] as number, face[i + 1] as number]);
    }
  });
  return next;
}

function bridgeFaces(mesh: BlenderMesh, faceA: number, faceB: number): BlenderMesh {
  const a = mesh.faces[faceA];
  const b = mesh.faces[faceB];
  if (!a || !b || a.length !== b.length || faceA === faceB) {
    throw new Error('Bridge needs two distinct faces with the same vertex count');
  }
  // Best alignment: rotation + optional reversal minimising total span.
  let best: { ring: number[]; cost: number } | null = null;
  for (const reversed of [false, true]) {
    const source = reversed ? [...b].reverse() : [...b];
    for (let shift = 0; shift < b.length; shift++) {
      const ring = source.map((_, i) => source[(i + shift) % b.length] as number);
      let cost = 0;
      for (let i = 0; i < a.length; i++) {
        cost += length(
          sub(mesh.vertices[a[i] as number] as Vec3, mesh.vertices[ring[i] as number] as Vec3),
        );
      }
      if (!best || cost < best.cost) best = { ring, cost };
    }
  }
  const ring = (best as { ring: number[] }).ring;
  const next = cloneMesh(mesh);
  next.faces = mesh.faces.filter((_, i) => i !== faceA && i !== faceB).map((f) => [...f]);
  for (let i = 0; i < a.length; i++) {
    const j = (i + 1) % a.length;
    next.faces.push([a[i] as number, a[j] as number, ring[j] as number, ring[i] as number]);
  }
  return next;
}

function deleteFaces(mesh: BlenderMesh, faceIndices: number[]): BlenderMesh {
  const selected = new Set(validFaces(mesh, faceIndices));
  const next = cloneMesh(mesh);
  next.faces = mesh.faces.filter((_, i) => !selected.has(i)).map((f) => [...f]);
  return next;
}

function deleteVertices(mesh: BlenderMesh, vertexIndices: number[]): BlenderMesh {
  const removed = new Set(vertexIndices);
  const remap = new Map<number, number>();
  const vertices: Vec3[] = [];
  mesh.vertices.forEach((v, i) => {
    if (!removed.has(i)) {
      remap.set(i, vertices.length);
      vertices.push([...v] as Vec3);
    }
  });
  return {
    vertices,
    faces: mesh.faces
      .filter((face) => face.every((v) => !removed.has(v)))
      .map((face) => face.map((v) => remap.get(v) as number)),
    ...(mesh.shadeSmooth !== undefined ? { shadeSmooth: mesh.shadeSmooth } : {}),
  };
}

function flipNormals(mesh: BlenderMesh, faceIndices?: number[]): BlenderMesh {
  const selected = new Set(
    faceIndices ? validFaces(mesh, faceIndices) : mesh.faces.map((_, i) => i),
  );
  const next = cloneMesh(mesh);
  next.faces = mesh.faces.map((face, i) => (selected.has(i) ? [...face].reverse() : [...face]));
  return next;
}

function signedVolume(mesh: BlenderMesh): number {
  let volume = 0;
  for (const face of mesh.faces) {
    const a = mesh.vertices[face[0] as number] as Vec3;
    for (let i = 1; i < face.length - 1; i++) {
      const b = mesh.vertices[face[i] as number] as Vec3;
      const c = mesh.vertices[face[i + 1] as number] as Vec3;
      volume +=
        (a[0] * (b[1] * c[2] - b[2] * c[1]) +
          a[1] * (b[2] * c[0] - b[0] * c[2]) +
          a[2] * (b[0] * c[1] - b[1] * c[0])) /
        6;
    }
  }
  return volume;
}

function recalculateNormals(mesh: BlenderMesh): BlenderMesh {
  // BFS over shared edges: neighbours must traverse the shared edge in
  // opposite directions; flip when they do not. Then orient outward by
  // signed volume.
  const next = cloneMesh(mesh);
  const edgeFaces = new Map<string, number[]>();
  mesh.faces.forEach((face, faceIndex) => {
    for (let i = 0; i < face.length; i++) {
      const a = face[i] as number;
      const b = face[(i + 1) % face.length] as number;
      const key = a < b ? `${a}-${b}` : `${b}-${a}`;
      edgeFaces.set(key, [...(edgeFaces.get(key) ?? []), faceIndex]);
    }
  });
  const visited = new Set<number>();
  for (let start = 0; start < mesh.faces.length; start++) {
    if (visited.has(start)) continue;
    visited.add(start);
    const queue = [start];
    while (queue.length > 0) {
      const current = queue.pop() as number;
      const face = next.faces[current] as number[];
      for (let i = 0; i < face.length; i++) {
        const a = face[i] as number;
        const b = face[(i + 1) % face.length] as number;
        const key = a < b ? `${a}-${b}` : `${b}-${a}`;
        for (const neighbour of edgeFaces.get(key) ?? []) {
          if (neighbour === current || visited.has(neighbour)) continue;
          const other = next.faces[neighbour] as number[];
          const traversesSame = other.some(
            (v, j) => v === a && other[(j + 1) % other.length] === b,
          );
          if (traversesSame) next.faces[neighbour] = [...other].reverse();
          visited.add(neighbour);
          queue.push(neighbour);
        }
      }
    }
  }
  return signedVolume(next) < 0 ? flipNormals(next) : next;
}

function mergeByDistance(mesh: BlenderMesh, threshold: number): BlenderMesh {
  const remap = new Map<number, number>();
  const vertices: Vec3[] = [];
  mesh.vertices.forEach((v, i) => {
    const existing = vertices.findIndex((kept) => length(sub(kept, v)) <= threshold);
    if (existing >= 0) {
      remap.set(i, existing);
    } else {
      remap.set(i, vertices.length);
      vertices.push([...v] as Vec3);
    }
  });
  const faces: number[][] = [];
  for (const face of mesh.faces) {
    const mapped = face.map((v) => remap.get(v) as number);
    const deduped = mapped.filter((v, i) => v !== mapped[(i + 1) % mapped.length]);
    if (new Set(deduped).size >= 3) faces.push(deduped);
  }
  return {
    vertices,
    faces,
    ...(mesh.shadeSmooth !== undefined ? { shadeSmooth: mesh.shadeSmooth } : {}),
  };
}

function transformVertices(
  mesh: BlenderMesh,
  vertexIndices: number[],
  translation: Vec3,
  proportionalRadius = 0,
  falloff: 'smooth' | 'linear' | 'constant' | 'sharp' = 'smooth',
): BlenderMesh {
  const selected = new Set(vertexIndices.filter((i) => i >= 0 && i < mesh.vertices.length));
  const next = cloneMesh(mesh);
  const weight = (distance: number) => {
    if (proportionalRadius <= 0) return distance === 0 ? 1 : 0;
    const t = Math.max(0, 1 - distance / proportionalRadius);
    switch (falloff) {
      case 'constant':
        return distance <= proportionalRadius ? 1 : 0;
      case 'linear':
        return t;
      case 'sharp':
        return t * t;
      default:
        return t * t * (3 - 2 * t);
    }
  };
  mesh.vertices.forEach((v, i) => {
    if (selected.has(i)) {
      next.vertices[i] = add(v, translation);
      return;
    }
    if (proportionalRadius <= 0) return;
    let nearest = Number.POSITIVE_INFINITY;
    for (const s of selected) {
      nearest = Math.min(nearest, length(sub(v, mesh.vertices[s] as Vec3)));
    }
    const w = weight(nearest);
    if (w > 0) next.vertices[i] = add(v, scale(translation, w));
  });
  return next;
}

function smoothVertices(
  mesh: BlenderMesh,
  vertexIndices: number[] | undefined,
  factor: number,
  repeat: number,
): BlenderMesh {
  const selected = vertexIndices
    ? new Set(vertexIndices.filter((i) => i >= 0 && i < mesh.vertices.length))
    : null;
  const neighbours = new Map<number, Set<number>>();
  for (const [a, b] of meshEdges(mesh)) {
    neighbours.set(a, (neighbours.get(a) ?? new Set()).add(b));
    neighbours.set(b, (neighbours.get(b) ?? new Set()).add(a));
  }
  let current = cloneMesh(mesh);
  for (let pass = 0; pass < Math.max(1, repeat); pass++) {
    const next = cloneMesh(current);
    current.vertices.forEach((v, i) => {
      if (selected && !selected.has(i)) return;
      const around = [...(neighbours.get(i) ?? [])];
      if (around.length === 0) return;
      const avg: Vec3 = [0, 0, 0];
      for (const n of around) {
        const p = current.vertices[n] as Vec3;
        avg[0] += p[0];
        avg[1] += p[1];
        avg[2] += p[2];
      }
      next.vertices[i] = add(v, scale(sub(scale(avg, 1 / around.length), v), factor));
    });
    current = next;
  }
  return current;
}

function mirror(mesh: BlenderMesh, axis: 0 | 1 | 2, mergeThreshold = 0.0001): BlenderMesh {
  const offset = mesh.vertices.length;
  const mirrored: BlenderMesh = {
    vertices: [
      ...mesh.vertices.map((v) => [...v] as Vec3),
      ...mesh.vertices.map((v) => {
        const copy = [...v] as Vec3;
        copy[axis] = -copy[axis];
        return copy;
      }),
    ],
    faces: [
      ...mesh.faces.map((f) => [...f]),
      ...mesh.faces.map((f) => f.map((v) => v + offset).reverse()),
    ],
    ...(mesh.shadeSmooth !== undefined ? { shadeSmooth: mesh.shadeSmooth } : {}),
  };
  return mergeByDistance(mirrored, mergeThreshold);
}

export function applyMeshOperator(mesh: BlenderMesh, operator: MeshOperator): BlenderMesh {
  switch (operator.type) {
    case 'extrudeFaces':
      return extrudeFaces(mesh, operator.faceIndices, operator.distance, !!operator.individual);
    case 'insetFaces':
      return insetFaces(mesh, operator.faceIndices, operator.thickness);
    case 'subdivide':
      return subdivide(mesh, operator.faceIndices);
    case 'pokeFaces':
      return pokeFaces(mesh, operator.faceIndices);
    case 'triangulate':
      return triangulate(mesh, operator.faceIndices);
    case 'bridgeFaces':
      return bridgeFaces(mesh, operator.faceA, operator.faceB);
    case 'deleteFaces':
      return deleteFaces(mesh, operator.faceIndices);
    case 'deleteVertices':
      return deleteVertices(mesh, operator.vertexIndices);
    case 'flipNormals':
      return flipNormals(mesh, operator.faceIndices);
    case 'recalculateNormals':
      return recalculateNormals(mesh);
    case 'mergeByDistance':
      return mergeByDistance(mesh, operator.threshold);
    case 'transformVertices':
      return transformVertices(
        mesh,
        operator.vertexIndices,
        operator.translation,
        operator.proportionalRadius ?? 0,
        operator.falloff ?? 'smooth',
      );
    case 'smoothVertices':
      return smoothVertices(mesh, operator.vertexIndices, operator.factor, operator.repeat);
    case 'mirror':
      return mirror(mesh, operator.axis, operator.mergeThreshold);
    case 'shadeSmooth':
      return { ...cloneMesh(mesh), shadeSmooth: operator.smooth };
    case 'bevelEdges':
      return bevelEdges(mesh, operator.edges, operator);
    case 'loopCut':
      return loopCut(mesh, operator.edge, operator);
    case 'bevelVertices':
      return bevelVertices(mesh, operator.vertexIndices, operator);
    case 'knifeCut':
      return knifeCut(mesh, operator);
    case 'bisect':
      return bisectMesh(mesh, operator);
  }
}

export interface MeshStatistics {
  vertices: number;
  edges: number;
  faces: number;
  triangles: number;
  ngons: number;
  area: number;
  volume: number;
  nonManifoldEdges: number;
  looseVertices: number;
}

export function meshStatistics(mesh: BlenderMesh): MeshStatistics {
  const edgeUse = new Map<string, number>();
  const used = new Set<number>();
  let area = 0;
  let triangles = 0;
  let ngons = 0;
  for (const face of mesh.faces) {
    triangles += face.length - 2;
    if (face.length > 4) ngons++;
    const a = mesh.vertices[face[0] as number] as Vec3;
    for (let i = 1; i < face.length - 1; i++) {
      const b = mesh.vertices[face[i] as number] as Vec3;
      const c = mesh.vertices[face[i + 1] as number] as Vec3;
      area += length(cross(sub(b, a), sub(c, a))) / 2;
    }
    for (let i = 0; i < face.length; i++) {
      const from = face[i] as number;
      const to = face[(i + 1) % face.length] as number;
      used.add(from);
      const key = from < to ? `${from}-${to}` : `${to}-${from}`;
      edgeUse.set(key, (edgeUse.get(key) ?? 0) + 1);
    }
  }
  return {
    vertices: mesh.vertices.length,
    edges: edgeUse.size,
    faces: mesh.faces.length,
    triangles,
    ngons,
    area,
    volume: Math.abs(signedVolume(mesh)),
    nonManifoldEdges: [...edgeUse.values()].filter((count) => count !== 2).length,
    looseVertices: mesh.vertices.length - used.size,
  };
}
