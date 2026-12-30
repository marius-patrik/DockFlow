import { multiresOf } from './multires-of';
import type { BlenderMesh, BlenderMultiresLevel } from './scene-types';
import type { SculptData } from './sculpt-multires';
import { captureDisplacements } from './sculpt-multires-capture-displacements';
import { levelFromMesh } from './sculpt-multires-level-from-mesh';
import { meshFromLevel } from './sculpt-multires-mesh-from-level';
import { propagateHigher } from './sculpt-multires-propagate-higher';

/** Sync a sculpt edit (stroke/filter/mask/face-set/paint) into the
 * stack and propagate it upward. Topology-changing edits (remesh,
 * dyntopo) drop the stack, as in Blender. Meshes without multires
 * pass through untouched. */
export function syncMultiresAfterEdit(mesh: BlenderMesh): BlenderMesh {
  const multires = multiresOf(mesh);
  if (!multires) return mesh;
  const level = multires.levels[multires.sculptLevel] as BlenderMultiresLevel;
  if (mesh.vertices.length !== level.vertices.length || mesh.faces.length !== level.faces.length) {
    const data = mesh.sculpt as SculptData;
    return {
      ...mesh,
      sculpt: { mask: data.mask, faceSets: data.faceSets, colors: data.colors },
    };
  }
  const displacements = captureDisplacements(multires, multires.sculptLevel);
  multires.levels[multires.sculptLevel] = levelFromMesh(mesh);
  propagateHigher(multires, multires.sculptLevel, displacements);
  return meshFromLevel(mesh, multires, multires.sculptLevel);
}
