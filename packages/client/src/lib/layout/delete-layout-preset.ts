import { removeLayoutPreset } from '@/lib/window-manager/remove-layout-preset';
import { saveLayout } from './save-layout';
import { setWindowsMeta, windowsMeta } from './set-windows-meta';

export function deleteLayoutPreset(id: string): boolean {
  if (!windowsMeta.presets.some((preset) => preset.id === id)) return false;
  setWindowsMeta({ ...windowsMeta, presets: removeLayoutPreset(windowsMeta.presets, id) });
  saveLayout();
  return true;
}
