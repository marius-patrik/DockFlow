import type { BlenderArmature, BlenderSceneDocument } from '../scene-types';
import { normalizeArmatures } from './normalize-armatures';

export function requireArmature(document: BlenderSceneDocument, id?: string): BlenderArmature {
  const armatures = normalizeArmatures(document);
  const armature = id ? armatures.find((entry) => entry.id === id) : armatures[0];
  if (!armature) throw new Error('No armature');
  return armature;
}
