import { sectionBelongsToSurface } from './section-belongs-to-surface';
import type { SettingsSurface } from './settings-surface';

/** Initial form section for a surface: its namesake section when one
 *  exists (Appearance opens on Appearance, not Layout — schema order
 *  puts Layout first), else the first section belonging to it. */
export function firstSectionIdForSurface(
  sections: readonly { id: string }[],
  surface: SettingsSurface,
): string {
  const own = sections.filter((section) => sectionBelongsToSurface(section.id, surface));
  return own.find((section) => section.id === surface)?.id ?? own[0]?.id ?? '';
}
