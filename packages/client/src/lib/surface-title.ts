import type { SettingsSurface } from './settings-surface';

export function surfaceTitle(surface: SettingsSurface): string {
  return surface === 'appearance' ? 'Appearance' : 'Preferences';
}
