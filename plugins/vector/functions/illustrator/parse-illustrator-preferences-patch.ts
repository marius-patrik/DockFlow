import { normalizePreferencesStrict } from './preferences';
import { defaultVectorPreferences } from './workspace';
import type { IllustratorPreferencesPatch } from './workspace-settings-types';

/**
 * Preferences patch: keep only known section fields the input
 * explicitly carries (an explicit default value still overrides an
 * earlier layer), with values clamped/validated by the strict
 * catalogue normaliser.
 */
export function parseIllustratorPreferencesPatch(value: unknown): IllustratorPreferencesPatch {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const record = value as Record<string, unknown>;
  const defaults = defaultVectorPreferences() as unknown as Record<string, Record<string, unknown>>;
  const normalized = normalizePreferencesStrict(value) as unknown as Record<
    string,
    Record<string, unknown>
  >;
  const patch: Record<string, Record<string, unknown>> = {};
  for (const [section, fields] of Object.entries(defaults)) {
    const rawSection = record[section];
    if (!rawSection || typeof rawSection !== 'object' || Array.isArray(rawSection)) continue;
    const rawFields = rawSection as Record<string, unknown>;
    for (const [key, fallback] of Object.entries(fields)) {
      if (!(key in rawFields)) continue;
      const raw = rawFields[key];
      if (typeof raw !== typeof fallback) continue;
      if (typeof raw === 'number' && !Number.isFinite(raw)) continue;
      const sectionPatch = patch[section] ?? {};
      sectionPatch[key] = normalized[section]?.[key] ?? fallback;
      patch[section] = sectionPatch;
    }
  }
  return patch as IllustratorPreferencesPatch;
}
