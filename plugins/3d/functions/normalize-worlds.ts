import { normalizeNodeGroups } from './node-groups';
import { normalizeWorld } from './normalize-world';
import type { BlenderSceneDocument, BlenderWorld } from './scene-types';
import { uniqueWorldName } from './unique-world-name';

/** Junk-tolerant document normalisation: unique ids, unique names,
 * dangling active id repaired to the first world. A document with
 * no worlds stays worldless (older scenes; evaluation falls back
 * to the neutral gradient). */
export function normalizeWorlds(document: BlenderSceneDocument): BlenderWorld[] {
  normalizeNodeGroups(document);
  const seen = new Set<string>();
  const names = new Set<string>();
  const worlds: BlenderWorld[] = [];
  for (const raw of (document.worlds ?? []).slice(0, 64)) {
    const world = normalizeWorld(raw, document);
    if (!world || seen.has(world.id)) continue;
    seen.add(world.id);
    if (names.has(world.name)) world.name = uniqueWorldName(worlds, world.name);
    names.add(world.name);
    worlds.push(world);
  }
  document.worlds = worlds;
  if (!worlds.some((w) => w.id === document.activeWorldId)) document.activeWorldId = worlds[0]?.id;
  return worlds;
}
