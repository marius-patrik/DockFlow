import type { BlenderArmature, BlenderSkinMode, Vec3 } from '../scene-types';
import { distanceToSegment } from './distance-to-segment';

/** Skin weights per deform bone for the given vertices. */
export function computeSkinWeights(
  armature: BlenderArmature,
  vertices: Vec3[],
  mode: BlenderSkinMode,
): Record<string, number[]> {
  const deformBones = armature.bones.filter((bone) => bone.deform);
  const weights: Record<string, number[]> = {};
  for (const bone of deformBones) weights[bone.name] = vertices.map(() => 0);
  if (mode === 'empty' || deformBones.length === 0) return weights;
  vertices.forEach((vertex, index) => {
    const raw = deformBones.map((bone) => {
      const distance = distanceToSegment(vertex, bone.head, bone.tail);
      if (mode === 'envelope') {
        const reach =
          bone.envelopeDistance + Math.max(bone.envelopeHeadRadius, bone.envelopeTailRadius);
        return distance >= reach ? 0 : (1 - distance / reach) ** 2;
      }
      return 1 / (distance * distance + 0.001);
    });
    // Keep the strongest four influences, then normalise.
    const ranked = raw
      .map((value, boneIndex) => ({ value, boneIndex }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 4)
      .filter((entry) => entry.value > 0);
    const total = ranked.reduce((sum, entry) => sum + entry.value, 0);
    if (total <= 0) return;
    for (const entry of ranked) {
      const bone = deformBones[entry.boneIndex];
      if (bone) {
        const column = weights[bone.name];
        if (column) column[index] = entry.value / total;
      }
    }
  });
  return weights;
}
