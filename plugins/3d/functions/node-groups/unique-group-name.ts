import type { BlenderNodeGroup } from '../scene-types';

export function uniqueGroupName(groups: BlenderNodeGroup[], base: string): string {
  const names = new Set(groups.map((g) => g.name));
  if (!names.has(base)) return base;
  for (let i = 1; ; i++) {
    const candidate = `${base}.${String(i).padStart(3, '0')}`;
    if (!names.has(candidate)) return candidate;
  }
}
