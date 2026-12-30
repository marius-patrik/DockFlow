import type { LayoutPreset } from './layout-presets';

export function nextPresetId(presets: LayoutPreset[]): string {
  let n = presets.length + 1;
  while (presets.some((preset) => preset.id === `preset-${n}`)) n++;
  return `preset-${n}`;
}
