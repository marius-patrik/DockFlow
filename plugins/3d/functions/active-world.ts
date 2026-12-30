import type { BlenderSceneDocument, BlenderWorld } from './scene-types';

export function activeWorld(document: BlenderSceneDocument): BlenderWorld | null {
  const worlds = document.worlds ?? [];
  return worlds.find((w) => w.id === document.activeWorldId) ?? worlds[0] ?? null;
}
