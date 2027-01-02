import { mergeLayerSettings } from './merge-layer-settings';
import type { ProfileState, StackLayerRef } from './part-01';
import { MANAGED, PROFILE_META_KEYS, SCHEMA_DEFAULTS, THEME_MANAGED_KEYS } from './part-02';
import { PROFILE_EXTRA_DEFAULTS } from './part-03';
import { repairPoisonedSnapshot } from './repair-poisoned-snapshot';
import { resetBaseKeys } from './reset-base-keys';
import { resolveStack } from './resolve-stack';
import { settingsBucketId } from './settings-bucket-id';
import { snapshotProfileSettings } from './snapshot-profile-settings';
import { userOverrides } from './user-overrides';

/**
 * Patch that replaces the stack (reorder/enable/add/remove in the editor,
 * profile activation, clear stack).
 *
 * Same active profile: stack edit within the profile — live tweaks stay
 * on top of the new stack. Changed active profile: a settings switch —
 * capture the outgoing bucket's live values, reset to defaults, inherit
 * non-managed values on first visit, apply the stack, then restore the
 * incoming bucket's snapshot. See .agents/requirements/settings-per-profile.md.
 */
export function stackPatch(
  values: Record<string, unknown>,
  state: ProfileState,
  stack: StackLayerRef[],
  activeProfileId: string | null = state.activeProfileId,
): Record<string, unknown> {
  const nextState: ProfileState = { ...state, stack, activeProfileId };
  const resolved = resolveStack(nextState);
  const patch: Record<string, unknown> = {};
  if (activeProfileId === state.activeProfileId) {
    // Same-profile stack edit: keys the old stack set but the new one
    // does not must revert, not keep the removed layer's values.
    resetBaseKeys(patch, state.base, resolved);
    mergeLayerSettings(patch, resolved);
    // Live values captured from another profile (poisoned bucket
    // restored earlier) are not tweaks: the profile renders as
    // itself and the stored bucket is repaired in the same patch.
    const liveSnapshot = snapshotProfileSettings(values, state.base, resolveStack(state));
    const repairedLive = repairPoisonedSnapshot(state, activeProfileId, liveSnapshot);
    if (repairedLive === liveSnapshot) {
      mergeLayerSettings(patch, userOverrides(values, state.base, resolveStack(state)));
      patch['appearance.profileState'] = { ...nextState, base: resolved };
    } else {
      const unproven: Record<string, unknown> = {};
      for (const key of THEME_MANAGED_KEYS) unproven[key] = true;
      resetBaseKeys(patch, unproven, resolved);
      mergeLayerSettings(patch, resolved);
      patch['appearance.profileState'] = {
        ...nextState,
        base: resolved,
        settingsByProfile: {
          ...state.settingsByProfile,
          [settingsBucketId(activeProfileId)]: repairedLive,
        },
      };
    }
    return patch;
  }
  const settingsByProfile = {
    ...state.settingsByProfile,
    // Capture is repaired too: leaving a poisoned live look must not
    // store it back into the outgoing bucket.
    [settingsBucketId(state.activeProfileId)]: repairPoisonedSnapshot(
      state,
      state.activeProfileId,
      snapshotProfileSettings(values, state.base, resolveStack(state)),
    ),
  };
  const storedTarget = settingsByProfile[settingsBucketId(activeProfileId)];
  const target = storedTarget
    ? repairPoisonedSnapshot(state, activeProfileId, storedTarget)
    : storedTarget;
  if (target && target !== storedTarget) {
    settingsByProfile[settingsBucketId(activeProfileId)] = target;
  }
  // Reset every key the outgoing profile could have set: schema keys to
  // schema defaults, extras to empty defaults, unknown extras to
  // undefined (dropped on persist) unless the snapshot restores them.
  for (const [key, value] of Object.entries(SCHEMA_DEFAULTS)) {
    patch[key] = PROFILE_META_KEYS.has(key) && key in values ? values[key] : value;
  }
  for (const [key, value] of Object.entries(PROFILE_EXTRA_DEFAULTS)) {
    patch[key] = Array.isArray(value) ? [...value] : value;
  }
  for (const key of Object.keys(values)) {
    if (!PROFILE_META_KEYS.has(key) && !(key in patch)) patch[key] = undefined;
  }
  if (!target) {
    // First visit: account preferences (non-theme-managed keys) carry
    // in once; theme-managed keys come from the profile alone.
    for (const [key, value] of Object.entries(values)) {
      if (!PROFILE_META_KEYS.has(key) && !MANAGED.has(key) && value !== undefined) {
        patch[key] = value;
      }
    }
  }
  mergeLayerSettings(patch, resolved);
  if (target) {
    for (const [key, value] of Object.entries(target)) patch[key] = value;
  }
  patch['appearance.profileState'] = { ...nextState, base: resolved, settingsByProfile };
  return patch;
}
