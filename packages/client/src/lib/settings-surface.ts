/**
 * Settings surfaces (2026-12-28): the Appearance tab owns every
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
  'workspaces',
  'host-access',
  'account',
  'remote-servers',
  'language-servers',
  'plugins',
  'history',
  'json',
] as const;
