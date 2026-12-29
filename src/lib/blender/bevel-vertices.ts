import { faceNormal } from './mesh-geometry';
import type { BlenderMesh, Vec3 } from './scene-types';

/** Vertex bevel (Ctrl+Shift+B, .agents/notes/plans/blender-editor.md slice 5,
 * parity §4). Pure operator executed server-side via
 * blender.meshOperator so the panel and MCP agents share one path.
 *
 * Each selected vertex is truncated: a point is placed `width` along
 * every incident edge, faces touching the vertex gain the segment
 * between their two truncation points, and a cap closes the fan.
 * Segments > 1 add intermediate rings that shrink toward the original
 * vertex; `profile` shapes that shrink (0 = straight cone, 0.5 =
 * round, 1 = bulged toward the vertex), mirroring edge bevel. */

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const length = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
const normalize = (a: Vec3): Vec3 => scale(a, 1 / (length(a) || 1));
const lerp = (a: Vec3, b: Vec3, t: number): Vec3 => add(a, scale(sub(b, a), t));
const edgeKey = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);

export interface BevelVerticesOptions {
  width: number;
  segments?: number;
  profile?: number;
  clampOverlap?: boolean;
}

export function bevelVertices(
  mesh: BlenderMesh,
  vertexIndices: number[],
  options: BevelVerticesOptions,
): BlenderMesh {
  const segments = Math.max(1, Math.min(16, Math.floor(options.segments ?? 1)));
  const profile = Math.max(0, Math.min(1, options.profile ?? 0.5));
  const selected = [...new Set(vertexIndices)].filter((v) => mesh.vertices[v]);
  if (selected.length === 0) throw new Error('Vertex bevel needs at least one vertex selected');
  if (!(options.width > 0)) throw new Error('Vertex bevel width must be positive');
  const selectedSet = new Set(selected);

  // Incident neighbours per selected vertex, from face corners.
  const neighbours = new Map<number, Set<number>>();
  for (const vertex of selected) neighbours.set(vertex, new Set());
  for (const face of mesh.faces) {
    face.forEach((vertex, i) => {
      if (!selectedSet.has(vertex)) return;
      neighbours.get(vertex)?.add(face[(i - 1 + face.length) % face.length] as number);
      neighbours.get(vertex)?.add(face[(i + 1) % face.length] as number);
    });
  }
  for (const vertex of selected) {
    if ((neighbours.get(vertex)?.size ?? 0) < 2) {
      throw new Error(`Vertex bevel vertex ${vertex} has fewer than two incident edges`);
    }
  }

  // Clamp overlap: never wider than 49% of the shortest incident edge,
  // so adjacent selected vertices keep their truncation points apart.
  let width = options.width;
  if (options.clampOverlap !== false) {
    for (const vertex of selected) {
      for (const other of neighbours.get(vertex) ?? []) {
        width = Math.min(
          width,
          length(sub(mesh.vertices[other] as Vec3, mesh.vertices[vertex] as Vec3)) * 0.49,
        );
      }
    }
  }

  const vertices: Vec3[] = mesh.vertices.map((v) => [...v] as Vec3);
  // Truncation point per (selected vertex, neighbour) directed edge.
  const truncation = new Map<string, number>();
  const truncationPoint = (vertex: number, other: number): number => {
    const key = `${vertex}>${other}`;
    let point = truncation.get(key);
    if (point === undefined) {
      const from = mesh.vertices[vertex] as Vec3;
      const to = mesh.vertices[other] as Vec3;
      const distance = Math.min(width, length(sub(to, from)) * 0.99);
      vertices.push(lerp(from, to, distance / (length(sub(to, from)) || 1)));
      point = vertices.length - 1;
      truncation.set(key, point);
    }
    return point;
  };

  // Faces: a selected corner becomes the segment between the
  // truncation points on its two edges, in face order.
  const faces: number[][] = mesh.faces.map((face) => {
    const polygon: number[] = [];
    face.forEach((vertex, i) => {
      if (!selectedSet.has(vertex)) {
        polygon.push(vertex);
        return;
      }
      const prev = face[(i - 1 + face.length) % face.length] as number;
      const next = face[(i + 1) % face.length] as number;
      polygon.push(truncationPoint(vertex, prev), truncationPoint(vertex, next));
    });
    return polygon.filter((v, i) => v !== polygon[(i + 1) % polygon.length]);
  });

  // Edge -> incident faces, for fan walks and open/closed detection.
  const incident = new Map<string, number[]>();
  mesh.faces.forEach((face, faceIndex) => {
    for (let i = 0; i < face.length; i++) {
      const key = edgeKey(face[i] as number, face[(i + 1) % face.length] as number);
      incident.set(key, [...(incident.get(key) ?? []), faceIndex]);
    }
  });

  for (const vertex of selected) {
    const around = mesh.faces
      .map((face, faceIndex) => ({ face, faceIndex }))
      .filter(({ face }) => face.includes(vertex));
    // Walk the fan: each face contributes its outgoing truncation
    // point, crossing into the neighbouring face over that edge.
    // A closed fan returns to the start; an open fan (boundary
    // vertex) ends at a boundary edge and needs no cap beyond the
    // segment the faces already gained when it has two neighbours.
    const ring: number[] = [];
    const visited = new Set<number>();
    let current: (typeof around)[number] | undefined = around[0];
    let closed = false;
    while (current && !visited.has(current.faceIndex)) {
      visited.add(current.faceIndex);
      const { face, faceIndex }: { face: number[]; faceIndex: number } = current;
      const at = face.indexOf(vertex);
      const nextVertex = face[(at + 1) % face.length] as number;
      ring.push(truncationPoint(vertex, nextVertex));
      const neighbourIndex: number | undefined = (
        incident.get(edgeKey(vertex, nextVertex)) ?? []
      ).find((f) => f !== faceIndex);
      if (neighbourIndex === undefined) break;
      if (visited.has(neighbourIndex)) {
        closed = neighbourIndex === around[0]?.faceIndex && visited.size === around.length;
        break;
      }
      current = around.find(({ faceIndex: f }) => f === neighbourIndex);
    }
    if (!closed) {
      if ((neighbours.get(vertex)?.size ?? 0) === 2 && visited.size === around.length) {
        continue; // boundary corner: the face segment is the bevel
      }
      throw new Error(
        `Vertex bevel vertex ${vertex} is on an open fan; only closed fans and boundary corners bevel`,
      );
    }
    const deduped = ring.filter((v, i) => v !== ring[(i + 1) % ring.length]);
    if (deduped.length < 3) continue;
    // Orient the cap against the averaged incident face normal.
    const avgNormal = normalize(
      around.reduce<Vec3>((sum, { face }) => add(sum, faceNormal(mesh, face)), [0, 0, 0]),
    );
    const capNormal = faceNormal({ vertices, faces: [deduped] }, deduped);
    const ordered = dot(capNormal, avgNormal) < 0 ? [...deduped].reverse() : deduped;

    // Intermediate rings shrink toward the original vertex. The
    // shrink factor follows the profile: profile 0 keeps rings on the
    // straight cone to the vertex, 1 pushes them out toward it.
    let previousRing = ordered;
    const origin = mesh.vertices[vertex] as Vec3;
    for (let j = 1; j < segments; j++) {
      const t = j / segments;
      const shrink = t ** (1.5 - profile);
      const ringIndices = ordered.map((point) => {
        vertices.push(lerp(vertices[point] as Vec3, origin, shrink));
        return vertices.length - 1;
      });
      ringIndices.forEach((point, i) => {
        const next = (i + 1) % ringIndices.length;
        faces.push([
          previousRing[i] as number,
          previousRing[next] as number,
          ringIndices[next] as number,
          point,
        ]);
      });
      previousRing = ringIndices;
    }
    if (previousRing.length === 3) {
      faces.push(previousRing);
    } else {
      const centre = previousRing.reduce<Vec3>(
        (sum, v) => add(sum, scale(vertices[v] as Vec3, 1 / previousRing.length)),
        [0, 0, 0],
      );
      vertices.push(centre);
      const centreIndex = vertices.length - 1;
      previousRing.forEach((v, i) => {
        faces.push([v, previousRing[(i + 1) % previousRing.length] as number, centreIndex]);
      });
    }
  }

  // Drop the truncated originals and anything unreferenced.
  const remap = new Map<number, number>();
  const kept: Vec3[] = [];
  const canonical = (v: number): number => {
    let index = remap.get(v);
    if (index === undefined) {
      index = kept.length;
      kept.push(vertices[v] as Vec3);
      remap.set(v, index);
    }
    return index;
  };
  return {
    vertices: kept,
    faces: faces.map((face) => face.map(canonical)).filter((face) => new Set(face).size >= 3),
    ...(mesh.shadeSmooth !== undefined ? { shadeSmooth: mesh.shadeSmooth } : {}),
  };
}
