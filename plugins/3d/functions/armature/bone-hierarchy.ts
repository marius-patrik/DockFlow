import type { BlenderArmature } from '../scene-types';
import { boneById } from './bone-by-id';
import { childrenOf } from './children-of';

export function boneHierarchy(armature: BlenderArmature, boneId: string): string[] {
  const out: string[] = [];
  const walk = (id: string) => {
    out.push(id);
    for (const child of childrenOf(armature, id)) walk(child.id);
  };
  if (boneById(armature, boneId)) walk(boneId);
  return out;
}
