import { activeWorld } from './active-world';
import { applyShaderNodeOperator } from './apply-shader-node-operator';
import { createWorld } from './create-world';
import { defaultWorldTree } from './default-world-tree';
import { normalizeMist } from './normalize-mist';
import { normalizeWorlds } from './normalize-worlds';
import type { BlenderSceneDocument, BlenderWorld } from './scene-types';
import { uniqueWorldName } from './unique-world-name';
import type { WorldOperator, WorldOperatorOptions } from './worlds';
import { clampNum } from './worlds-clamp-num';
import { color3 } from './worlds-color3';
import { newWorldId } from './worlds-new-world-id';

/** Applies one world edit in place; throws plain errors. */
export function applyWorldOperator(
  document: BlenderSceneDocument,
  operator: WorldOperator,
  options: WorldOperatorOptions = {},
): { world: BlenderWorld | null } {
  const worlds = normalizeWorlds(document);
  const target = options.worldId
    ? worlds.find((w) => w.id === options.worldId)
    : activeWorld(document);
  const requireWorld = () => {
    if (!target) throw new Error('World not found');
    return target;
  };
  switch (operator) {
    case 'create': {
      const world = createWorld(uniqueWorldName(worlds, options.name?.trim() || 'World'));
      worlds.push(world);
      document.activeWorldId = world.id;
      return { world };
    }
    case 'duplicate': {
      const source = requireWorld();
      const copy: BlenderWorld = structuredClone(source);
      copy.id = newWorldId();
      copy.name = uniqueWorldName(worlds, source.name);
      worlds.push(copy);
      document.activeWorldId = copy.id;
      return { world: copy };
    }
    case 'rename': {
      const world = requireWorld();
      if (!options.name?.trim()) throw new Error('Name required');
      world.name = uniqueWorldName(
        worlds.filter((w) => w.id !== world.id),
        options.name.trim().slice(0, 200),
      );
      return { world };
    }
    case 'delete': {
      const world = requireWorld();
      if (worlds.length <= 1) throw new Error('Cannot delete the last world');
      document.worlds = worlds.filter((w) => w.id !== world.id);
      if (document.activeWorldId === world.id) document.activeWorldId = document.worlds[0]?.id;
      return { world: activeWorld(document) };
    }
    case 'setActive': {
      const world = requireWorld();
      document.activeWorldId = world.id;
      return { world };
    }
    case 'toggleFakeUser': {
      const world = requireWorld();
      world.fakeUser = !world.fakeUser;
      return { world };
    }
    case 'purgeUnused': {
      document.worlds = worlds.filter((w) => w.fakeUser || w.id === document.activeWorldId);
      return { world: activeWorld(document) };
    }
    case 'update': {
      const world = requireWorld();
      if (options.color) world.color = color3(options.color, world.color);
      if (options.strength !== undefined)
        world.strength = clampNum(options.strength, 0, 100000, world.strength);
      if (options.useNodes !== undefined) {
        world.useNodes = options.useNodes;
        if (world.useNodes && !world.nodeTree) world.nodeTree = defaultWorldTree(world);
      }
      if (options.mist) world.mist = normalizeMist({ ...world.mist, ...options.mist });
      return { world };
    }
    case 'treeOperator': {
      const world = requireWorld();
      if (!options.treeOperator || options.treeOperator === 'reset')
        throw new Error('Tree operator required');
      applyShaderNodeOperator(
        world,
        options.treeOperator,
        {
          ...options.treeOptions,
          defaultTree: defaultWorldTree(world),
        },
        document.nodeGroups ?? [],
      );
      world.useNodes = true;
      return { world };
    }
    case 'resetTree': {
      const world = requireWorld();
      world.nodeTree = defaultWorldTree(world);
      world.useNodes = true;
      return { world };
    }
  }
}
