import { ACCENT_PRESETS, type AccentPreset } from './accent-presets';

/** Preset colour for a stored value, or null for custom/junk. */
export function resolveAccentPreset(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  if (!(value in ACCENT_PRESETS)) return null;
  return ACCENT_PRESETS[value as AccentPreset];
}
