import { isRecord } from './is-record';
import { MANAGED, SCHEMA_DEFAULTS } from './part-02';
import { PROFILE_EXTRA_DEFAULTS } from './part-03';

/**
 * Reset every key the previous stack set (`base`) back to its schema /
 * extra default. Merging the new resolved stack + user overrides on
 * top then reconstructs the look, and a layer that was removed,
 * disabled or reordered away cannot leak its values into the new
 * stack. Keys the stack never set are untouched, so an incomplete
 * base (lazy built-in not loaded yet) resets nothing it did not set.
 */
export function resetBaseKeys(
  target: Record<string, unknown>,
  base: Record<string, unknown>,
  keep?: Record<string, unknown>,
): void {
  for (const key of Object.keys(base)) {
    if (!MANAGED.has(key)) continue;
    // In a patch, keys the new stack still sets are overwritten by the
    // merge below anyway; only dropped keys need an explicit reset.
    if (keep && key in keep) continue;
    const fallback =
      key in PROFILE_EXTRA_DEFAULTS ? PROFILE_EXTRA_DEFAULTS[key] : SCHEMA_DEFAULTS[key];
    target[key] = Array.isArray(fallback)
      ? [...fallback]
      : isRecord(fallback)
        ? { ...fallback }
        : fallback;
  }
}
