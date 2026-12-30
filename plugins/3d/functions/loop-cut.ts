import type { Edge, LoopCutOptions } from './bevel-loop-cut';
import { add } from './bevel-loop-cut-add';
import { dot } from './bevel-loop-cut-dot';
import { edgeFaces } from './bevel-loop-cut-edge-faces';
import { edgeKey } from './bevel-loop-cut-edge-key';
import { length } from './bevel-loop-cut-length';
import { lerp } from './bevel-loop-cut-lerp';
import { scale } from './bevel-loop-cut-scale';
import { sub } from './bevel-loop-cut-sub';
import type { BlenderMesh, Vec3 } from './scene-types';

export function loopCut(mesh: BlenderMesh, seed: Edge, options: LoopCutOptions = {}): BlenderMesh {
  const cuts = Math.max(1, Math.min(64, Math.floor(options.cuts ?? 1)));
  const factor = Math.max(0.001, Math.min(0.999, options.factor ?? 0.5));
  const smoothness = Math.max(0, Math.min(1, options.smoothness ?? 0));
  const baseFractions =
    cuts === 1 ? [factor] : Array.from({ length: cuts }, (_, i) => (i + 1) / (cuts + 1));
  const incident = edgeFaces(mesh);
  const seedKey = edgeKey(seed[0], seed[1]);
  if (!incident.has(seedKey)) throw new Error('Loop cut seed is not an edge of the mesh');

  const directed = (edge: Edge, reference: Edge): Edge => {
    const dir = sub(mesh.vertices[edge[1]] as Vec3, mesh.vertices[edge[0]] as Vec3);
    const ref = sub(mesh.vertices[reference[1]] as Vec3, mesh.vertices[reference[0]] as Vec3);
    return dot(dir, ref) < 0 ? [edge[1], edge[0]] : edge;
  };
  // Walk the ring in one direction from the seed through quad faces.
  const walk = (firstFace: number | undefined) => {
    const ring: Edge[] = [seed];
    const crossed: number[] = [];
    let current: Edge = seed;
    let faceIndex = firstFace;
    let closed = false;
    while (faceIndex !== undefined) {
      const face = mesh.faces[faceIndex] as number[];
      if (face.length !== 4) break;
      const at = face.findIndex(
        (v, i) => edgeKey(v, face[(i + 1) % 4] as number) === edgeKey(current[0], current[1]),
      );
      if (at < 0) break;
      const opposite: Edge = [face[(at + 2) % 4] as number, face[(at + 3) % 4] as number];
      crossed.push(faceIndex);
      if (edgeKey(opposite[0], opposite[1]) === seedKey) {
        closed = true;
        break;
      }
      if (ring.some(([a, b]) => edgeKey(a, b) === edgeKey(opposite[0], opposite[1]))) break;
      current = directed(opposite, current);
      ring.push(current);
      faceIndex = (incident.get(edgeKey(current[0], current[1])) ?? []).find(
        (f) => f !== faceIndex,
      );
    }
    return { ring, crossed, closed };
  };
  const seedFaces = incident.get(seedKey) as number[];
  const forward = walk(seedFaces[0]);
  let ring = forward.ring;
  let crossed = forward.crossed;
  if (!forward.closed && seedFaces.length > 1) {
    const backward = walk(seedFaces[1]);
    ring = [...backward.ring.slice(1).reverse(), ...forward.ring];
    crossed = [...backward.crossed, ...forward.crossed];
  }
  if (crossed.length === 0) {
    throw new Error('Loop cut needs a quad face on the seed edge');
  }
  const ringKeys = new Set(ring.map(([a, b]) => edgeKey(a, b)));
  const crossedSet = new Set(crossed);

  const vertices: Vec3[] = mesh.vertices.map((v) => [...v] as Vec3);
  // Inserted vertex per ring edge per fraction, in directed orientation.
  const inserted = new Map<string, number[]>();
  // Even mode: the reference distance comes from the seed edge, then
  // every ring edge places its cut that far from the measured side.
  const seedLength = length(sub(mesh.vertices[seed[1]] as Vec3, mesh.vertices[seed[0]] as Vec3));
  for (const [a, b] of ring) {
    const edgeLength = length(sub(mesh.vertices[b] as Vec3, mesh.vertices[a] as Vec3)) || 1;
    inserted.set(
      edgeKey(a, b),
      baseFractions.map((t) => {
        let fraction = t;
        if (options.even) {
          const distance = Math.min(t * seedLength, edgeLength * 0.999);
          fraction = options.flipped ? 1 - distance / edgeLength : distance / edgeLength;
        }
        vertices.push(lerp(mesh.vertices[a] as Vec3, mesh.vertices[b] as Vec3, fraction));
        return vertices.length - 1;
      }),
    );
  }
  if (smoothness > 0) {
    // Smooth each cut loop along its own sequence (ring order);
    // closed loops wrap, open strips keep their endpoints.
    for (let level = 0; level < cuts; level++) {
      const loop = ring.map(([a, b]) => (inserted.get(edgeKey(a, b)) as number[])[level] as number);
      const original = loop.map((v) => vertices[v] as Vec3);
      loop.forEach((vertex, i) => {
        const prev =
          original[i - 1] ?? (forward.closed ? original[original.length - 1] : undefined);
        const next = original[i + 1] ?? (forward.closed ? original[0] : undefined);
        if (!prev || !next) return;
        const average = scale(add(prev, next), 0.5);
        vertices[vertex] = lerp(original[i] as Vec3, average, smoothness * 0.5);
      });
    }
  }
  const pointAt = (edge: Edge, level: number): number => {
    // level 0..cuts+1 along the directed edge.
    if (level === 0) return edge[0];
    if (level === cuts + 1) return edge[1];
    return (inserted.get(edgeKey(edge[0], edge[1])) as number[])[level - 1] as number;
  };
  const ringEdge = (key: string) => ring.find(([a, b]) => edgeKey(a, b) === key) as Edge;

  const faces: number[][] = [];
  mesh.faces.forEach((face, faceIndex) => {
    if (!crossedSet.has(faceIndex) || face.length !== 4) {
      faces.push([...face]);
      return;
    }
    const at = face.findIndex((v, i) => ringKeys.has(edgeKey(v, face[(i + 1) % 4] as number)));
    if (at < 0) {
      faces.push([...face]);
      return;
    }
    const edgeA = ringEdge(edgeKey(face[at] as number, face[(at + 1) % 4] as number));
    const edgeB = ringEdge(edgeKey(face[(at + 2) % 4] as number, face[(at + 3) % 4] as number));
    // Levels run along the directed ring edges; winding follows whether
    // this face traverses edgeA in the directed orientation.
    const traversesDirected = face[at] === edgeA[0];
    for (let level = 0; level <= cuts; level++) {
      const quad = [
        pointAt(edgeA, level),
        pointAt(edgeA, level + 1),
        pointAt(edgeB, level + 1),
        pointAt(edgeB, level),
      ];
      faces.push(traversesDirected ? quad : [...quad].reverse());
    }
  });

  return {
    vertices,
    faces,
    ...(mesh.shadeSmooth !== undefined ? { shadeSmooth: mesh.shadeSmooth } : {}),
  };
}
