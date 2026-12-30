import { isAppearanceSection } from './is-appearance-section';
import type { SettingsSurface } from './settings-surface';

export function sectionBelongsToSurface(sectionId: string, surface: SettingsSurface): boolean {
  return surface === 'appearance'
    ? isAppearanceSection(sectionId)
    : !isAppearanceSection(sectionId);
}
