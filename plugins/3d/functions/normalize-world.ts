import { normalizeMist } from './normalize-mist';
import { normalizeShaderTree } from './normalize-shader-tree';
import type { BlenderSceneDocument, BlenderWorld } from './scene-types';
import { clampNum } from './worlds-clamp-num';
import { color3 } from './worlds-color3';

export function normalizeWorld(
  value: unknown,
  document: BlenderSceneDocument,
): BlenderWorld | null {
  const raw = (value ?? {}) as Partial<BlenderWorld>;
  if (typeof raw.id !== 'string' || !raw.id) return null;
  const world: BlenderWorld = {
    id: raw.id.slice(0, 100),
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 200) : 'World',
    fakeUser: raw.fakeUser === true,
    useNodes: raw.useNodes !== false,
    color: color3(raw.color, [0.05, 0.05, 0.05]),
    strength: clampNum(raw.strength, 0, 100000, 1),
    mist: normalizeMist(raw.mist),
  };
  if (raw.nodeTree) world.nodeTree = normalizeShaderTree(raw.nodeTree, document.nodeGroups ?? []);
  return world;
}
