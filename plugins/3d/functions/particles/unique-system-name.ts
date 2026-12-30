import type { BlenderSceneDocument } from '../scene-types';

export function uniqueSystemName(document: BlenderSceneDocument, base: string): string {
  const names = new Set((document.particleSystems ?? []).map((system) => system.name));
  if (!names.has(base)) return base;
  let i = 1;
  while (names.has(`${base}.${String(i).padStart(3, '0')}`)) i += 1;
  return `${base}.${String(i).padStart(3, '0')}`;
}
