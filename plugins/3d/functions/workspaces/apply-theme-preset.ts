import type { BlenderWorkspaces } from '../scene-types';
import { THEME_PRESETS } from './workspaces-catalogue';

export function applyThemePreset(state: BlenderWorkspaces, preset: string): boolean {
  const colors = THEME_PRESETS[preset];
  if (!colors) return false;
  state.theme = { name: preset, colors: { ...colors } };
  state.preferences.themePreset = preset;
  return true;
}
