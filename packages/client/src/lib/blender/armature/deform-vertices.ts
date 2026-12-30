import type { BlenderArmature, Vec3 } from '../scene-types';
import { add } from './add';
import { evaluateArmature } from './evaluate-armature';
import { rotateEuler } from './rotate-euler';
import { scaleVec } from './scale-vec';
import { sub } from './sub';

/** Linear-blend skinning: deform vertices by posed bones. */
export function deformVertices(
  armature: BlenderArmature,
  vertices: Vec3[],
  weights: Record<string, number[]>,
): Vec3[] {
  const evaluation = evaluateArmature(armature);
  const posedByName = new Map(evaluation.bones.map((bone) => [bone.name, bone]));
  return vertices.map((vertex, index) => {
    let total = 0;
    let result: Vec3 = [0, 0, 0];
    for (const [name, column] of Object.entries(weights)) {
      const weight = column[index] ?? 0;
      const bone = posedByName.get(name);
      if (!bone || weight <= 0) continue;
      // Rotate the vertex around the rest head, then move to posed head.
      const local = sub(vertex, bone.restHead);
      const moved = add(bone.head, rotateEuler(local, bone.rotation as Vec3));
      result = add(result, scaleVec(moved, weight));
      total += weight;
    }
    if (total <= 0) return vertex;
    return scaleVec(result, 1 / total);
  });
}
