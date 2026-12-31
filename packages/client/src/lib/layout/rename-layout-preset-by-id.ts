import { renameLayoutPreset } from '@/lib/window-manager/rename-layout-preset';
import { saveLayout } from './save-layout';
import { setWindowsMeta, windowsMeta } from './set-windows-meta';

export function renameLayoutPresetById(id: string, name: string): boolean {
  const presets = renameLayoutPreset(windowsMeta.presets, id, name);
  if (!presets) return false;
  setWindowsMeta({ ...windowsMeta, presets });
  saveLayout();
  return true;
}
