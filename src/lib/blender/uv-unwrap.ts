import { faceNormal } from './mesh-geometry';
import type { BlenderMesh, BlenderUvData, BlenderUvMap, Vec2, Vec3 } from './scene-types';

/** UV unwrapping & editing engine (slice 20, parity §7). Pure and
 * deterministic; runs server-side through blender.uv* procedures
 * (auto-MCP), the panel UV editor is a view over the same data.
 *
 * Data: mesh.uv.maps[i].uvs[face][corner]; seams are mesh-level
 * sorted vertex pairs shared by every map (Blender semantics).
 * Unwrap rigidly unfolds each seam island face by face (exact for
 * developable surfaces, angle-preserving per face); smart project
 * clusters by normal angle. Islands for packing/editing derive
 * from UV connectivity (shared edge + matching corner UVs). */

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

const EPS = 1e-9;
const edgeKey = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);
const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, Number.isFinite(value) ? value : min));

function cloneMesh(mesh: BlenderMesh): BlenderMesh {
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

function withUv(mesh: BlenderMesh): {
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
interface FaceNeighbour {
  face: number;
  a: number;
  b: number;
}
function faceNeighbours(mesh: BlenderMesh): FaceNeighbour[][] {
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

function islandBounds(map: BlenderUvMap, island: number[]) {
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

function translateIsland(map: BlenderUvMap, island: number[], du: number, dv: number) {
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

const sub3 = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot3 = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const length3 = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
const normalize3 = (a: Vec3): Vec3 => {
  const len = length3(a) || 1;
  return [a[0] / len, a[1] / len, a[2] / len];
};

/** Place one face rigidly in 2D (shape preserved exactly). */
function flattenFace(mesh: BlenderMesh, face: number[]): Map<number, Vec2> {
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
function unfoldIsland(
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

function projectPlanar(mesh: BlenderMesh, faces: number[], map: BlenderUvMap) {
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

function meshBounds(mesh: BlenderMesh) {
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

export function unwrapMesh(
  mesh: BlenderMesh,
  method: UvUnwrapMethod,
  options: UvUnwrapOptions = {},
): BlenderMesh {
  const { result, data, map } = withUv(mesh);
  const neighbours = faceNeighbours(result);
  const seamSet = new Set(data.seams.map(([a, b]) => edgeKey(a, b)));
  const angleLimit = ((options.angleLimitDeg ?? 66) * Math.PI) / 180;
  switch (method) {
    case 'reset':
      result.faces.forEach((face, faceIndex) => {
        map.uvs[faceIndex] = face.map((_, corner) => {
          const angle = (corner / face.length) * Math.PI * 2;
          return [0.5 + 0.5 * Math.cos(angle), 0.5 + 0.5 * Math.sin(angle)] as Vec2;
        });
      });
      return result;
    case 'unwrap': {
      for (const island of seamIslands(result, data.seams))
        unfoldIsland(result, island, neighbours, seamSet, map);
      break;
    }
    case 'smart': {
      const seen = new Array<boolean>(result.faces.length).fill(false);
      for (let start = 0; start < result.faces.length; start++) {
        if (seen[start]) continue;
        const cluster: number[] = [];
        const queue = [start];
        seen[start] = true;
        while (queue.length) {
          const face = queue.pop() as number;
          cluster.push(face);
          const normal = faceNormal(result, result.faces[face] as number[]);
          for (const neighbour of neighbours[face] ?? []) {
            if (seen[neighbour.face]) continue;
            const other = faceNormal(result, result.faces[neighbour.face] as number[]);
            if (Math.acos(clamp(dot3(normal, other), -1, 1)) <= angleLimit) {
              seen[neighbour.face] = true;
              queue.push(neighbour.face);
            }
          }
        }
        projectPlanar(result, cluster, map);
      }
      break;
    }
    case 'cube': {
      result.faces.forEach((face, faceIndex) => {
        const normal = faceNormal(result, face);
        const dominant = [0, 1, 2].reduce((best, axis) =>
          Math.abs(normal[axis] as number) > Math.abs(normal[best] as number) ? axis : best,
        );
        const [uAxis, vAxis] = [0, 1, 2].filter((axis) => axis !== dominant) as [number, number];
        map.uvs[faceIndex] = face.map((vertex) => {
          const pos = result.vertices[vertex] as Vec3;
          return [pos[uAxis] as number, pos[vAxis] as number] as Vec2;
        });
      });
      // Adjacent cube faces share projected edge coordinates, so
      // pack each face as its own island (Blender cube projection
      // yields one island per face).
      if (options.pack !== false)
        packUvIslands(
          result,
          map,
          { margin: options.margin, rotatePack: options.rotatePack, udimTile: options.udimTile },
          result.faces.map((_, faceIndex) => [faceIndex]),
        );
      return result;
    }
    case 'cylinder':
    case 'sphere': {
      const { center, size } = meshBounds(result);
      const height = Math.max(size[1], EPS);
      result.faces.forEach((face, faceIndex) => {
        map.uvs[faceIndex] = face.map((vertex) => {
          const pos = result.vertices[vertex] as Vec3;
          const rel = sub3(pos, center);
          const theta = Math.atan2(rel[2], rel[0]);
          const u = theta / (Math.PI * 2) + 0.5;
          const v =
            method === 'cylinder'
              ? rel[1] / height + 0.5
              : Math.acos(clamp(rel[1] / (length3(rel) || EPS), -1, 1)) / Math.PI;
          return [u, method === 'sphere' ? 1 - v : v] as Vec2;
        });
      });
      // Fix wrap-around faces spanning the atan2 seam.
      result.faces.forEach((_face, faceIndex) => {
        const uvs = map.uvs[faceIndex] as Vec2[];
        const us = uvs.map(([u]) => u);
        if (Math.max(...us) - Math.min(...us) > 0.5)
          map.uvs[faceIndex] = uvs.map(([u, v]) => [u < 0.5 ? u + 1 : u, v] as Vec2);
      });
      // Axis vertices (caps/poles) take the mean u of their face.
      result.faces.forEach((face, faceIndex) => {
        const uvs = map.uvs[faceIndex] as Vec2[];
        face.forEach((vertex, corner) => {
          const rel = sub3(result.vertices[vertex] as Vec3, center);
          if (Math.hypot(rel[0], rel[2]) > EPS) return;
          const others = uvs.filter((_, index) => index !== corner);
          if (others.length)
            uvs[corner] = [
              others.reduce((sum, [u]) => sum + u, 0) / others.length,
              (uvs[corner] as Vec2)[1],
            ];
        });
      });
      return result;
    }
    case 'projectView': {
      const axis = options.viewAxis ?? 2;
      const [uAxis, vAxis] = [0, 1, 2].filter((a) => a !== axis) as [number, number];
      const { min, size } = meshBounds(result);
      result.faces.forEach((face, faceIndex) => {
        map.uvs[faceIndex] = face.map((vertex) => {
          const pos = result.vertices[vertex] as Vec3;
          return [
            ((pos[uAxis] as number) - (min[uAxis] as number)) /
              Math.max(size[uAxis] as number, EPS),
            ((pos[vAxis] as number) - (min[vAxis] as number)) /
              Math.max(size[vAxis] as number, EPS),
          ] as Vec2;
        });
      });
      return result;
    }
    case 'lightmap': {
      const columns = Math.max(1, Math.ceil(Math.sqrt(result.faces.length)));
      const cell = 1 / columns;
      const margin = clamp(options.margin ?? 0.01, 0, 0.4) * cell;
      result.faces.forEach((face, faceIndex) => {
        const placed = flattenFace(result, face);
        const points = [...placed.values()];
        const minU = Math.min(...points.map(([u]) => u));
        const minV = Math.min(...points.map(([, v]) => v));
        const width = Math.max(...points.map(([u]) => u)) - minU || EPS;
        const height = Math.max(...points.map(([, v]) => v)) - minV || EPS;
        const fit = Math.min((cell - margin * 2) / width, (cell - margin * 2) / height);
        const originU = (faceIndex % columns) * cell + margin;
        const originV = Math.floor(faceIndex / columns) * cell + margin;
        map.uvs[faceIndex] = face.map((vertex) => {
          const uv = placed.get(vertex) as Vec2;
          return [originU + (uv[0] - minU) * fit, originV + (uv[1] - minV) * fit] as Vec2;
        });
      });
      return result;
    }
    case 'followActiveQuads': {
      const active = clamp(
        Math.round(options.activeFace ?? 0),
        0,
        Math.max(0, result.faces.length - 1),
      );
      // Grid-walk quad strips from the active face: each quad gets
      // unit-square UVs offset by its grid coordinate; non-quad or
      // unreachable faces fall back to planar projection + pack.
      const grid = new Map<number, [number, number]>();
      const orientation = new Map<number, number>();
      grid.set(active, [0, 0]);
      orientation.set(active, 0);
      const queue = [active];
      const edgeDirection = (face: number[], a: number, b: number) => {
        const index = face.indexOf(a);
        return face[(index + 1) % face.length] === b ? index : -1;
      };
      while (queue.length) {
        const face = queue.shift() as number;
        const faceVerts = result.faces[face] as number[];
        if (faceVerts.length !== 4) continue;
        const [gx, gy] = grid.get(face) as [number, number];
        const rot = orientation.get(face) as number;
        for (const neighbour of neighbours[face] ?? []) {
          if (grid.has(neighbour.face)) continue;
          const neighbourVerts = result.faces[neighbour.face] as number[];
          if (neighbourVerts.length !== 4) continue;
          if (seamSet.has(edgeKey(neighbour.a, neighbour.b))) continue;
          const side = edgeDirection(faceVerts, neighbour.a, neighbour.b);
          if (side < 0) continue;
          const localSide = (side + rot) % 4;
          const delta: Array<[number, number]> = [
            [0, -1],
            [1, 0],
            [0, 1],
            [-1, 0],
          ];
          const [dx, dy] = delta[localSide] as [number, number];
          // Neighbour rotation: its shared edge must face back.
          const neighbourSide = edgeDirection(neighbourVerts, neighbour.b, neighbour.a);
          if (neighbourSide < 0) continue;
          const neighbourRot = (((localSide + 2 - neighbourSide) % 4) + 4) % 4;
          grid.set(neighbour.face, [gx + dx, gy + dy]);
          orientation.set(neighbour.face, neighbourRot);
          queue.push(neighbour.face);
        }
      }
      const unit: Vec2[] = [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ];
      result.faces.forEach((face, faceIndex) => {
        const cellAt = grid.get(faceIndex);
        if (cellAt && face.length === 4) {
          const rot = orientation.get(faceIndex) as number;
          map.uvs[faceIndex] = face.map((_, corner) => {
            const uv = unit[(corner + rot) % 4] as Vec2;
            return [cellAt[0] + uv[0], cellAt[1] + uv[1]] as Vec2;
          });
        } else {
          projectPlanar(result, [faceIndex], map);
          const bounds = islandBounds(map, [faceIndex]);
          translateIsland(map, [faceIndex], -bounds.minU + 100, -bounds.minV);
        }
      });
      break;
    }
  }
  if (options.pack !== false)
    packUvIslands(result, map, {
      margin: options.margin,
      rotatePack: options.rotatePack,
      udimTile: options.udimTile,
    });
  return result;
}

export function applyUvMapOperator(
  mesh: BlenderMesh,
  operator: UvMapOperator,
  options: { name?: string | undefined; index?: number | undefined } = {},
): BlenderMesh {
  const { result, data } = withUv(mesh);
  const uniqueName = (base: string) => {
    let name = base.trim() || 'UVMap';
    let suffix = 1;
    while (data.maps.some((map) => map.name === name)) name = `${base}.${suffix++}`;
    return name;
  };
  const index = clamp(Math.round(options.index ?? data.activeIndex), 0, data.maps.length - 1);
  switch (operator) {
    case 'add': {
      const map: BlenderUvMap = {
        name: uniqueName(options.name ?? 'UVMap'),
        uvs: result.faces.map((face) => face.map(() => [0, 0] as Vec2)),
        pinned: result.faces.map((face) => face.map(() => false)),
      };
      data.maps.push(map);
      data.activeIndex = data.maps.length - 1;
      break;
    }
    case 'duplicate': {
      const source = data.maps[index] as BlenderUvMap;
      data.maps.push({
        name: uniqueName(options.name ?? source.name),
        uvs: structuredClone(source.uvs),
        pinned: structuredClone(source.pinned),
      });
      data.activeIndex = data.maps.length - 1;
      break;
    }
    case 'remove': {
      if (data.maps.length <= 1) break;
      data.maps.splice(index, 1);
      data.activeIndex = clamp(data.activeIndex, 0, data.maps.length - 1);
      data.renderIndex = clamp(data.renderIndex, 0, data.maps.length - 1);
      break;
    }
    case 'rename': {
      const map = data.maps[index] as BlenderUvMap;
      const name = (options.name ?? '').trim();
      if (name && !data.maps.some((other) => other !== map && other.name === name)) map.name = name;
      break;
    }
    case 'setActive':
      data.activeIndex = index;
      break;
    case 'setRender':
      data.renderIndex = index;
      break;
    case 'copyToActive': {
      const source = data.maps[index] as BlenderUvMap;
      const target = data.maps[data.activeIndex] as BlenderUvMap;
      target.uvs = structuredClone(source.uvs);
      break;
    }
  }
  return result;
}

export function applyUvSeamOperator(
  mesh: BlenderMesh,
  operator: UvSeamOperator,
  options: {
    edges?: Array<[number, number]> | undefined;
    angleLimitDeg?: number | undefined;
  } = {},
): BlenderMesh {
  const { result, data, map } = withUv(mesh);
  const seamSet = new Set(data.seams.map(([a, b]) => edgeKey(a, b)));
  const validEdges = new Set<string>();
  for (const face of result.faces)
    for (let i = 0; i < face.length; i++)
      validEdges.add(edgeKey(face[i] as number, face[(i + 1) % face.length] as number));
  switch (operator) {
    case 'mark':
      for (const [a, b] of options.edges ?? [])
        if (validEdges.has(edgeKey(a, b))) seamSet.add(edgeKey(a, b));
      break;
    case 'clear':
      for (const [a, b] of options.edges ?? []) seamSet.delete(edgeKey(a, b));
      break;
    case 'clearAll':
      seamSet.clear();
      break;
    case 'fromSharp': {
      const limit = ((options.angleLimitDeg ?? 30) * Math.PI) / 180;
      const neighbours = faceNeighbours(result);
      neighbours.forEach((list, face) => {
        const normal = faceNormal(result, result.faces[face] as number[]);
        for (const neighbour of list) {
          const other = faceNormal(result, result.faces[neighbour.face] as number[]);
          if (Math.acos(clamp(dot3(normal, other), -1, 1)) > limit)
            seamSet.add(edgeKey(neighbour.a, neighbour.b));
        }
      });
      break;
    }
    case 'fromUvIslands': {
      const islands = uvIslands(result, map);
      const islandOf = new Map<number, number>();
      islands.forEach((island, index) => {
        for (const face of island) islandOf.set(face, index);
      });
      faceNeighbours(result).forEach((list, face) => {
        for (const neighbour of list)
          if (islandOf.get(face) !== islandOf.get(neighbour.face))
            seamSet.add(edgeKey(neighbour.a, neighbour.b));
      });
      break;
    }
  }
  data.seams = [...seamSet]
    .map((key) => key.split('-').map(Number) as [number, number])
    .sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  return result;
}

function faceArea3d(mesh: BlenderMesh, face: number[]): number {
  let area = 0;
  const origin = mesh.vertices[face[0] as number] as Vec3;
  for (let i = 1; i < face.length - 1; i++) {
    const a = sub3(mesh.vertices[face[i] as number] as Vec3, origin);
    const b = sub3(mesh.vertices[face[i + 1] as number] as Vec3, origin);
    area += length3(cross3(a, b)) / 2;
  }
  return area;
}

function faceAreaUv(map: BlenderUvMap, face: number): number {
  const uvs = map.uvs[face] as Vec2[];
  let area = 0;
  for (let i = 0; i < uvs.length; i++) {
    const [x1, y1] = uvs[i] as Vec2;
    const [x2, y2] = uvs[(i + 1) % uvs.length] as Vec2;
    area += x1 * y2 - x2 * y1;
  }
  return Math.abs(area) / 2;
}

export function applyUvEditOperator(
  mesh: BlenderMesh,
  operator: UvEditOperator,
  options: UvEditOptions = {},
): BlenderMesh {
  const { result, map } = withUv(mesh);
  const islands = uvIslands(result, map);
  const targetIslands =
    options.island !== undefined && islands[options.island]
      ? [islands[options.island] as number[]]
      : islands;
  const eachCorner = (island: number[], fn: (uv: Vec2, face: number, corner: number) => Vec2) => {
    for (const face of island)
      map.uvs[face] = (map.uvs[face] as Vec2[]).map((uv, corner) => fn(uv, face, corner));
  };
  switch (operator) {
    case 'pack':
      packUvIslands(result, map, options);
      break;
    case 'averageIslandScale': {
      // Scale each island so UV area / 3D area matches the median
      // texel density, keeping island centres fixed.
      const densities = islands.map((island) => {
        const uvArea = island.reduce((sum, face) => sum + faceAreaUv(map, face), 0);
        const area3d = island.reduce(
          (sum, face) => sum + faceArea3d(result, result.faces[face] as number[]),
          0,
        );
        return area3d > EPS ? uvArea / area3d : 0;
      });
      const sorted = [...densities].filter((d) => d > 0).sort((a, b) => a - b);
      const median = sorted[Math.floor(sorted.length / 2)] ?? 1;
      islands.forEach((island, index) => {
        const density = densities[index] as number;
        if (density <= EPS) return;
        const factor = Math.sqrt(median / density);
        const bounds = islandBounds(map, island);
        const centerU = (bounds.minU + bounds.maxU) / 2;
        const centerV = (bounds.minV + bounds.maxV) / 2;
        eachCorner(island, ([u, v]) => [
          centerU + (u - centerU) * factor,
          centerV + (v - centerV) * factor,
        ]);
      });
      break;
    }
    case 'minimizeStretch': {
      // Relax each corner toward the average of its UV neighbours
      // (same-vertex corners in the island + face neighbours),
      // pinned corners stay fixed.
      const iterations = clamp(Math.round(options.iterations ?? 10), 1, 200);
      const blend = clamp(options.blend ?? 0.5, 0, 1);
      for (let round = 0; round < iterations; round++) {
        const next = structuredClone(map.uvs);
        result.faces.forEach((face, faceIndex) => {
          face.forEach((vertex, corner) => {
            if (map.pinned?.[faceIndex]?.[corner]) return;
            const neighboursUv: Vec2[] = [];
            const prev = map.uvs[faceIndex]?.[(corner + face.length - 1) % face.length] as Vec2;
            const following = map.uvs[faceIndex]?.[(corner + 1) % face.length] as Vec2;
            neighboursUv.push(prev, following);
            result.faces.forEach((otherFace, otherIndex) => {
              if (otherIndex === faceIndex) return;
              const otherCorner = otherFace.indexOf(vertex);
              if (otherCorner < 0) return;
              const uv = map.uvs[otherIndex]?.[otherCorner] as Vec2;
              const own = map.uvs[faceIndex]?.[corner] as Vec2;
              if (Math.abs(uv[0] - own[0]) < 1e-6 && Math.abs(uv[1] - own[1]) < 1e-6)
                neighboursUv.push(
                  map.uvs[otherIndex]?.[
                    (otherCorner + otherFace.length - 1) % otherFace.length
                  ] as Vec2,
                  map.uvs[otherIndex]?.[(otherCorner + 1) % otherFace.length] as Vec2,
                );
            });
            const average: Vec2 = [0, 0];
            for (const uv of neighboursUv) {
              average[0] += uv[0];
              average[1] += uv[1];
            }
            average[0] /= neighboursUv.length;
            average[1] /= neighboursUv.length;
            const own = map.uvs[faceIndex]?.[corner] as Vec2;
            (next[faceIndex] as Vec2[])[corner] = [
              own[0] + (average[0] - own[0]) * blend,
              own[1] + (average[1] - own[1]) * blend,
            ];
          });
        });
        map.uvs = next;
      }
      break;
    }
    case 'alignX':
    case 'alignY':
    case 'alignAuto': {
      for (const island of targetIslands) {
        const bounds = islandBounds(map, island);
        const axis =
          operator === 'alignX'
            ? 0
            : operator === 'alignY'
              ? 1
              : bounds.width >= bounds.height
                ? 1
                : 0;
        // Rotate the island so its longer axis is horizontal (auto)
        // or align island min edge to 0 on the chosen axis.
        if (operator === 'alignAuto' && bounds.height > bounds.width) {
          const centerU = (bounds.minU + bounds.maxU) / 2;
          const centerV = (bounds.minV + bounds.maxV) / 2;
          eachCorner(island, ([u, v]) => [centerU + (v - centerV), centerV - (u - centerU)]);
        } else {
          const offset = axis === 0 ? -bounds.minU : -bounds.minV;
          translateIsland(map, island, axis === 0 ? offset : 0, axis === 1 ? offset : 0);
        }
      }
      break;
    }
    case 'weld': {
      const distance = clamp(options.distance ?? 0.001, 0, 1);
      const corners: Array<{ face: number; corner: number; uv: Vec2 }> = [];
      map.uvs.forEach((faceUvs, face) => {
        faceUvs.forEach((uv, corner) => {
          corners.push({ face, corner, uv });
        });
      });
      for (let i = 0; i < corners.length; i++) {
        const a = corners[i] as (typeof corners)[number];
        const group = [a];
        for (let j = i + 1; j < corners.length; j++) {
          const b = corners[j] as (typeof corners)[number];
          if (Math.hypot(a.uv[0] - b.uv[0], a.uv[1] - b.uv[1]) <= distance) group.push(b);
        }
        if (group.length < 2) continue;
        const average: Vec2 = [0, 0];
        for (const entry of group) {
          average[0] += entry.uv[0];
          average[1] += entry.uv[1];
        }
        average[0] /= group.length;
        average[1] /= group.length;
        for (const entry of group) {
          (map.uvs[entry.face] as Vec2[])[entry.corner] = [...average] as Vec2;
          entry.uv = average;
        }
      }
      break;
    }
    case 'stitch': {
      // Average corner UVs of the same vertex across seam edges so
      // islands join back together.
      const byVertex = new Map<number, Array<{ face: number; corner: number }>>();
      result.faces.forEach((face, faceIndex) => {
        face.forEach((vertex, corner) => {
          const list = byVertex.get(vertex) ?? [];
          list.push({ face: faceIndex, corner });
          byVertex.set(vertex, list);
        });
      });
      for (const list of byVertex.values()) {
        if (list.length < 2) continue;
        const average: Vec2 = [0, 0];
        for (const entry of list) {
          const uv = map.uvs[entry.face]?.[entry.corner] as Vec2;
          average[0] += uv[0];
          average[1] += uv[1];
        }
        average[0] /= list.length;
        average[1] /= list.length;
        for (const entry of list)
          (map.uvs[entry.face] as Vec2[])[entry.corner] = [...average] as Vec2;
      }
      break;
    }
    case 'mirrorX':
    case 'mirrorY':
    case 'flipX':
    case 'flipY':
    case 'rotate90': {
      for (const island of targetIslands) {
        const bounds = islandBounds(map, island);
        const centerU = (bounds.minU + bounds.maxU) / 2;
        const centerV = (bounds.minV + bounds.maxV) / 2;
        eachCorner(island, ([u, v]) => {
          switch (operator) {
            case 'mirrorX':
            case 'flipX':
              return [2 * centerU - u, v];
            case 'mirrorY':
            case 'flipY':
              return [u, 2 * centerV - v];
            default:
              return [centerU + (v - centerV), centerV - (u - centerU)];
          }
        });
      }
      break;
    }
    case 'sortIslands': {
      // Largest island first, shelf order top-left: repack sorted
      // by area (packUvIslands preserves island order input via
      // uvIslands face order, so sort by translating manually).
      const sorted = [...islands].sort(
        (a, b) =>
          b.reduce((sum, face) => sum + faceAreaUv(map, face), 0) -
          a.reduce((sum, face) => sum + faceAreaUv(map, face), 0),
      );
      const margin = clamp(options.margin ?? 0.01, 0, 0.25);
      let x = margin;
      let y = margin;
      let shelfHeight = 0;
      for (const island of sorted) {
        const bounds = islandBounds(map, island);
        if (x + bounds.width > 1 - margin && x > margin) {
          x = margin;
          y += shelfHeight + margin;
          shelfHeight = 0;
        }
        translateIsland(map, island, x - bounds.minU, y - bounds.minV);
        x += bounds.width + margin;
        shelfHeight = Math.max(shelfHeight, bounds.height);
      }
      break;
    }
    case 'snapPixels':
    case 'snapGrid': {
      const step =
        operator === 'snapPixels'
          ? 1 / clamp(Math.round(options.resolution ?? 1024), 16, 16384)
          : clamp(options.step ?? 0.0625, 0.0001, 1);
      for (const island of targetIslands)
        eachCorner(island, ([u, v]) => [Math.round(u / step) * step, Math.round(v / step) * step]);
      break;
    }
    case 'pinAll':
    case 'unpinAll': {
      const value = operator === 'pinAll';
      for (const island of targetIslands)
        for (const face of island)
          (map.pinned as boolean[][])[face] = (result.faces[face] as number[]).map(() => value);
      break;
    }
    case 'transform': {
      const move = options.move ?? [0, 0];
      const rotate = ((options.rotateDeg ?? 0) * Math.PI) / 180;
      const scale = options.scale ?? [1, 1];
      for (const island of targetIslands) {
        const bounds = islandBounds(map, island);
        const centerU = (bounds.minU + bounds.maxU) / 2;
        const centerV = (bounds.minV + bounds.maxV) / 2;
        eachCorner(island, ([u, v]) => {
          const du = (u - centerU) * scale[0];
          const dv = (v - centerV) * scale[1];
          return [
            centerU + du * Math.cos(rotate) - dv * Math.sin(rotate) + move[0],
            centerV + du * Math.sin(rotate) + dv * Math.cos(rotate) + move[1],
          ];
        });
      }
      break;
    }
  }
  return result;
}

export interface UvStatistics {
  maps: Array<{ name: string; active: boolean; render: boolean }>;
  seamCount: number;
  islandCount: number;
  islands: Array<{ faces: number; width: number; height: number; uvArea: number }>;
  coverage: number;
  pinnedCorners: number;
  distortion: { meanAreaRatio: number; maxAreaRatio: number; meanAngleDeg: number };
  texelDensity: { min: number; max: number; median: number };
  generatedBounds: { min: Vec3; max: Vec3 };
}

export function uvStatistics(mesh: BlenderMesh): UvStatistics {
  const data = normalizeUvData(mesh);
  const map = data.maps[data.activeIndex] as BlenderUvMap;
  const islands = uvIslands(mesh, map);
  let coverage = 0;
  const areaRatios: number[] = [];
  const angleErrors: number[] = [];
  mesh.faces.forEach((face, faceIndex) => {
    const uvArea = faceAreaUv(map, faceIndex);
    coverage += uvArea;
    const area3d = faceArea3d(mesh, face);
    if (area3d > EPS && uvArea > EPS) areaRatios.push(uvArea / area3d);
    // Angle distortion: compare corner angles 3D vs UV.
    face.forEach((vertex, corner) => {
      const prev = face[(corner + face.length - 1) % face.length] as number;
      const next = face[(corner + 1) % face.length] as number;
      const a3 = normalize3(sub3(mesh.vertices[prev] as Vec3, mesh.vertices[vertex] as Vec3));
      const b3 = normalize3(sub3(mesh.vertices[next] as Vec3, mesh.vertices[vertex] as Vec3));
      const angle3d = Math.acos(clamp(dot3(a3, b3), -1, 1));
      const uv = map.uvs[faceIndex]?.[corner] as Vec2;
      const uvPrev = map.uvs[faceIndex]?.[(corner + face.length - 1) % face.length] as Vec2;
      const uvNext = map.uvs[faceIndex]?.[(corner + 1) % face.length] as Vec2;
      const a2: Vec2 = [uvPrev[0] - uv[0], uvPrev[1] - uv[1]];
      const b2: Vec2 = [uvNext[0] - uv[0], uvNext[1] - uv[1]];
      const lenA = Math.hypot(a2[0], a2[1]);
      const lenB = Math.hypot(b2[0], b2[1]);
      if (lenA < EPS || lenB < EPS) return;
      const angleUv = Math.acos(clamp((a2[0] * b2[0] + a2[1] * b2[1]) / (lenA * lenB), -1, 1));
      angleErrors.push(Math.abs(angle3d - angleUv));
    });
  });
  const densities = islands
    .map((island) => {
      const uvArea = island.reduce((sum, face) => sum + faceAreaUv(map, face), 0);
      const area3d = island.reduce(
        (sum, face) => sum + faceArea3d(mesh, mesh.faces[face] as number[]),
        0,
      );
      return area3d > EPS ? uvArea / area3d : 0;
    })
    .filter((d) => d > 0)
    .sort((a, b) => a - b);
  const medianRatio = areaRatios.length
    ? ([...areaRatios].sort((a, b) => a - b)[Math.floor(areaRatios.length / 2)] as number)
    : 1;
  const { min, max } = meshBounds(mesh);
  return {
    maps: data.maps.map((entry, index) => ({
      name: entry.name,
      active: index === data.activeIndex,
      render: index === data.renderIndex,
    })),
    seamCount: data.seams.length,
    islandCount: islands.length,
    islands: islands.map((island) => {
      const bounds = islandBounds(map, island);
      return {
        faces: island.length,
        width: bounds.width,
        height: bounds.height,
        uvArea: island.reduce((sum, face) => sum + faceAreaUv(map, face), 0),
      };
    }),
    coverage,
    pinnedCorners: (map.pinned ?? []).flat().filter(Boolean).length,
    distortion: {
      meanAreaRatio: areaRatios.length
        ? areaRatios.reduce((sum, ratio) => sum + Math.abs(Math.log(ratio / medianRatio)), 0) /
          areaRatios.length
        : 0,
      maxAreaRatio: areaRatios.length
        ? Math.max(...areaRatios.map((ratio) => Math.abs(Math.log(ratio / medianRatio))))
        : 0,
      meanAngleDeg: angleErrors.length
        ? (angleErrors.reduce((sum, error) => sum + error, 0) / angleErrors.length) *
          (180 / Math.PI)
        : 0,
    },
    texelDensity: {
      min: densities[0] ?? 0,
      max: densities[densities.length - 1] ?? 0,
      median: densities[Math.floor(densities.length / 2)] ?? 0,
    },
    generatedBounds: { min, max },
  };
}

/** UV layout export as SVG (unit square, V flipped for image space). */
export function uvLayoutSvg(mesh: BlenderMesh, size = 1024): string {
  const data = normalizeUvData(mesh);
  const map = data.maps[data.activeIndex] as BlenderUvMap;
  const polygons = map.uvs
    .map((faceUvs) => {
      const points = faceUvs
        .map(([u, v]) => `${(u * size).toFixed(2)},${((1 - v) * size).toFixed(2)}`)
        .join(' ');
      return `<polygon points="${points}" fill="none" stroke="#4da3ff" stroke-width="1"/>`;
    })
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><rect width="${size}" height="${size}" fill="#1a1a1a"/>${polygons}</svg>`;
}

/** UV test grid / colour grid image as SVG (checker + coloured
 * cells + coordinates), for checking stretch and orientation. */
export function uvTestGridSvg(size = 1024, cells = 8, colorGrid = true): string {
  const cell = size / cells;
  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">`,
  ];
  for (let y = 0; y < cells; y++)
    for (let x = 0; x < cells; x++) {
      const hue = Math.round(((x + y * cells) / (cells * cells)) * 360);
      const fill = colorGrid
        ? `hsl(${hue} 65% ${(x + y) % 2 === 0 ? 55 : 40}%)`
        : (x + y) % 2 === 0
          ? '#cccccc'
          : '#666666';
      parts.push(
        `<rect x="${x * cell}" y="${y * cell}" width="${cell}" height="${cell}" fill="${fill}"/>`,
      );
      if (colorGrid)
        parts.push(
          `<text x="${x * cell + cell / 2}" y="${y * cell + cell / 2}" font-family="sans-serif" font-size="${cell / 4}" fill="#ffffff" text-anchor="middle" dominant-baseline="middle">${x},${cells - 1 - y}</text>`,
        );
    }
  parts.push('</svg>');
  return parts.join('');
}
