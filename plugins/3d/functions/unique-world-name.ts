import type { BlenderWorld } from './scene-types';

export function uniqueWorldName(worlds: BlenderWorld[], base: string): string {
  const names = new Set(worlds.map((w) => w.name));
  if (!names.has(base)) return base;
  for (let i = 1; ; i++) {
    const candidate = `${base}.${String(i).padStart(3, '0')}`;
    if (!names.has(candidate)) return candidate;
  }
}
