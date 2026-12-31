import type { BlenderSceneDocument, Vec3 } from '../scene-types';
import { add } from './add';
import type { Triangle } from './baking-types';
import { scale3 } from './scale3';
import { worldMesh } from './world-mesh';

export function sceneTriangles(document: BlenderSceneDocument): Triangle[] {
  const triangles: Triangle[] = [];
  for (const object of document.objects) {
    if (!object.visible) continue;
    const world = worldMesh(object);
    if (!world) continue;
    for (const face of world.mesh.faces) {
      for (let i = 1; i + 1 < face.length; i++) {
        const a = world.positions[face[0] as number] as Vec3;
        const b = world.positions[face[i] as number] as Vec3;
        const c = world.positions[face[i + 1] as number] as Vec3;
        triangles.push({
          a,
          b,
          c,
          min: [Math.min(a[0], b[0], c[0]), Math.min(a[1], b[1], c[1]), Math.min(a[2], b[2], c[2])],
          max: [Math.max(a[0], b[0], c[0]), Math.max(a[1], b[1], c[1]), Math.max(a[2], b[2], c[2])],
          centroid: scale3(add(add(a, b), c), 1 / 3),
        });
      }
    }
  }
  return triangles;
}
