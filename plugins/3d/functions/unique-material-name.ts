import type { BlenderMaterial } from './scene-types';

export function uniqueMaterialName(materials: BlenderMaterial[], base: string): string {
  const names = new Set(materials.map((m) => m.name));
  if (!names.has(base)) return base;
  for (let i = 1; ; i++) {
    const candidate = `${base}.${String(i).padStart(3, '0')}`;
    if (!names.has(candidate)) return candidate;
  }
}
