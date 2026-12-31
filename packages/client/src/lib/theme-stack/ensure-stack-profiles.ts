import { ensureBuiltinProfile } from './ensure-builtin-profile';
import type { ProfileState } from './part-01';

/** Load every lazy built-in referenced by a stack. True if any loaded. */
export async function ensureStackProfiles(state: ProfileState): Promise<boolean> {
  const ids = [...new Set(state.stack.map((ref) => ref.profileId))];
  const results = await Promise.all(ids.map((id) => ensureBuiltinProfile(id)));
  return results.some(Boolean);
}
