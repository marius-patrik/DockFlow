import { baseCoversResolved } from './base-covers-resolved';
import type { ProfileSettingsSnapshot } from './part-01';
import { MANAGED, PROFILE_META_KEYS, SCHEMA_DEFAULTS } from './part-02';
import { sameValue } from './same-value';

/**
 * Capture live values as a profile settings snapshot (diff form:
 * theme-managed keys differing from the stack base, other schema keys
 * differing from schema defaults, plus non-schema extras). Diffing
 * managed keys against the base matters: a tweak equal to the schema
 * default still differs from the profile and must be stored.
 */
export function snapshotProfileSettings(
  values: Record<string, unknown>,
  base: Record<string, unknown> = {},
  resolved?: Record<string, unknown>,
): ProfileSettingsSnapshot {
  const snapshot: ProfileSettingsSnapshot = {};
  for (const [key, value] of Object.entries(values)) {
    if (PROFILE_META_KEYS.has(key) || value === undefined) continue;
    // Unproven managed keys (incomplete base) stay out of the
    // bucket: capturing them would store a previous profile's look
    // as this profile's own tweaks and restore it on every return.
    // See userOverrides.
    if (resolved && MANAGED.has(key) && !(key in base) && !baseCoversResolved(base, resolved)) {
      continue;
    }
    const baseline = MANAGED.has(key) && key in base ? base[key] : SCHEMA_DEFAULTS[key];
    if (key in SCHEMA_DEFAULTS && sameValue(value, baseline)) continue;
    snapshot[key] = value;
  }
  return snapshot;
}
