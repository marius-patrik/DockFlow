import type { LayoutPreset } from './layout-presets';
import { normalizePresetName } from './normalize-preset-name';

/** Rename; refuses empty names and names another preset already uses. */
export function renameLayoutPreset(
  presets: LayoutPreset[],
  id: string,
  name: string,
): LayoutPreset[] | null {
  const normalized = normalizePresetName(name);
  if (!normalized || !presets.some((preset) => preset.id === id)) return null;
  const clash = presets.some(
    (preset) => preset.id !== id && preset.name.toLowerCase() === normalized.toLowerCase(),
  );
  if (clash) return null;
  return presets.map((preset) => (preset.id === id ? { ...preset, name: normalized } : preset));
}
