/**
 * Settings surfaces (Patrik 2026-12-28): the Appearance tab owns every
 * appearance setting — Layout + Appearance form sections, Profiles &
 * themes, Theme variables, Pinned panels, Window rules and shell-layout
 * editing. Preferences owns everything else. The partition is total and
 * disjoint: no setting or view appears in both panels.
 */
export type SettingsSurface = 'appearance' | 'preferences';

export const APPEARANCE_SECTION_IDS = ['layout', 'appearance'] as const;

export const APPEARANCE_VIEW_IDS = ['profiles', 'theme', 'pinned', 'window-rules'] as const;

export const PREFERENCES_VIEW_IDS = [
  'keybindings',
  'context-menu',
  'host-access',
  'remote-servers',
  'language-servers',
  'json',
] as const;

export function isAppearanceSection(sectionId: string): boolean {
  return (APPEARANCE_SECTION_IDS as readonly string[]).includes(sectionId);
}

export function sectionBelongsToSurface(sectionId: string, surface: SettingsSurface): boolean {
  return surface === 'appearance'
    ? isAppearanceSection(sectionId)
    : !isAppearanceSection(sectionId);
}

export function viewBelongsToSurface(viewId: string, surface: SettingsSurface): boolean {
  if (viewId === 'form') return true;
  const ids: readonly string[] =
    surface === 'appearance' ? APPEARANCE_VIEW_IDS : PREFERENCES_VIEW_IDS;
  return ids.includes(viewId);
}

export function surfaceTitle(surface: SettingsSurface): string {
  return surface === 'appearance' ? 'Appearance' : 'Preferences';
}

/** First form section belonging to a surface (panel initial section). */
export function firstSectionIdForSurface(
  sections: readonly { id: string }[],
  surface: SettingsSurface,
): string {
  return sections.find((section) => sectionBelongsToSurface(section.id, surface))?.id ?? '';
}

/** Deep-linked tab if it belongs to this surface, else the form view. */
export function initialSettingsTab(surface: SettingsSurface, pending: string | null): string {
  return pending && viewBelongsToSurface(pending, surface) ? pending : 'form';
}
