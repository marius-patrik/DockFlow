import type { BlenderMultiresLevel, Vec3 } from './scene-types';
import type { MultiresSubdivisionType, Subdivided } from './sculpt-multires';
import { add } from './sculpt-multires-add';
import { scale } from './sculpt-multires-scale';

const average = (points: Vec3[]): Vec3 =>
  scale(
    points.reduce<Vec3>((acc, p) => add(acc, p), [0, 0, 0]),
    1 / Math.max(1, points.length),
  );

/** One subdivision step. Original vertices keep their indices; edge
 * points follow, then face points. Child faces inherit face sets;
 * mask/paint interpolate (edge = endpoint average, face = corner
 * average). */
export function subdivideLevel(
  level: BlenderMultiresLevel,
  type: MultiresSubdivisionType,
): Subdivided {
  const facePoints = level.faces.map((face) => average(face.map((v) => level.vertices[v] as Vec3)));
  const edgeFaces = new Map<string, number[]>();
  const edgeEnds = new Map<string, [number, number]>();
  level.faces.forEach((face, fi) => {
    face.forEach((a, i) => {
      const b = face[(i + 1) % face.length] as number;
      const key = a < b ? `${a}-${b}` : `${b}-${a}`;
      edgeEnds.set(key, a < b ? [a, b] : [b, a]);
      edgeFaces.set(key, [...(edgeFaces.get(key) ?? []), fi]);
    });
  });
  const vertices: Vec3[] = [];
  const mask: number[] = [];
  const colors: Vec3[] = [];
  // Vertex points.
  const vertexFaces: number[][] = level.vertices.map(() => []);
  const vertexEdges: string[][] = level.vertices.map(() => []);
  level.faces.forEach((face, fi) => {
    for (const v of face) vertexFaces[v]?.push(fi);
  });
  for (const [key, [a, b]] of edgeEnds) {
    vertexEdges[a]?.push(key);
    vertexEdges[b]?.push(key);
  }
  level.vertices.forEach((p, v) => {
    let point: Vec3;
    if (type === 'simple') {
      point = [...p] as Vec3;
    } else {
      const faces = vertexFaces[v] as number[];
      const edges = vertexEdges[v] as string[];
      const boundary = edges.filter((k) => (edgeFaces.get(k) as number[]).length !== 2);
      if (boundary.length === 2) {
        const others = boundary.map((k) => {
          const [a, b] = edgeEnds.get(k) as [number, number];
          return level.vertices[a === v ? b : a] as Vec3;
        });
        point = scale(add(scale(p, 6), add(others[0] as Vec3, others[1] as Vec3)), 1 / 8);
      } else if (faces.length === 0 || edges.length === 0) {
        point = [...p] as Vec3;
      } else {
        const n = edges.length;
        const q = average(faces.map((fi) => facePoints[fi] as Vec3));
        const r = average(
          edges.map((k) => {
            const [a, b] = edgeEnds.get(k) as [number, number];
            return scale(add(level.vertices[a] as Vec3, level.vertices[b] as Vec3), 0.5);
          }),
        );
        point = scale(add(add(q, scale(r, 2)), scale(p, n - 3)), 1 / n);
      }
    }
    vertices.push(point);
    mask.push(level.mask[v] as number);
    colors.push([...(level.colors[v] as Vec3)] as Vec3);
  });
  // Edge points.
  const edgePointIndex = new Map<string, number>();
  for (const [key, [a, b]] of edgeEnds) {
    const pa = level.vertices[a] as Vec3;
    const pb = level.vertices[b] as Vec3;
    const faces = edgeFaces.get(key) as number[];
    const point =
      type === 'catmullClark' && faces.length === 2
        ? scale(
            add(
              add(pa, pb),
              add(facePoints[faces[0] as number] as Vec3, facePoints[faces[1] as number] as Vec3),
            ),
            0.25,
          )
        : scale(add(pa, pb), 0.5);
    edgePointIndex.set(key, vertices.length);
    vertices.push(point);
    mask.push(((level.mask[a] as number) + (level.mask[b] as number)) / 2);
    colors.push(average([level.colors[a] as Vec3, level.colors[b] as Vec3]));
  }
  // Face points.
  const facePointIndex = facePoints.map((p, fi) => {
    vertices.push(p);
    const face = level.faces[fi] as number[];
    mask.push(face.reduce((sum, v) => sum + (level.mask[v] as number), 0) / face.length);
    colors.push(average(face.map((v) => level.colors[v] as Vec3)));
    return vertices.length - 1;
  });
  const faces: number[][] = [];
  const faceSets: number[] = [];
  level.faces.forEach((face, fi) => {
    face.forEach((v, i) => {
      const next = face[(i + 1) % face.length] as number;
      const prev = face[(i - 1 + face.length) % face.length] as number;
      const eNext = edgePointIndex.get(v < next ? `${v}-${next}` : `${next}-${v}`) as number;
      const ePrev = edgePointIndex.get(v < prev ? `${v}-${prev}` : `${prev}-${v}`) as number;
      faces.push([v, eNext, facePointIndex[fi] as number, ePrev]);
      faceSets.push(level.faceSets[fi] as number);
    });
  });
  const subdivided: BlenderMultiresLevel = { vertices, faces, mask, faceSets, colors };
  return { level: subdivided, basePositions: vertices.map((v) => [...v] as Vec3) };
}
