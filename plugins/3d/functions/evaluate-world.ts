import { activeWorld } from './active-world';
import { evaluateNodeTree } from './evaluate-node-tree';
import { mistFactor } from './mist-factor';
import type { BlenderSceneDocument, Vec3 } from './scene-types';
import type { ShaderSample } from './shader-evaluate';
import type { WorldEvaluation } from './worlds';

/** Evaluates the active world for a view direction + ray type.
 * Direction is the ray direction; the shading sample normal/view
 * carry it so Sky/Environment/Light Path nodes answer per ray. */
export function evaluateWorld(
  document: BlenderSceneDocument,
  sample: ShaderSample & { direction?: Vec3 } = {},
): WorldEvaluation {
  const world = activeWorld(document);
  const direction = sample.direction ?? sample.view ?? [0, 0, 1];
  if (!world) {
    const t = Math.min(1, Math.max(0, 0.5 + direction[2] * 0.5));
    const color: Vec3 = [0.9 + (0.15 - 0.9) * t, 0.75 + (0.35 - 0.75) * t, 0.55 + (0.8 - 0.55) * t];
    return {
      worldId: null,
      name: null,
      color,
      strength: 1,
      radiance: color,
      volumeColor: [0.5, 0.5, 0.5],
      volumeDensity: 0,
      mistFactor: 0,
      nodeCount: 0,
    };
  }
  let color = world.color;
  let strength = world.strength;
  let volumeColor: Vec3 = [0.5, 0.5, 0.5];
  let volumeDensity = 0;
  let nodeCount = 0;
  if (world.useNodes && world.nodeTree) {
    const evaluated = evaluateNodeTree(
      world.nodeTree,
      'worldOutput',
      { ...sample, normal: direction, view: direction },
      document.images ?? [],
      document.nodeGroups ?? [],
    );
    color = evaluated.closure.emissionColor;
    strength = evaluated.closure.emissionStrength;
    volumeColor = evaluated.closure.volumeColor;
    volumeDensity = evaluated.closure.volumeDensity;
    nodeCount = evaluated.nodeCount;
  }
  return {
    worldId: world.id,
    name: world.name,
    color,
    strength,
    radiance: [color[0] * strength, color[1] * strength, color[2] * strength],
    volumeColor,
    volumeDensity,
    mistFactor: mistFactor(world.mist, sample.distance ?? sample.rayLength ?? 0),
    nodeCount,
  };
}
