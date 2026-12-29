/** Part 1 of 3 — split from ../uv-unwrap.ts; entry re-exports all parts. */
import { faceNormal } from '../mesh-geometry';
import type { BlenderMesh, BlenderUvData, BlenderUvMap, Vec2, Vec3 } from '../scene-types';

export type UvUnwrapMethod =
  | 'unwrap'
  | 'smart'
  | 'cube'
  | 'cylinder'
  | 'sphere'
  | 'projectView'
  | 'lightmap'
  | 'followActiveQuads'
  | 'reset';

export interface UvUnwrapOptions {
  /** Smart project / seam-from-sharp angle limit, degrees. */
  angleLimitDeg?: number | undefined;
  /** Island packing margin in UV units. */
  margin?: number | undefined;
  /** Pack islands into 0..1 after unwrapping (default true). */
  pack?: boolean | undefined;
  /** Allow 90° rotation while packing. */
  rotatePack?: boolean | undefined;
  /** Project-from-view axis: 0=x, 1=y, 2=z (default z). */
  viewAxis?: 0 | 1 | 2 | undefined;
  /** Follow-active-quads seed face. */
  activeFace?: number | undefined;
  /** UDIM tile number (1001 = origin tile) for packing offset. */
  udimTile?: number | undefined;
}

export type UvMapOperator =
  'add' | 'remove' | 'rename' | 'duplicate' | 'setActive' | 'setRender' | 'copyToActive';

export type UvSeamOperator = 'mark' | 'clear' | 'clearAll' | 'fromSharp' | 'fromUvIslands';

export type UvEditOperator =
  | 'pack'
  | 'averageIslandScale'
  | 'minimizeStretch'
  | 'alignX'
  | 'alignY'
  | 'alignAuto'
  | 'weld'
  | 'stitch'
  | 'mirrorX'
  | 'mirrorY'
  | 'rotate90'
  | 'flipX'
  | 'flipY'
  | 'sortIslands'
  | 'snapPixels'
  | 'snapGrid'
  | 'pinAll'
  | 'unpinAll'
  | 'transform';

export interface UvEditOptions {
  margin?: number | undefined;
  rotatePack?: boolean | undefined;
  udimTile?: number | undefined;
  iterations?: number | undefined;
  /** Minimize-stretch blend 0..1 (default 0.5). */
  blend?: number | undefined;
  /** Weld distance in UV units. */
  distance?: number | undefined;
  /** Snap-pixels texture resolution. */
  resolution?: number | undefined;
  /** Snap-grid step in UV units. */
  step?: number | undefined;
  /** Restrict island operators to one island index. */
  island?: number | undefined;
  /** Transform operator deltas (island or whole map). */
  move?: Vec2 | undefined;
  rotateDeg?: number | undefined;
  scale?: Vec2 | undefined;
}

export const EPS = 1e-9;
export const edgeKey = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);
export const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, Number.isFinite(value) ? value : min));

export function cloneMesh(mesh: BlenderMesh): BlenderMesh {
  return structuredClone(mesh);
}

/** Repair UV data alignment: every map gets one UV per face corner,
 * indices clamp into range, seams dedupe + sort. Creates a default
 * "UVMap" (reset layout) when absent. */
export function normalizeUvData(mesh: BlenderMesh): BlenderUvData {
  const raw = mesh.uv;
  const maps: BlenderUvMap[] = (raw?.maps?.length ? raw.maps : [{ name: 'UVMap', uvs: [] }]).map(
    (map, mapIndex) => ({
      name: (map.name ?? '').trim() || `UVMap${mapIndex === 0 ? '' : `.${mapIndex}`}`,
      uvs: mesh.faces.map((face, faceIndex) =>
        face.map((_, corner) => {
          const uv = map.uvs?.[faceIndex]?.[corner];
          return [
            Number.isFinite(uv?.[0]) ? (uv as Vec2)[0] : 0,
            Number.isFinite(uv?.[1]) ? (uv as Vec2)[1] : 0,
          ] as Vec2;
        }),
      ),
      pinned: mesh.faces.map((face, faceIndex) =>
        face.map((_, corner) => map.pinned?.[faceIndex]?.[corner] === true),
      ),
    }),
  );
  const seamSet = new Set<string>();
  const seams: Array<[number, number]> = [];
  for (const seam of raw?.seams ?? []) {
    const [a, b] = seam;
    if (
      !Number.isInteger(a) ||
      !Number.isInteger(b) ||
      a === b ||
      a < 0 ||
      b < 0 ||
      a >= mesh.vertices.length ||
      b >= mesh.vertices.length
    )
      continue;
    const pair: [number, number] = a < b ? [a, b] : [b, a];
    const key = edgeKey(pair[0], pair[1]);
    if (!seamSet.has(key)) {
      seamSet.add(key);
      seams.push(pair);
    }
  }
  seams.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  return {
    maps,
    activeIndex: clamp(Math.round(raw?.activeIndex ?? 0), 0, maps.length - 1),
    renderIndex: clamp(Math.round(raw?.renderIndex ?? 0), 0, maps.length - 1),
    seams,
  };
}

export function withUv(mesh: BlenderMesh): {
  result: BlenderMesh;
  data: BlenderUvData;
  map: BlenderUvMap;
} {
  const result = cloneMesh(mesh);
  result.uv = normalizeUvData(result);
  return { result, data: result.uv, map: result.uv.maps[result.uv.activeIndex] as BlenderUvMap };
}

/** Face adjacency: for each face, neighbours across each edge with
 * the shared vertex pair. */
export interface FaceNeighbour {
  face: number;
  a: number;
  b: number;
}
export function faceNeighbours(mesh: BlenderMesh): FaceNeighbour[][] {
  const byEdge = new Map<string, Array<{ face: number; a: number; b: number }>>();
  mesh.faces.forEach((face, faceIndex) => {
    for (let i = 0; i < face.length; i++) {
      const a = face[i] as number;
      const b = face[(i + 1) % face.length] as number;
      const key = edgeKey(a, b);
      const list = byEdge.get(key) ?? [];
      list.push({ face: faceIndex, a, b });
      byEdge.set(key, list);
    }
  });
  const neighbours: FaceNeighbour[][] = mesh.faces.map(() => []);
  for (const list of byEdge.values()) {
    for (const entry of list) {
      for (const other of list) {
        if (other.face !== entry.face)
          neighbours[entry.face]?.push({ face: other.face, a: entry.a, b: entry.b });
      }
    }
  }
  return neighbours;
}

/** Islands by topology: faces connected across non-seam edges. */
export function seamIslands(mesh: BlenderMesh, seams: Array<[number, number]>): number[][] {
  const seamSet = new Set(seams.map(([a, b]) => edgeKey(a, b)));
  const neighbours = faceNeighbours(mesh);
  const seen = new Array<boolean>(mesh.faces.length).fill(false);
  const islands: number[][] = [];
  for (let start = 0; start < mesh.faces.length; start++) {
    if (seen[start]) continue;
    const island: number[] = [];
    const queue = [start];
    seen[start] = true;
    while (queue.length) {
      const face = queue.pop() as number;
      island.push(face);
      for (const neighbour of neighbours[face] ?? []) {
        if (seamSet.has(edgeKey(neighbour.a, neighbour.b))) continue;
        if (!seen[neighbour.face]) {
          seen[neighbour.face] = true;
          queue.push(neighbour.face);
        }
      }
    }
    islands.push(island.sort((x, y) => x - y));
  }
  return islands;
}

/** Islands by UV connectivity: shared edge whose corner UVs match
 * on both faces (what packing/editing sees). */
export function uvIslands(mesh: BlenderMesh, map: BlenderUvMap): number[][] {
  const neighbours = faceNeighbours(mesh);
  const cornerUv = (face: number, vertex: number): Vec2 => {
    const corner = (mesh.faces[face] as number[]).indexOf(vertex);
    return map.uvs[face]?.[corner] ?? [0, 0];
  };
  const matches = (from: number, to: number, a: number, b: number) => {
    const pairs: Array<[Vec2, Vec2]> = [
      [cornerUv(from, a), cornerUv(to, a)],
      [cornerUv(from, b), cornerUv(to, b)],
    ];
    return pairs.every(([x, y]) => Math.abs(x[0] - y[0]) < 1e-6 && Math.abs(x[1] - y[1]) < 1e-6);
  };
  const seen = new Array<boolean>(mesh.faces.length).fill(false);
  const islands: number[][] = [];
  for (let start = 0; start < mesh.faces.length; start++) {
    if (seen[start]) continue;
    const island: number[] = [];
    const queue = [start];
    seen[start] = true;
    while (queue.length) {
      const face = queue.pop() as number;
      island.push(face);
      for (const neighbour of neighbours[face] ?? []) {
        if (seen[neighbour.face]) continue;
        if (matches(face, neighbour.face, neighbour.a, neighbour.b)) {
          seen[neighbour.face] = true;
          queue.push(neighbour.face);
        }
      }
    }
    islands.push(island.sort((x, y) => x - y));
  }
  return islands;
}

export function islandBounds(map: BlenderUvMap, island: number[]) {
  let minU = Infinity;
  let minV = Infinity;
  let maxU = -Infinity;
  let maxV = -Infinity;
  for (const face of island)
    for (const [u, v] of map.uvs[face] ?? []) {
      minU = Math.min(minU, u);
      minV = Math.min(minV, v);
      maxU = Math.max(maxU, u);
      maxV = Math.max(maxV, v);
    }
  if (!Number.isFinite(minU)) return { minU: 0, minV: 0, maxU: 0, maxV: 0, width: 0, height: 0 };
  return { minU, minV, maxU, maxV, width: maxU - minU, height: maxV - minV };
}

export function translateIsland(map: BlenderUvMap, island: number[], du: number, dv: number) {
  for (const face of island)
    map.uvs[face] = (map.uvs[face] as Vec2[]).map(([u, v]) => [u + du, v + dv] as Vec2);
}

/** Shelf-pack islands into the unit square (scaled to fit), with
 * margin, optional 90° rotation, UDIM tile offset. Island shapes
 * and relative scale are preserved. */
export function packUvIslands(
  mesh: BlenderMesh,
  map: BlenderUvMap,
  options: UvEditOptions = {},
  islandsOverride?: number[][],
): void {
  const margin = clamp(options.margin ?? 0.01, 0, 0.25);
  const islands = islandsOverride ?? uvIslands(mesh, map);
  if (islands.length === 0) return;
  const boxes = islands.map((island) => ({ island, bounds: islandBounds(map, island) }));
  // Normalise so the widest island fits the unit width, then shelf
  // pack; if shelves overflow vertically, rescale everything down.
  const maxWidth = Math.max(...boxes.map((box) => box.bounds.width), EPS);
  let scale = (1 - margin * 2) / maxWidth;
  const layout = (factor: number) => {
    let x = margin;
    let y = margin;
    let shelfHeight = 0;
    const placed = boxes.map((box) => {
      const width = box.bounds.width * factor;
      const height = box.bounds.height * factor;
      if (x + width > 1 - margin && x > margin) {
        x = margin;
        y += shelfHeight + margin;
        shelfHeight = 0;
      }
      const at = { x, y };
      x += width + margin;
      shelfHeight = Math.max(shelfHeight, height);
      return at;
    });
    return { placed, totalHeight: y + shelfHeight + margin };
  };
  let { placed, totalHeight } = layout(scale);
  if (totalHeight > 1) {
    scale *= 1 / totalHeight;
    ({ placed, totalHeight } = layout(scale));
  }
  const tile = Math.round(options.udimTile ?? 1001);
  const tileU = (((tile - 1001) % 10) + 10) % 10;
  const tileV = Math.floor((tile - 1001) / 10);
  boxes.forEach((box, index) => {
    const at = placed[index] as { x: number; y: number };
    const rotate =
      options.rotatePack === true && box.bounds.height > box.bounds.width && boxes.length > 1;
    for (const face of box.island) {
      map.uvs[face] = (map.uvs[face] as Vec2[]).map(([u, v]) => {
        let localU = (u - box.bounds.minU) * scale;
        let localV = (v - box.bounds.minV) * scale;
        if (rotate) {
          const height = box.bounds.height * scale;
          [localU, localV] = [height - localV, localU];
        }
        return [tileU + at.x + localU, tileV + at.y + localV] as Vec2;
      });
    }
  });
}

export const sub3 = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot3 = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross3 = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const length3 = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
export const normalize3 = (a: Vec3): Vec3 => {
  const len = length3(a) || 1;
  return [a[0] / len, a[1] / len, a[2] / len];
};

/** Place one face rigidly in 2D (shape preserved exactly). */
export function flattenFace(mesh: BlenderMesh, face: number[]): Map<number, Vec2> {
  const points = face.map((v) => mesh.vertices[v] as Vec3);
  const origin = points[0] as Vec3;
  const xAxis = normalize3(sub3(points[1] as Vec3, origin));
  const normal = faceNormal(mesh, face);
  const yAxis = cross3(normal, xAxis);
  const placed = new Map<number, Vec2>();
  face.forEach((vertex, corner) => {
    const rel = sub3(points[corner] as Vec3, origin);
    placed.set(vertex, [dot3(rel, xAxis), dot3(rel, yAxis)]);
  });
  return placed;
}

/** Rigidly unfold one seam island: BFS across non-seam edges,
 * rotating each neighbour face around the shared edge into the
 * plane (distances to the edge endpoints preserved). */
export function unfoldIsland(
  mesh: BlenderMesh,
  island: number[],
  neighbours: FaceNeighbour[][],
  seamSet: Set<string>,
  map: BlenderUvMap,
) {
  const inIsland = new Set(island);
  const placedFaces = new Set<number>();
  const root = island[0] as number;
  const rootPlaced = flattenFace(mesh, mesh.faces[root] as number[]);
  const writeFace = (face: number, placed: Map<number, Vec2>) => {
    map.uvs[face] = (mesh.faces[face] as number[]).map(
      (vertex) => placed.get(vertex) ?? ([0, 0] as Vec2),
    );
    placedFaces.add(face);
  };
  writeFace(root, rootPlaced);
  const queue = [root];
  while (queue.length) {
    const face = queue.shift() as number;
    for (const neighbour of neighbours[face] ?? []) {
      if (!inIsland.has(neighbour.face) || placedFaces.has(neighbour.face)) continue;
      if (seamSet.has(edgeKey(neighbour.a, neighbour.b))) continue;
      const cornerOf = (f: number, vertex: number) => (mesh.faces[f] as number[]).indexOf(vertex);
      const uvA = map.uvs[face]?.[cornerOf(face, neighbour.a)] as Vec2;
      const uvB = map.uvs[face]?.[cornerOf(face, neighbour.b)] as Vec2;
      const edge: Vec2 = [uvB[0] - uvA[0], uvB[1] - uvA[1]];
      const edgeLength = Math.hypot(edge[0], edge[1]) || EPS;
      const along: Vec2 = [edge[0] / edgeLength, edge[1] / edgeLength];
      const perp: Vec2 = [-along[1], along[0]];
      // Current face centroid side; the unfolded neighbour lands on
      // the opposite side of the shared edge.
      const centroid: Vec2 = [0, 0];
      for (const uv of map.uvs[face] ?? []) {
        centroid[0] += uv[0];
        centroid[1] += uv[1];
      }
      const count = (mesh.faces[face] as number[]).length;
      centroid[0] /= count;
      centroid[1] /= count;
      const side =
        Math.sign(edge[0] * (centroid[1] - uvA[1]) - edge[1] * (centroid[0] - uvA[0])) || 1;
      const posA = mesh.vertices[neighbour.a] as Vec3;
      const posB = mesh.vertices[neighbour.b] as Vec3;
      const placed = new Map<number, Vec2>();
      placed.set(neighbour.a, uvA);
      placed.set(neighbour.b, uvB);
      for (const vertex of mesh.faces[neighbour.face] as number[]) {
        if (placed.has(vertex)) continue;
        const pos = mesh.vertices[vertex] as Vec3;
        const distA = length3(sub3(pos, posA));
        const distB = length3(sub3(pos, posB));
        const x = (distA * distA - distB * distB + edgeLength * edgeLength) / (2 * edgeLength);
        const h = Math.sqrt(Math.max(0, distA * distA - x * x));
        placed.set(vertex, [
          uvA[0] + along[0] * x - perp[0] * h * side,
          uvA[1] + along[1] * x - perp[1] * h * side,
        ]);
      }
      writeFace(neighbour.face, placed);
      queue.push(neighbour.face);
    }
  }
  // Faces unreachable through non-seam edges inside the island
  // (non-manifold) flatten independently.
  for (const face of island) {
    if (!placedFaces.has(face)) writeFace(face, flattenFace(mesh, mesh.faces[face] as number[]));
  }
}

export function projectPlanar(mesh: BlenderMesh, faces: number[], map: BlenderUvMap) {
  const normal: Vec3 = [0, 0, 0];
  for (const face of faces) {
    const n = faceNormal(mesh, mesh.faces[face] as number[]);
    normal[0] += n[0];
    normal[1] += n[1];
    normal[2] += n[2];
  }
  const axis = normalize3(normal);
  const helper: Vec3 = Math.abs(axis[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const uAxis = normalize3(cross3(helper, axis));
  const vAxis = cross3(axis, uAxis);
  for (const face of faces) {
    map.uvs[face] = (mesh.faces[face] as number[]).map((vertex) => {
      const pos = mesh.vertices[vertex] as Vec3;
      return [dot3(pos, uAxis), dot3(pos, vAxis)] as Vec2;
    });
  }
}

export function meshBounds(mesh: BlenderMesh) {
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const vertex of mesh.vertices)
    for (let axis = 0; axis < 3; axis++) {
      min[axis] = Math.min(min[axis] as number, vertex[axis] as number);
      max[axis] = Math.max(max[axis] as number, vertex[axis] as number);
    }
  return {
    min,
    max,
    size: sub3(max, min),
    center: [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2] as Vec3,
  };
}

/** Generated coordinates fallback: per-vertex bounding-box
 * normalised position (Blender's Generated texture coordinate). */
export function generatedCoordinates(mesh: BlenderMesh): Vec3[] {
  const { min, size } = meshBounds(mesh);
  return mesh.vertices.map(
    (vertex) =>
      [0, 1, 2].map((axis) =>
        (size[axis] as number) > EPS
          ? ((vertex[axis] as number) - (min[axis] as number)) / (size[axis] as number)
          : 0.5,
      ) as Vec3,
  );
}
