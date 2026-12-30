import { allProfiles } from './all-profiles';
import { expandedProfileStack } from './expanded-profile-stack';
import { findProfile } from './find-profile';
import type { ProfileSettingsSnapshot, ProfileState } from './part-01';
import { MANAGED, SCHEMA_DEFAULTS } from './part-02';
import { PROFILE_EXTRA_DEFAULTS } from './part-03';
import { resolveStack } from './resolve-stack';
import { sameValue } from './same-value';

/**
 * Repair a bucket captured from another profile's live look.
 *
 * Buckets written before the incomplete-base guard (or by a capture
 * whose base did not cover the stack) can hold a previous profile's
 * resolved values as this profile's "tweaks": restoring them renders
 * the wrong profile forever, and re-capturing perpetuates them. The
 * signature is unmistakable — most managed keys in the bucket exactly
 * equal one other profile's resolved stack while differing from this
 * profile's own. A handful of coincidental matches is a user tweak
 * and stays; a bucket that is mostly another profile verbatim is a
 * leftover capture, so its managed keys drop (the profile renders as
 * itself) and its non-managed preferences stay. Detection needs the
 * other profiles' layers loaded; activation preloads every built-in.
 */
export function repairPoisonedSnapshot(
  state: ProfileState,
  profileId: string | null,
  snapshot: ProfileSettingsSnapshot,
): ProfileSettingsSnapshot {
  if (!profileId || !findProfile(state, profileId)) return snapshot;
  const managedKeys = Object.keys(snapshot).filter((key) => MANAGED.has(key));
  if (managedKeys.length < 10) return snapshot;
  const own = resolveStack({ ...state, stack: expandedProfileStack(state, profileId) });
  const ownValue = (key: string): unknown =>
    key in own
      ? own[key]
      : key in PROFILE_EXTRA_DEFAULTS
        ? PROFILE_EXTRA_DEFAULTS[key]
        : SCHEMA_DEFAULTS[key];
  for (const other of allProfiles(state)) {
    if (other.manifest.id === profileId) continue;
    if (other.builtin && Object.keys(other.layers).length === 0) continue;
    const resolved = resolveStack({
      ...state,
      stack: expandedProfileStack(state, other.manifest.id),
    });
    const matches = managedKeys.filter(
      (key) =>
        key in resolved &&
        sameValue(snapshot[key], resolved[key]) &&
        !sameValue(snapshot[key], ownValue(key)),
    );
    if (matches.length >= 10 && matches.length * 2 >= managedKeys.length) {
      return Object.fromEntries(Object.entries(snapshot).filter(([key]) => !MANAGED.has(key)));
    }
  }
  return snapshot;
}
