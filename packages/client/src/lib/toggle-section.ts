import type { SectionCustomisation } from '@dockflow/plugin-music/functions/music-settings';

export function toggleSection(
  sections: readonly SectionCustomisation[],
  id: string,
): SectionCustomisation[] {
  return sections.map((s) =>
    s.id === id && id !== 'settings' ? { ...s, visible: !s.visible } : { ...s },
  );
}
