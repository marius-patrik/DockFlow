import type { SectionCustomisation } from '@dockflow/plugin-music/functions/music-settings';

export function moveSection(
  sections: readonly SectionCustomisation[],
  id: string,
  delta: -1 | 1,
): SectionCustomisation[] {
  const out = sections.map((s) => ({ ...s }));
  const index = out.findIndex((s) => s.id === id);
  const target = index + delta;
  if (index < 0 || target < 0 || target >= out.length) return out;
  const [moved] = out.splice(index, 1);
  out.splice(target, 0, moved!);
  return out;
}
