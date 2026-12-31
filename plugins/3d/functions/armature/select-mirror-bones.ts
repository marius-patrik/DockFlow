import type { BlenderArmature } from '../scene-types';
import { boneById } from './bone-by-id';
import { boneByName } from './bone-by-name';
import { mirrorBoneName } from './mirror-bone-name';

export function selectMirrorBones(armature: BlenderArmature, boneIds: string[]): string[] {
  const out = new Set<string>();
  for (const id of boneIds) {
    const bone = boneById(armature, id);
    if (!bone) continue;
    const mirror = boneByName(armature, mirrorBoneName(bone.name));
    if (mirror) out.add(mirror.id);
  }
  return [...out];
}
