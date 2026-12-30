import type { BlenderArmature } from '../scene-types';

export function selectCollectionBones(armature: BlenderArmature, collectionId: string): string[] {
  return armature.bones.filter((bone) => bone.collections.includes(collectionId)).map((b) => b.id);
}
