import type { SettingsSurface } from './settings-surface';
import { viewBelongsToSurface } from './view-belongs-to-surface';

/** Deep-linked tab if it belongs to this surface, else the form view. */
export function initialSettingsTab(surface: SettingsSurface, pending: string | null): string {
  return pending && viewBelongsToSurface(pending, surface) ? pending : 'form';
}
