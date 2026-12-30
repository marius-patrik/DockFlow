import type { BlenderArmature, BlenderBone } from '../scene-types';
import { boneById } from './bone-by-id';

export function requireBone(armature: BlenderArmature, id?: string): BlenderBone {
  const bone = boneById(armature, id) ?? armature.bones[0];
  if (!bone) throw new Error('No bone');
  return bone;
}
