import type { BlenderArmature } from '../scene-types';

export const childrenOf = (armature: BlenderArmature, id: string) =>
  armature.bones.filter((bone) => bone.parentId === id);
