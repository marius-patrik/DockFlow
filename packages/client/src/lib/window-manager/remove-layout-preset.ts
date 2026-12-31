import type { LayoutPreset } from './layout-presets';

export function removeLayoutPreset(presets: LayoutPreset[], id: string): LayoutPreset[] {
  return presets.filter((preset) => preset.id !== id);
}
