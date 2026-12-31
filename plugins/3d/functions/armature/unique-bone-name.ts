import type { BlenderArmature } from '../scene-types';
import { boneByName } from './bone-by-name';

export function uniqueBoneName(armature: BlenderArmature, base: string): string {
  if (!boneByName(armature, base)) return base;
  let suffix = 1;
  while (boneByName(armature, `${base}.${String(suffix).padStart(3, '0')}`)) suffix++;
  return `${base}.${String(suffix).padStart(3, '0')}`;
}
