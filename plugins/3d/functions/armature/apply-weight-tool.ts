import type { BlenderArmature, BlenderSceneDocument, Vec3 } from '../scene-types';
import type { ArmatureOperatorOptions } from './armature-catalogue';
import { clamp } from './clamp';
import { ensurePaint } from './ensure-paint';
import { length } from './length';
import { meshOf } from './mesh-of';
import { mirrorBoneName } from './mirror-bone-name';
import { sub } from './sub';

export function applyWeightTool(
  document: BlenderSceneDocument,
  armature: BlenderArmature,
  options: ArmatureOperatorOptions,
): string {
  const object = meshOf(document, options.objectId ?? armature.skinBindings[0]?.objectId);
  const paint = ensurePaint(object);
  const vertexCount = object.mesh?.vertices.length ?? 0;
  const tool = options.tool ?? 'normalizeAll';
  const amount = options.amount ?? 0.01;
  const deformNames = armature.bones.filter((bone) => bone.deform).map((bone) => bone.name);
  if (tool === 'fixDeformBones') {
    paint.vertexGroups = paint.vertexGroups.filter(
      (group) => deformNames.includes(group.name) || group.locked,
    );
    for (const name of deformNames) {
      if (!paint.vertexGroups.some((group) => group.name === name)) {
        paint.vertexGroups.push({ name, weights: Array(vertexCount).fill(0) });
      }
    }
  } else if (tool === 'removeUnused') {
    paint.vertexGroups = paint.vertexGroups.filter(
      (group) => group.locked || group.weights.some((weight) => weight > 0),
    );
  } else if (tool === 'sortByHierarchy') {
    const order = new Map(armature.bones.map((bone, index) => [bone.name, index]));
    paint.vertexGroups.sort((a, b) => (order.get(a.name) ?? 9999) - (order.get(b.name) ?? 9999));
  } else if (tool === 'mirrorWeights') {
    const vertices = object.mesh?.vertices ?? [];
    for (const group of paint.vertexGroups) {
      if (group.locked) continue;
      const mirrorName = mirrorBoneName(group.name);
      const target =
        paint.vertexGroups.find((entry) => entry.name === mirrorName) ??
        (mirrorName !== group.name
          ? (paint.vertexGroups.push({ name: mirrorName, weights: Array(vertexCount).fill(0) }),
            paint.vertexGroups[paint.vertexGroups.length - 1])
          : group);
      if (!target || target.locked) continue;
      const source = [...group.weights];
      vertices.forEach((vertex, index) => {
        const mirrored: Vec3 = [-vertex[0], vertex[1], vertex[2]];
        let best = -1;
        let bestDistance = Number.POSITIVE_INFINITY;
        vertices.forEach((candidate, candidateIndex) => {
          const distance = length(sub(candidate, mirrored));
          if (distance < bestDistance) {
            bestDistance = distance;
            best = candidateIndex;
          }
        });
        if (best >= 0) target.weights[best] = source[index] ?? 0;
      });
    }
  } else {
    for (const group of paint.vertexGroups) {
      if (group.locked) continue;
      group.weights = group.weights.map((weight) => {
        if (tool === 'clean') return weight < amount ? 0 : weight;
        if (tool === 'quantize') return amount > 0 ? Math.round(weight / amount) * amount : weight;
        if (tool === 'level') return clamp(weight + amount, 0, 1);
        return weight;
      });
    }
    if (tool === 'normalizeAll' || tool === 'limitTotal' || tool === 'clean') {
      const limit =
        tool === 'limitTotal' ? Math.max(1, Math.round(amount)) : Number.POSITIVE_INFINITY;
      for (let index = 0; index < vertexCount; index++) {
        const entries = paint.vertexGroups
          .filter((group) => !group.locked)
          .map((group) => ({ group, weight: group.weights[index] ?? 0 }))
          .sort((a, b) => b.weight - a.weight);
        entries.forEach((entry, rank) => {
          if (rank >= limit) entry.group.weights[index] = 0;
        });
        const total = entries.reduce((sum, entry) => sum + (entry.group.weights[index] ?? 0), 0);
        if (total > 0) {
          for (const entry of entries)
            entry.group.weights[index] = (entry.group.weights[index] ?? 0) / total;
        }
      }
    }
  }
  return `Weight tool ${tool} applied to ${object.name}`;
}
