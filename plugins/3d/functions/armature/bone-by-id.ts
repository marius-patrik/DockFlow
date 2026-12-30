import type { BlenderArmature } from '../scene-types';

export const boneById = (armature: BlenderArmature, id?: string) =>
  armature.bones.find((bone) => bone.id === id);
