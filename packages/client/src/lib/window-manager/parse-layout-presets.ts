import { type LayoutPreset, MAX_LAYOUT_PRESETS } from './layout-presets';
import { normalizePresetName } from './normalize-preset-name';
import { isTilingLayoutId } from './window-types';

/** Parse persisted presets defensively; junk/dupes dropped, capped. */
export function parseLayoutPresets(value: unknown): LayoutPreset[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const presets: LayoutPreset[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') continue;
    const raw = entry as Record<string, unknown>;
    if (typeof raw.id !== 'string' || typeof raw.name !== 'string') continue;
    const name = normalizePresetName(raw.name);
    if (!name || seen.has(raw.id) || !raw.blob || typeof raw.blob !== 'object') continue;
    seen.add(raw.id);
    presets.push({
      id: raw.id,
      name,
      blob: raw.blob,
      tilingLayout: isTilingLayoutId(raw.tilingLayout) ? raw.tilingLayout : 'grid',
    });
    if (presets.length >= MAX_LAYOUT_PRESETS) break;
  }
  return presets;
}
