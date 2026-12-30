import type { LatticeDeformContext } from './evaluate-lattice';
import { evaluateLatticePoint } from './evaluate-lattice-point';
import { evaluateTransform } from './evaluate-transform';
import { inverseTransformPoint } from './inverse-transform-point';
import type { BlenderMesh, BlenderObject, Vec3 } from './scene-types';
import { transformPoint } from './transform-point';

/** Deform a mesh by a lattice object (the Lattice modifier core).
 * Vertices outside the lattice box stay put unless the lattice has
 * useOutside set; strength blends deformed against original. */
export function latticeDeformMesh(
  mesh: BlenderMesh,
  latticeObject: BlenderObject,
  context: LatticeDeformContext,
  strength: number,
): BlenderMesh {
  const lattice = latticeObject.lattice;
  if (!lattice || latticeObject.id === context.object.id || strength === 0) {
    return {
      vertices: mesh.vertices.map((v) => [...v] as Vec3),
      faces: mesh.faces.map((f) => [...f]),
      ...(mesh.shadeSmooth !== undefined ? { shadeSmooth: mesh.shadeSmooth } : {}),
    };
  }
  const targetTransform = evaluateTransform(context.object, context.objects);
  const latticeTransform = evaluateTransform(latticeObject, context.objects);
  const vertices = mesh.vertices.map((vertex) => {
    const world = transformPoint(targetTransform, vertex);
    const local = inverseTransformPoint(latticeTransform, world);
    const u = local[0] + 0.5;
    const v = local[1] + 0.5;
    const w = local[2] + 0.5;
    const outside = u < 0 || u > 1 || v < 0 || v > 1 || w < 0 || w > 1;
    if (outside && !lattice.useOutside) return [...vertex] as Vec3;
    const deformedLocal = evaluateLatticePoint(lattice, u, v, w);
    const deformedWorld = transformPoint(latticeTransform, deformedLocal);
    const deformed = inverseTransformPoint(targetTransform, deformedWorld);
    return vertex.map(
      (value, axis) => value + ((deformed[axis] as number) - value) * strength,
    ) as Vec3;
  });
  return {
    vertices,
    faces: mesh.faces.map((f) => [...f]),
    ...(mesh.shadeSmooth !== undefined ? { shadeSmooth: mesh.shadeSmooth } : {}),
  };
}
