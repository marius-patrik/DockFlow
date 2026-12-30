import { defaultVectorPreferences } from './default-vector-preferences';
import type { VectorPreferences } from './workspace';

/** Merge stored preferences over defaults, section by section. */
export function normalizeVectorPreferences(input: unknown): VectorPreferences {
  const defaults = defaultVectorPreferences();
  if (!input || typeof input !== 'object') return defaults;
  const raw = input as Record<string, unknown>;
  const out = structuredClone(defaults) as unknown as Record<string, Record<string, unknown>>;
  for (const [section, fields] of Object.entries(defaults)) {
    const rawSection = raw[section];
    if (!rawSection || typeof rawSection !== 'object') continue;
    for (const [key, fallback] of Object.entries(fields as Record<string, unknown>)) {
      const value = (rawSection as Record<string, unknown>)[key];
      if (typeof value !== typeof fallback) continue;
      if (typeof value === 'number' && !Number.isFinite(value)) continue;
      if (typeof value === 'string' && typeof fallback === 'string' && fallback.startsWith('#')) {
        if (!/^#[0-9a-f]{6}$/i.test(value)) continue;
      }
      const outSection = out[section];
      if (outSection) outSection[key] = value;
    }
  }
  return out as unknown as VectorPreferences;
}
