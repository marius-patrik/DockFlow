/** Part 2 of 3 — split from ../uv-unwrap.ts; entry re-exports all parts. */
import { faceNormal } from '../mesh-geometry';
import type { BlenderMesh, BlenderUvMap, Vec2, Vec3 } from '../scene-types';
import type { UvMapOperator, UvSeamOperator, UvUnwrapMethod, UvUnwrapOptions } from './part-01';
import {
  clamp,
  cross3,
  dot3,
  EPS,
  edgeKey,
  faceNeighbours,
  flattenFace,
  islandBounds,
  length3,
  meshBounds,
  packUvIslands,
  projectPlanar,
  seamIslands,
  sub3,
  translateIsland,
  unfoldIsland,
  uvIslands,
  withUv,
} from './part-01';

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

export function faceArea3d(mesh: BlenderMesh, face: number[]): number {
  let area = 0;
  const origin = mesh.vertices[face[0] as number] as Vec3;
  for (let i = 1; i < face.length - 1; i++) {
    const a = sub3(mesh.vertices[face[i] as number] as Vec3, origin);
    const b = sub3(mesh.vertices[face[i + 1] as number] as Vec3, origin);
    area += length3(cross3(a, b)) / 2;
  }
  return area;
}

export function faceAreaUv(map: BlenderUvMap, face: number): number {
  const uvs = map.uvs[face] as Vec2[];
  let area = 0;
  for (let i = 0; i < uvs.length; i++) {
    const [x1, y1] = uvs[i] as Vec2;
    const [x2, y2] = uvs[(i + 1) % uvs.length] as Vec2;
    area += x1 * y2 - x2 * y1;
  }
  return Math.abs(area) / 2;
}
