import { add } from './add';
import { centroid } from './centroid';
import { edgeFaceCounts } from './edge-face-counts';
import { edgeKey } from './edge-key';
import type { FormNet, Vec3 } from './form-types';
import { scale } from './scale';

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
