import { applyLayoutPreset } from './apply-layout-preset';
import { windowsMeta } from './set-windows-meta';

export function applyLayoutPresetByIndex(index: number): boolean {
  const preset = windowsMeta.presets[index];
  return preset ? applyLayoutPreset(preset.id) : false;
}
