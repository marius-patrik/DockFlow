import type { BlenderMesh, Vec3 } from './scene-types';
import { sculptDataOf } from './sculpt';

/** Remove faces matching the predicate, compact vertices, remap
 * mask/colour/face-set/hidden arrays, drop the multires stack. */
export function trimFaces(
  mesh: BlenderMesh,
  remove: (face: number[], faceIndex: number) => boolean,
): BlenderMesh {
  const data = sculptDataOf(mesh);
  const keptFaces: number[][] = [];
  const keptFaceSets: number[] = [];
  const keptHidden: boolean[] = [];
  mesh.faces.forEach((face, faceIndex) => {
    if (remove(face, faceIndex)) return;
    keptFaces.push(face);
    keptFaceSets.push(data.faceSets[faceIndex] as number);
    keptHidden.push(data.hiddenFaces?.[faceIndex] ?? false);
  });
  const remap = new Map<number, number>();
  const vertices: Vec3[] = [];
  const mask: number[] = [];
  const colors: Vec3[] = [];
  const faces = keptFaces.map((face) =>
    face.map((v) => {
      let next = remap.get(v);
      if (next === undefined) {
        next = vertices.length;
        remap.set(v, next);
        vertices.push([...(mesh.vertices[v] as Vec3)] as Vec3);
        mask.push(data.mask[v] as number);
        colors.push([...(data.colors[v] as Vec3)] as Vec3);
      }
      return next;
    }),
  );
  return {
    vertices,
    faces,
    shadeSmooth: mesh.shadeSmooth,
    sculpt: { mask, faceSets: keptFaceSets, colors, hiddenFaces: keptHidden },
  };
}
