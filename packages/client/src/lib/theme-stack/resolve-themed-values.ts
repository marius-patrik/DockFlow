import { baseCoversResolved } from './base-covers-resolved';
import { mergeLayerSettings } from './merge-layer-settings';
import type { ProfileState } from './part-01';
import { THEME_MANAGED_KEYS } from './part-02';
import { repairPoisonedSnapshot } from './repair-poisoned-snapshot';
import { resetBaseKeys } from './reset-base-keys';
import { resolveStack } from './resolve-stack';
import { snapshotProfileSettings } from './snapshot-profile-settings';
import { userOverrides } from './user-overrides';

/**
 * Effective values for applySettings: defaults are already in `values`;
 * stack layers override them, user overrides (diff vs base) win last.
 * Returns `values` untouched when no stack is active.
 */
export function resolveThemedValues(
  values: Record<string, unknown>,
  state: ProfileState,
): Record<string, unknown> {
  if (state.stack.length === 0) return values;
  const resolved = resolveStack(state);
  const effective: Record<string, unknown> = { ...values };
  resetBaseKeys(effective, state.base);
  if (!baseCoversResolved(state.base, resolved)) {
    // Incomplete base: managed keys outside it may be a previous
    // profile's leftovers, so they reset to defaults before the
    // stack and the proven overrides apply (see userOverrides).
    const unproven: Record<string, unknown> = {};
    for (const key of THEME_MANAGED_KEYS) {
      if (!(key in state.base)) unproven[key] = true;
    }
    resetBaseKeys(effective, unproven);
  }
  mergeLayerSettings(effective, resolved);
  // Poisoned live look (a bucket captured from another profile and
  // restored before the repair existed): the diff vs base is mostly
  // that profile verbatim, so it is not user tweaks — the active
  // profile renders as itself on load, no switch needed.
  const liveSnapshot = snapshotProfileSettings(values, state.base, resolved);
  if (repairPoisonedSnapshot(state, state.activeProfileId, liveSnapshot) !== liveSnapshot) {
    const unproven: Record<string, unknown> = {};
    for (const key of THEME_MANAGED_KEYS) unproven[key] = true;
    resetBaseKeys(effective, unproven, resolved);
    mergeLayerSettings(effective, resolved);
    return effective;
  }
  mergeLayerSettings(effective, userOverrides(values, state.base, resolved));
  return effective;
}
