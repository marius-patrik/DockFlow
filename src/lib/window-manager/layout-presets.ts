import { isTilingLayoutId, type TilingLayoutId } from './window-types';

/** Named layout preset: a saved window arrangement (slice 7). */
export interface LayoutPreset {
  id: string;
  name: string;
  /** Serialised layout blob (windows meta stripped, like workspace slots). */
  blob: unknown;
  tilingLayout: TilingLayoutId;
}

export const MAX_LAYOUT_PRESETS = 24;
const MAX_NAME_LENGTH = 40;

export function normalizePresetName(name: string): string | null {
  const trimmed = name.trim().slice(0, MAX_NAME_LENGTH);
  return trimmed.length > 0 ? trimmed : null;
}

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

/** Next unused auto name: "Layout 1", "Layout 2", … (case-insensitive). */
export function nextPresetName(presets: LayoutPreset[]): string {
  const taken = new Set(presets.map((preset) => preset.name.toLowerCase()));
  let n = 1;
  while (taken.has(`layout ${n}`)) n++;
  return `Layout ${n}`;
}

export function nextPresetId(presets: LayoutPreset[]): string {
  let n = presets.length + 1;
  while (presets.some((preset) => preset.id === `preset-${n}`)) n++;
  return `preset-${n}`;
}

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

export function removeLayoutPreset(presets: LayoutPreset[], id: string): LayoutPreset[] {
  return presets.filter((preset) => preset.id !== id);
}
