import {
  EMPTY_PROFILE_STATE,
  expandedProfileStack,
  resolveStack,
} from '../../packages/client/src/lib/theme-stack';
import { profileSeedSettings } from './profile-seed-settings';

/** Profile seed with an explicit density choice layered in. The seed
 * carries the profile's resolved stack as its base, exactly like a
 * real activation record, so the density value reads as a proven
 * user tweak over the profile rather than an unproven leftover. */
export function densitySeedSettings(profileId: string, density: string): string {
  const seed = JSON.parse(profileSeedSettings(profileId)) as {
    values: Record<string, unknown>;
    updatedAt: null;
  };
  const state = seed.values['appearance.profileState'] as Record<string, unknown>;
  state.base = resolveStack({
    ...EMPTY_PROFILE_STATE,
    stack: expandedProfileStack(EMPTY_PROFILE_STATE, profileId),
  });
  seed.values['appearance.density'] = density;
  return JSON.stringify(seed);
}
