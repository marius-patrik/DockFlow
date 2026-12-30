import { VISUAL_LAYER_KINDS } from './visual-regression';

/**
 * Anonymous settings mirror seeding one built-in profile as the active
 * stack, so the shell renders that profile signed-out. Written to both
 * the account-scoped anonymous key and the legacy unkeyed copy the
 * loader still reads signed-out.
 */
export function profileSeedSettings(profileId: string): string {
  return JSON.stringify({
    values: {
      'appearance.profileState': {
        activeProfileId: profileId,
        stack: VISUAL_LAYER_KINDS.map((kind) => ({ profileId, kind, enabled: true })),
        userProfiles: [],
        base: {},
        settingsByProfile: {},
      },
    },
    updatedAt: null,
  });
}
