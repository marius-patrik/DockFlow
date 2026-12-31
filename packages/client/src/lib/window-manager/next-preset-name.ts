import type { LayoutPreset } from './layout-presets';

/** Next unused auto name: "Layout 1", "Layout 2", … (case-insensitive). */
export function nextPresetName(presets: LayoutPreset[]): string {
  const taken = new Set(presets.map((preset) => preset.name.toLowerCase()));
  let n = 1;
  while (taken.has(`layout ${n}`)) n++;
  return `Layout ${n}`;
}
