import { APPEARANCE_SECTION_IDS } from './settings-surface';

export function isAppearanceSection(sectionId: string): boolean {
  return (APPEARANCE_SECTION_IDS as readonly string[]).includes(sectionId);
}
