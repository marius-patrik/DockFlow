import {
  APPEARANCE_VIEW_IDS,
  PREFERENCES_VIEW_IDS,
  type SettingsSurface,
} from './settings-surface';

export function viewBelongsToSurface(viewId: string, surface: SettingsSurface): boolean {
  if (viewId === 'form') return true;
  const ids: readonly string[] =
    surface === 'appearance' ? APPEARANCE_VIEW_IDS : PREFERENCES_VIEW_IDS;
  return ids.includes(viewId);
}
