import type { CadFormBody } from '../../cad-types';
import { add } from './add';
import { bodyEdgeKey } from './body-edge-key';
import { centroid } from './centroid';
import { clampInt } from './clamp-int';
import { cloneBody } from './clone-body';
import { formEdges } from './form-edges';
import type { Vec3 } from './form-types';
import { scale } from './scale';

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
