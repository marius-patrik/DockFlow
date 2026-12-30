import type { BlenderArmature } from '../scene-types';

export const boneByName = (armature: BlenderArmature, name: string) =>
  armature.bones.find((bone) => bone.name === name);
