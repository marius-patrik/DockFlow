import { findProfile } from './find-profile';
import type { ProfileFolder, ProfileState } from './part-01';

/**
 * Inheritance chain for a profile, root first: each `extends` parent
 * resolves before its child. Cycle-safe (a revisited id stops the
 * walk), a missing parent stops it too, depth capped at 8.
 */
export function profileChain(state: ProfileState, profileId: string): ProfileFolder[] {
  const chain: ProfileFolder[] = [];
  const visited = new Set<string>();
  let current: string | undefined = profileId;
  while (current && !visited.has(current) && chain.length < 8) {
    visited.add(current);
    const profile = findProfile(state, current);
    if (!profile) break;
    chain.unshift(profile);
    current = profile.manifest.extends;
  }
  return chain;
}
