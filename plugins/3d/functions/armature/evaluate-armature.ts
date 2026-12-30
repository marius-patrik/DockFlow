import type { BlenderArmature, BlenderBone, Vec3 } from '../scene-types';
import { add } from './add';
import { ARMATURE_CATALOGUE } from './armature-catalogue';
import { boneById } from './bone-by-id';
import { length } from './length';
import { rotateEuler } from './rotate-euler';
import { sub } from './sub';

/** Posed head/tail per bone via FK parent chain. Rest mode (or a
 * bone with no pose) returns rest transforms. */
export function evaluateArmature(armature: BlenderArmature) {
  const posed = new Map<string, { head: Vec3; tail: Vec3; rotation: Vec3; scale: Vec3 }>();
  const warnings: string[] = [];
  const resolve = (
    bone: BlenderBone,
    depth: number,
  ): { head: Vec3; tail: Vec3; rotation: Vec3; scale: Vec3 } => {
    const cached = posed.get(bone.id);
    if (cached) return cached;
    if (depth > 512) throw new Error('Bone hierarchy too deep');
    const parent = bone.parentId ? boneById(armature, bone.parentId) : undefined;
    const rest = {
      head: bone.head,
      tail: bone.tail,
      rotation: [0, 0, 0] as Vec3,
      scale: [1, 1, 1] as Vec3,
    };
    if (armature.posePosition === 'rest') {
      posed.set(bone.id, rest);
      return rest;
    }
    let baseHead = bone.head;
    let parentRotation: Vec3 = [0, 0, 0];
    let parentScale: Vec3 = [1, 1, 1];
    if (parent) {
      const parentPosed = resolve(parent, depth + 1);
      // Child head rides the parent's posed frame around parent head.
      const offset = sub(bone.head, parent.head);
      const scaled: Vec3 = [
        offset[0] * (bone.inheritScale ? parentPosed.scale[0] : 1),
        offset[1] * (bone.inheritScale ? parentPosed.scale[1] : 1),
        offset[2] * (bone.inheritScale ? parentPosed.scale[2] : 1),
      ];
      baseHead = add(
        parentPosed.head,
        bone.inheritRotation ? rotateEuler(scaled, parentPosed.rotation) : scaled,
      );
      if (bone.inheritRotation) parentRotation = parentPosed.rotation;
      if (bone.inheritScale) parentScale = parentPosed.scale;
    }
    const rotation = add(parentRotation, bone.pose.rotation);
    const scale: Vec3 = [
      parentScale[0] * bone.pose.scale[0],
      parentScale[1] * bone.pose.scale[1],
      parentScale[2] * bone.pose.scale[2],
    ];
    const head = add(baseHead, rotateEuler(bone.pose.location, parentRotation));
    const direction = sub(bone.tail, bone.head);
    const scaledDirection: Vec3 = [
      direction[0] * scale[0],
      direction[1] * scale[1],
      direction[2] * scale[2],
    ];
    const tail = add(head, rotateEuler(scaledDirection, rotation));
    const result = { head, tail, rotation, scale };
    posed.set(bone.id, result);
    return result;
  };
  for (const bone of armature.bones) {
    resolve(bone, 0);
    if (length(sub(bone.tail, bone.head)) < 1e-6)
      warnings.push(`Bone ${bone.name} has zero length`);
    const parent = bone.parentId ? boneById(armature, bone.parentId) : undefined;
    if (parent && !bone.connected && length(sub(bone.head, parent.tail)) > 1e-4) {
      warnings.push(`Bone ${bone.name} is disconnected from parent ${parent.name}`);
    }
    for (const constraint of bone.constraints) {
      if (ARMATURE_CATALOGUE.unsolvedConstraints.includes(constraint.type)) {
        warnings.push(`${constraint.type} on ${bone.name} is modelled, not solved yet`);
      }
    }
  }
  return {
    armatureId: armature.id,
    posePosition: armature.posePosition,
    bones: armature.bones.map((bone) => {
      const result = posed.get(bone.id);
      return {
        id: bone.id,
        name: bone.name,
        parentId: bone.parentId ?? null,
        deform: bone.deform,
        restHead: bone.head,
        restTail: bone.tail,
        head: result?.head ?? bone.head,
        tail: result?.tail ?? bone.tail,
        rotation: result?.rotation ?? [0, 0, 0],
      };
    }),
    warnings,
  };
}
