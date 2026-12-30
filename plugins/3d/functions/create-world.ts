import { defaultMist } from './default-mist';
import { defaultWorldTree } from './default-world-tree';
import type { BlenderWorld } from './scene-types';
import { newWorldId } from './worlds-new-world-id';

export function createWorld(name = 'World'): BlenderWorld {
  const world: BlenderWorld = {
    id: newWorldId(),
    name,
    fakeUser: false,
    useNodes: true,
    color: [0.05, 0.05, 0.05],
    strength: 1,
    mist: defaultMist(),
  };
  world.nodeTree = defaultWorldTree(world);
  return world;
}
