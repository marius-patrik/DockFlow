import type { IconPackMapping } from './icon-pack-types';

/**
 * Mapping tables accept `"icon"` or `{icon, color}` values; keys are
 * lower-cased (extensions, filenames, `folder:<name>`, panel ids).
 * Anything else is dropped, never guessed.
 */
export function parseIconMappings(raw: unknown): Record<string, IconPackMapping> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, IconPackMapping> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const normalisedKey = key.trim().toLowerCase();
    if (!normalisedKey) continue;
    if (typeof value === 'string' && value.trim()) {
      out[normalisedKey] = { icon: value.trim() };
    } else if (value && typeof value === 'object' && !Array.isArray(value)) {
      const entry = value as Record<string, unknown>;
      if (typeof entry.icon === 'string' && entry.icon.trim()) {
        out[normalisedKey] = {
          icon: entry.icon.trim(),
          ...(typeof entry.color === 'string' && entry.color.trim()
            ? { color: entry.color.trim() }
            : {}),
        };
      }
    }
  }
  return out;
}
