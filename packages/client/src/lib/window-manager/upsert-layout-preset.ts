import { type LayoutPreset, MAX_LAYOUT_PRESETS } from './layout-presets';
import { nextPresetId } from './next-preset-id';
import { normalizePresetName } from './normalize-preset-name';
import type { TilingLayoutId } from './window-types';

/**
 * Save a preset: same name (case-insensitive) overwrites in place
 * keeping its id/position; a new name appends. Null when the name is
 * empty or the cap is reached with a new name.
 */
export function upsertLayoutPreset(
  presets: LayoutPreset[],
  name: string,
  blob: unknown,
  tilingLayout: TilingLayoutId,
): LayoutPreset[] | null {
  const normalized = normalizePresetName(name);
  if (!normalized || !blob || typeof blob !== 'object') return null;
  const existing = presets.find((preset) => preset.name.toLowerCase() === normalized.toLowerCase());
  if (existing) {
    return presets.map((preset) =>
      preset.id === existing.id ? { ...preset, name: normalized, blob, tilingLayout } : preset,
    );
  }
  if (presets.length >= MAX_LAYOUT_PRESETS) return null;
  return [...presets, { id: nextPresetId(presets), name: normalized, blob, tilingLayout }];
}
