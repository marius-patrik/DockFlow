import { cloneMultires } from '@/lib/blender/clone-multires';
import { multiresOf } from '@/lib/blender/multires-of';
import type { BlenderMesh, Vec3 } from '@/lib/blender/scene-types/object-types';
import { clamp, type SculptData } from './sculpt-types';

/** Sculpt arrays aligned to the mesh, repairing any length drift. */
export function sculptDataOf(mesh: BlenderMesh): SculptData {
  const data = mesh.sculpt;
  const mask = mesh.vertices.map((_, i) => clamp(data?.mask[i] ?? 0, 0, 1));
  const faceSets = mesh.faces.map((_, i) => Math.max(0, Math.round(data?.faceSets[i] ?? 0)));
  const colors = mesh.vertices.map((_, i) => {
    const c = data?.colors[i];
    return c
      ? ([clamp(c[0], 0, 1), clamp(c[1], 0, 1), clamp(c[2], 0, 1)] as Vec3)
      : ([1, 1, 1] as Vec3);
  });
  const multires = multiresOf(mesh);
  const hiddenFaces = mesh.faces.map((_, i) => data?.hiddenFaces?.[i] === true);
  return {
    mask,
    faceSets,
    colors,
    hiddenFaces,
    ...(multires ? { multires: cloneMultires(multires) } : {}),
  };
}
