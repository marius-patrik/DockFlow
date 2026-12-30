import type { BlenderArmature } from '../scene-types';
import { evaluateArmature } from './evaluate-armature';
import { identityPose } from './identity-pose';

/** Motion paths: posed head of each bone across pose-library assets. */
export function motionPaths(armature: BlenderArmature) {
  return armature.bones.map((bone) => ({
    boneId: bone.id,
    name: bone.name,
    points: armature.poseLibrary.map((asset) => {
      const clone: BlenderArmature = structuredClone(armature);
      for (const cloneBone of clone.bones) {
        cloneBone.pose = asset.transforms[cloneBone.id] ?? identityPose();
      }
      clone.posePosition = 'pose';
      const evaluated = evaluateArmature(clone).bones.find((entry) => entry.id === bone.id);
      return evaluated?.head ?? bone.head;
    }),
  }));
}
