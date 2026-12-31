import type { SectionCustomisation } from '@dockflow/lib/music/music-settings';

export function toggleSection(
  sections: readonly SectionCustomisation[],
  id: string,
): SectionCustomisation[] {
  return sections.map((s) =>
    s.id === id && id !== 'settings' ? { ...s, visible: !s.visible } : { ...s },
  );
}
