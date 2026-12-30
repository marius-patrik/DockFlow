import type { BevelOptions, Edge } from './bevel-loop-cut';
import { add } from './bevel-loop-cut-add';
import { dot } from './bevel-loop-cut-dot';
import { edgeFaces } from './bevel-loop-cut-edge-faces';
import { edgeKey } from './bevel-loop-cut-edge-key';
import { length } from './bevel-loop-cut-length';
import { lerp } from './bevel-loop-cut-lerp';
import { scale } from './bevel-loop-cut-scale';
import { sub } from './bevel-loop-cut-sub';
import { faceCentroid } from './face-centroid';
import { faceNormal } from './face-normal';
import type { BlenderMesh, Vec3 } from './scene-types';

/** Bevel + loop cut (.agents/plans/blender-editor.md slice 4, parity §6).
 * Pure operators over the editable mesh model, executed server-side via
 * blender.meshOperator so the panel and MCP agents share one path.
 *
 * Bevel: each face touching a selected edge is re-cut by offsetting the
 * selected edge lines into the face plane (intersecting offset/original
 * lines at corners, so adjacent selected edges miter), a profile strip
 * bridges the two offset segments of every selected edge, and a fan
 * patch closes the gap around each affected vertex. Segments/profile
 * follow Blender: 1 segment = flat chamfer, more = quadratic profile
 * through the original edge (profile 0 flat, 0.5 round, 1 bulged).
 *
 * Loop cut: the edge ring through the seed edge is walked across quad
 * faces (opposite edge of each quad), cut vertices are inserted on every
 * ring edge, and each crossed quad is split into strips. Open strips
 * (boundary seed) and closed loops both work; non-quad faces stop the
 * ring, as in Blender. */

type Edge = [number, number];

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

const normalize = (a: Vec3): Vec3 => scale(a, 1 / (length(a) || 1));

/** Merge coincident vertices (adjacent bevel strips compute the same
 * corner point independently) and drop unreferenced ones. */
function compact(mesh: BlenderMesh): BlenderMesh {
  const remap = new Map<number, number>();
  const byPosition = new Map<string, number>();
  const vertices: Vec3[] = [];
  const canonical = (v: number): number => {
    let index = remap.get(v);
    if (index === undefined) {
      const p = mesh.vertices[v] as Vec3;
      const key = p.map((c) => Math.round(c / 1e-7)).join(',');
      index = byPosition.get(key);
      if (index === undefined) {
        index = vertices.length;
        vertices.push(p);
        byPosition.set(key, index);
      }
      remap.set(v, index);
    }
    return index;
  };
  const faces: number[][] = [];
  for (const face of mesh.faces) {
    const mapped = face.map(canonical);
    const deduped = mapped.filter((v, i) => v !== mapped[(i + 1) % mapped.length]);
    if (new Set(deduped).size >= 3) faces.push(deduped);
  }
  return {
    vertices,
    faces,
    ...(mesh.shadeSmooth !== undefined ? { shadeSmooth: mesh.shadeSmooth } : {}),
  };
}

export function bevelEdges(mesh: BlenderMesh, edges: Edge[], options: BevelOptions): BlenderMesh {
  const segments = Math.max(1, Math.min(16, Math.floor(options.segments ?? 1)));
  const profile = Math.max(0, Math.min(1, options.profile ?? 0.5));
  const selected = new Map<string, Edge>();
  for (const [a, b] of edges) {
    if (a !== b && mesh.vertices[a] && mesh.vertices[b]) selected.set(edgeKey(a, b), [a, b]);
  }
  if (selected.size === 0) throw new Error('Bevel needs at least one edge selected');
  if (!(options.width > 0)) throw new Error('Bevel width must be positive');
  const incident = edgeFaces(mesh);
  for (const key of selected.keys()) {
    const faces = incident.get(key) ?? [];
    if (faces.length !== 2) {
      throw new Error(`Bevel edge ${key} is not manifold (shared by ${faces.length} faces)`);
    }
  }
  // Clamp overlap: never wider than half the shortest edge adjoining a
  // selected edge in either of its faces.
  let width = options.width;
  if (options.clampOverlap !== false) {
    let shortest = Number.POSITIVE_INFINITY;
    for (const [a, b] of selected.values()) {
      shortest = Math.min(
        shortest,
        length(sub(mesh.vertices[a] as Vec3, mesh.vertices[b] as Vec3)),
      );
      for (const faceIndex of incident.get(edgeKey(a, b)) ?? []) {
        const face = mesh.faces[faceIndex] as number[];
        for (let i = 0; i < face.length; i++) {
          const from = face[i] as number;
          const to = face[(i + 1) % face.length] as number;
          if (from === a || from === b || to === a || to === b) {
            shortest = Math.min(
              shortest,
              length(sub(mesh.vertices[from] as Vec3, mesh.vertices[to] as Vec3)),
            );
          }
        }
      }
    }
    width = Math.min(width, shortest * 0.49);
  }

  const vertices: Vec3[] = mesh.vertices.map((v) => [...v] as Vec3);
  // corner[faceIndex][position] = vertex index of that face corner after
  // offsetting its selected edges.
  const corner: number[][] = mesh.faces.map((face) => [...face]);
  mesh.faces.forEach((face, faceIndex) => {
    const faceSelected = face.map((v, i) =>
      selected.has(edgeKey(v, face[(i + 1) % face.length] as number)),
    );
    if (!faceSelected.some(Boolean)) return;
    const origin = mesh.vertices[face[0] as number] as Vec3;
    const normal = faceNormal(mesh, face);
    const u = normalize(sub(mesh.vertices[face[1] as number] as Vec3, origin));
    const vAxis = cross(normal, u);
    const to2d = (p: Vec3): [number, number] => {
      const d = sub(p, origin);
      return [dot(d, u), dot(d, vAxis)];
    };
    const points = face.map((v) => to2d(mesh.vertices[v] as Vec3));
    const centroid = to2d(faceCentroid(mesh, face));
    // Offset line per edge: point + direction in face-plane coordinates.
    const lines = face.map((_, i) => {
      const p = points[i] as [number, number];
      const q = points[(i + 1) % face.length] as [number, number];
      const dir: [number, number] = [q[0] - p[0], q[1] - p[1]];
      const len = Math.hypot(dir[0], dir[1]) || 1;
      dir[0] /= len;
      dir[1] /= len;
      let inward: [number, number] = [-dir[1], dir[0]];
      const mid: [number, number] = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      if (inward[0] * (centroid[0] - mid[0]) + inward[1] * (centroid[1] - mid[1]) < 0) {
        inward = [-inward[0], -inward[1]];
      }
      const offset = faceSelected[i] ? width : 0;
      return {
        point: [p[0] + inward[0] * offset, p[1] + inward[1] * offset] as [number, number],
        dir,
      };
    });
    face.forEach((vertex, i) => {
      const prev = (i - 1 + face.length) % face.length;
      if (!faceSelected[prev] && !faceSelected[i]) return; // untouched corner
      const a = lines[prev] as (typeof lines)[number];
      const b = lines[i] as (typeof lines)[number];
      const det = a.dir[0] * b.dir[1] - a.dir[1] * b.dir[0];
      let xy: [number, number];
      if (Math.abs(det) < 1e-12) {
        xy = b.point;
      } else {
        const dx = b.point[0] - a.point[0];
        const dy = b.point[1] - a.point[1];
        const s = (dx * b.dir[1] - dy * b.dir[0]) / det;
        xy = [a.point[0] + a.dir[0] * s, a.point[1] + a.dir[1] * s];
      }
      vertices.push(add(origin, add(scale(u, xy[0]), scale(vAxis, xy[1]))));
      (corner[faceIndex] as number[])[i] = vertices.length - 1;
      void vertex;
    });
  });

  const touched = new Set<number>();
  for (const [a, b] of selected.values()) {
    touched.add(a);
    touched.add(b);
  }
  // Truncation point on an unselected edge at a touched vertex: where
  // the bevel meets that edge. A face with one selected edge at the
  // corner already computed it (offset line x edge line); register it
  // so the neighbouring face shares the same vertex.
  const truncPoint = new Map<string, number>();
  mesh.faces.forEach((face, faceIndex) => {
    face.forEach((vertex, i) => {
      const prev = face[(i - 1 + face.length) % face.length] as number;
      const next = face[(i + 1) % face.length] as number;
      const prevSelected = selected.has(edgeKey(prev, vertex));
      const nextSelected = selected.has(edgeKey(vertex, next));
      if (prevSelected === nextSelected) return;
      const other = prevSelected ? next : prev;
      truncPoint.set(
        `${edgeKey(vertex, other)}:${vertex}`,
        (corner[faceIndex] as number[])[i] as number,
      );
    });
  });
  const truncation = (vertex: number, other: number): number => {
    const key = `${edgeKey(vertex, other)}:${vertex}`;
    let point = truncPoint.get(key);
    if (point === undefined) {
      const from = mesh.vertices[vertex] as Vec3;
      const to = mesh.vertices[other] as Vec3;
      const distance = Math.min(width, length(sub(to, from)) * 0.49);
      vertices.push(lerp(from, to, distance / (length(sub(to, from)) || 1)));
      point = vertices.length - 1;
      truncPoint.set(key, point);
    }
    return point;
  };
  // Replacement sequence for one face corner: the offset corner when
  // the face touches a selected edge there, the two truncation points
  // when only neighbouring faces do (the face gains a bevel edge
  // across its corner), or the original vertex when untouched.
  const replacement = (faceIndex: number, i: number): number[] => {
    const face = mesh.faces[faceIndex] as number[];
    const vertex = face[i] as number;
    const prev = face[(i - 1 + face.length) % face.length] as number;
    const next = face[(i + 1) % face.length] as number;
    if (selected.has(edgeKey(prev, vertex)) || selected.has(edgeKey(vertex, next))) {
      return [(corner[faceIndex] as number[])[i] as number];
    }
    if (!touched.has(vertex)) return [vertex];
    return [truncation(vertex, prev), truncation(vertex, next)];
  };
  const faces: number[][] = mesh.faces.map((face, faceIndex) => {
    const polygon = face.flatMap((_, i) => replacement(faceIndex, i));
    return polygon.filter((v, i) => v !== polygon[(i + 1) % polygon.length]);
  });
  const cornerAt = (faceIndex: number, vertex: number) => {
    const face = mesh.faces[faceIndex] as number[];
    return (corner[faceIndex] as number[])[face.indexOf(vertex)] as number;
  };
  // Profile strip per selected edge; profileAt[key][endVertex] is the
  // vertex chain from the first incident face's corner to the second's.
  const profileAt = new Map<string, Map<number, number[]>>();
  for (const [a, b] of selected.values()) {
    const key = edgeKey(a, b);
    const [faceA, faceB] = incident.get(key) as [number, number];
    const chains = new Map<number, number[]>();
    for (const end of [a, b]) {
      const start = cornerAt(faceA, end);
      const finish = cornerAt(faceB, end);
      const chain = [start];
      const control = lerp(
        lerp(vertices[start] as Vec3, vertices[finish] as Vec3, 0.5),
        mesh.vertices[end] as Vec3,
        profile * 2,
      );
      for (let j = 1; j < segments; j++) {
        const t = j / segments;
        const point = add(
          add(scale(vertices[start] as Vec3, (1 - t) * (1 - t)), scale(control, 2 * (1 - t) * t)),
          scale(vertices[finish] as Vec3, t * t),
        );
        vertices.push(point);
        chain.push(vertices.length - 1);
      }
      chain.push(finish);
      chains.set(end, chain);
    }
    profileAt.set(key, chains);
    const chainA = chains.get(a) as number[];
    const chainB = chains.get(b) as number[];
    const face = mesh.faces[faceA] as number[];
    const traversesAB = face.some((v, i) => v === a && face[(i + 1) % face.length] === b);
    for (let j = 0; j < segments; j++) {
      const quad = [
        chainA[j] as number,
        chainA[j + 1] as number,
        chainB[j + 1] as number,
        chainB[j] as number,
      ];
      faces.push(traversesAB ? quad : [...quad].reverse());
    }
  }

  // Corner patches around every vertex touched by a selected edge.
  // A patch closes a boundary cycle whose edges are each used once;
  // where adjacent strips already meet along a miter seam (edges used
  // twice) there is no gap to fill.
  // Edge use counted by coincident position, not index: adjacent
  // strips compute identical corner points as distinct vertices.
  const positionKey = (point: number) =>
    (vertices[point] as Vec3).map((c) => Math.round(c / 1e-7)).join(',');
  const prePatchEdgeUse = new Map<string, number>();
  for (const face of faces) {
    for (let i = 0; i < face.length; i++) {
      const a = positionKey(face[i] as number);
      const b = positionKey(face[(i + 1) % face.length] as number);
      const key = a < b ? `${a}|${b}` : `${b}|${a}`;
      prePatchEdgeUse.set(key, (prePatchEdgeUse.get(key) ?? 0) + 1);
    }
  }
  for (const vertex of touched) {
    const around = mesh.faces
      .map((face, faceIndex) => ({ face, faceIndex }))
      .filter(({ face }) => face.includes(vertex));
    const avgNormal = normalize(
      around.reduce<Vec3>((sum, { face }) => add(sum, faceNormal(mesh, face)), [0, 0, 0]),
    );
    // Walk each connected fan of faces around the vertex topologically:
    // emit the face's corner replacement, cross its outgoing edge at
    // the vertex (through the profile chain when that edge is
    // selected) into the neighbouring face, and so on. The emitted
    // cycle is the patch boundary in order.
    const visited = new Set<number>();
    for (const start of around) {
      if (visited.has(start.faceIndex)) continue;
      const polygon: number[] = [];
      let current: (typeof around)[number] | undefined = start;
      while (current && !visited.has(current.faceIndex)) {
        visited.add(current.faceIndex);
        const { face, faceIndex }: { face: number[]; faceIndex: number } = current;
        const at = face.indexOf(vertex);
        for (const point of replacement(faceIndex, at)) {
          if (polygon[polygon.length - 1] !== point) polygon.push(point);
        }
        const nextVertex = face[(at + 1) % face.length] as number;
        const key = edgeKey(vertex, nextVertex);
        const chain = profileAt.get(key)?.get(vertex);
        if (chain) {
          const here = cornerAt(faceIndex, vertex);
          const ordered = chain[0] === here ? chain : [...chain].reverse();
          for (const point of ordered.slice(1, -1)) polygon.push(point);
        }
        const neighbourIndex: number | undefined = (incident.get(key) ?? []).find(
          (f) => f !== faceIndex,
        );
        current =
          neighbourIndex === undefined
            ? undefined
            : around.find(({ faceIndex: f }) => f === neighbourIndex);
      }
      const deduped = polygon.filter(
        (v, i) => positionKey(v) !== positionKey(polygon[(i + 1) % polygon.length] as number),
      );
      if (deduped.length < 3) continue;
      const gapEdges = deduped.map((v, i) => {
        const a = positionKey(v);
        const b = positionKey(deduped[(i + 1) % deduped.length] as number);
        return a < b ? `${a}|${b}` : `${b}|${a}`;
      });
      if (!gapEdges.every((key) => prePatchEdgeUse.get(key) === 1)) continue;
      // Orient outward against the averaged face normal.
      const patchNormal = faceNormal({ vertices, faces: [deduped] }, deduped);
      const ordered = dot(patchNormal, avgNormal) < 0 ? [...deduped].reverse() : deduped;
      if (ordered.length === 3) {
        faces.push(ordered);
      } else {
        const centre = ordered.reduce<Vec3>(
          (sum, v) => add(sum, scale(vertices[v] as Vec3, 1 / ordered.length)),
          [0, 0, 0],
        );
        vertices.push(centre);
        const centreIndex = vertices.length - 1;
        ordered.forEach((v, i) => {
          faces.push([v, ordered[(i + 1) % ordered.length] as number, centreIndex]);
        });
      }
    }
  }

  return compact({
    vertices,
    faces,
    ...(mesh.shadeSmooth !== undefined ? { shadeSmooth: mesh.shadeSmooth } : {}),
  });
}
