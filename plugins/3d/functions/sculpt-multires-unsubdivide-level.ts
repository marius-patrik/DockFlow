import type { BlenderMultiresLevel, Vec3 } from './scene-types';

/** Reverse one subdivision step using the originals-first ordering:
 * the lower level is the vertex prefix; its faces are recovered by
 * grouping child quads around each face point. Returns undefined
 * when the topology is not a subdivision of anything. */
export function unsubdivideLevel(level: BlenderMultiresLevel): BlenderMultiresLevel | undefined {
  // Child faces are quads [vertex, edge, facePoint, edge]; face
  // points are the vertices that only appear in position 2.
  const inFacePointSlot = new Set<number>();
  const elsewhere = new Set<number>();
  for (const face of level.faces) {
    if (face.length !== 4) return undefined;
    face.forEach((v, i) => {
      (i === 2 ? inFacePointSlot : elsewhere).add(v);
    });
  }
  const facePoints = [...inFacePointSlot].filter((v) => !elsewhere.has(v));
  if (facePoints.length === 0) return undefined;
  const byFacePoint = new Map<number, number[][]>();
  for (const face of level.faces) {
    const key = face[2] as number;
    byFacePoint.set(key, [...(byFacePoint.get(key) ?? []), face]);
  }
  const lowerFaces: number[][] = [];
  const lowerFaceSets: number[] = [];
  for (const [facePoint, children] of byFacePoint) {
    // Order children by chaining edge points: child i ends with the
    // edge point the next child starts after its vertex.
    const ordered: number[][] = [children[0] as number[]];
    const rest = children.slice(1);
    while (rest.length > 0) {
      const tail = ordered[ordered.length - 1] as number[];
      const nextIndex = rest.findIndex((child) => child[3] === tail[1]);
      if (nextIndex < 0) return undefined;
      ordered.push(rest.splice(nextIndex, 1)[0] as number[]);
    }
    void facePoint;
    lowerFaces.push(ordered.map((child) => child[0] as number));
    const firstChild = level.faces.indexOf(children[0] as number[]);
    lowerFaceSets.push(level.faceSets[firstChild] ?? 0);
  }
  const lowerVertexCount = Math.max(...lowerFaces.flat()) + 1;
  if (lowerVertexCount >= level.vertices.length) return undefined;
  return {
    vertices: level.vertices.slice(0, lowerVertexCount).map((v) => [...v] as Vec3),
    faces: lowerFaces,
    mask: level.mask.slice(0, lowerVertexCount),
    faceSets: lowerFaceSets,
    colors: level.colors.slice(0, lowerVertexCount).map((c) => [...c] as Vec3),
  };
}
