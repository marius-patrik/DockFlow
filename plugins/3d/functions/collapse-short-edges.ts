import type { BlenderMesh, Vec3 } from './scene-types';
import { clampSculptValue, cloneSculptMesh, sculptDataOf } from './sculpt';
import { distance } from './sculpt-stroke-distance';
import { lerpVec } from './sculpt-stroke-lerp-vec';

/** Collapse edges shorter than maxLength whose midpoint lies within
 * radius of centre (Simplify brush / dyntopo collapse). Shortest
 * first, one collapse per pass so indices stay valid; sculpt mask/
 * colour and paint weights average onto the merged vertex, face
 * sets/hidden carry over, degenerate faces drop, multires stack
 * drops (topology change, as with remesh/trim). */
export function collapseShortEdges(
  mesh: BlenderMesh,
  centre: Vec3,
  radius: number,
  maxLength: number,
): BlenderMesh {
  let result = cloneSculptMesh(mesh);
  if (result.sculpt) delete result.sculpt.multires;
  const limit = clampSculptValue(maxLength, 0.0001, 10);
  for (let pass = 0; pass < 512; pass++) {
    const edges = new Map<string, [number, number]>();
    for (const face of result.faces) {
      for (let i = 0; i < face.length; i++) {
        const a = face[i] as number;
        const b = face[(i + 1) % face.length] as number;
        if (a !== b) edges.set(a < b ? `${a}-${b}` : `${b}-${a}`, a < b ? [a, b] : [b, a]);
      }
    }
    let shortest: [number, number] | null = null;
    let shortestLength = limit;
    for (const [a, b] of edges.values()) {
      const va = result.vertices[a] as Vec3;
      const vb = result.vertices[b] as Vec3;
      const length = distance(va, vb);
      if (length >= shortestLength) continue;
      const midpoint = lerpVec(va, vb, 0.5);
      if (radius > 0 && distance(midpoint, centre) > radius) continue;
      shortest = [a, b];
      shortestLength = length;
    }
    if (!shortest) break;
    const [keep, drop] = shortest;
    const data = sculptDataOf(result);
    const keepVertex = result.vertices[keep] as Vec3;
    const dropVertex = result.vertices[drop] as Vec3;
    const merged = lerpVec(keepVertex, dropVertex, 0.5);
    const remap = new Map<number, number>();
    const vertices: Vec3[] = [];
    const mask: number[] = [];
    const colors: Vec3[] = [];
    const groupWeights = (result.paint?.vertexGroups ?? []).map(() => [] as number[]);
    const indexOf = (v: number): number => {
      const source = v === drop ? keep : v;
      let next = remap.get(source);
      if (next === undefined) {
        next = vertices.length;
        remap.set(source, next);
        if (source === keep) {
          vertices.push(merged);
          mask.push(((data.mask[keep] as number) + (data.mask[drop] as number)) / 2);
          const ca = data.colors[keep] as Vec3;
          const cb = data.colors[drop] as Vec3;
          colors.push(lerpVec(ca, cb, 0.5));
          groupWeights.forEach((weights, g) => {
            const group = result.paint?.vertexGroups[g];
            weights.push(((group?.weights[keep] ?? 0) + (group?.weights[drop] ?? 0)) / 2);
          });
        } else {
          vertices.push([...(result.vertices[source] as Vec3)] as Vec3);
          mask.push(data.mask[source] as number);
          colors.push([...(data.colors[source] as Vec3)] as Vec3);
          groupWeights.forEach((weights, g) => {
            weights.push(result.paint?.vertexGroups[g]?.weights[source] ?? 0);
          });
        }
      }
      return next;
    };
    const faces: number[][] = [];
    const faceSets: number[] = [];
    const hiddenFaces: boolean[] = [];
    result.faces.forEach((face, faceIndex) => {
      const mapped = [...new Set(face.map(indexOf))];
      if (mapped.length < 3) return;
      faces.push(mapped);
      faceSets.push(data.faceSets[faceIndex] as number);
      hiddenFaces.push(data.hiddenFaces?.[faceIndex] ?? false);
    });
    result = {
      vertices,
      faces,
      shadeSmooth: result.shadeSmooth,
      sculpt: { mask, faceSets, colors, hiddenFaces },
      ...(result.paint
        ? {
            paint: {
              vertexGroups: result.paint.vertexGroups.map((group, g) => ({
                name: group.name,
                weights: groupWeights[g] as number[],
                ...(group.locked ? { locked: true } : {}),
              })),
              ...(result.paint.activeGroup ? { activeGroup: result.paint.activeGroup } : {}),
              palettes: result.paint.palettes,
            },
          }
        : {}),
    };
  }
  return result;
}
