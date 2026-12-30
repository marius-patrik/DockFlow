import { VISUAL_LAYER_KINDS, VISUAL_PROFILE_IDS } from './visual-regression';

/** Seed: first profile active, every bucket holding its own tweak. */
export function switchTourSeedSettings(profileIds: readonly string[] = VISUAL_PROFILE_IDS): string {
  const first = profileIds[0] ?? 'dockflow';
  const settingsByProfile: Record<string, Record<string, unknown>> = {};
  profileIds.forEach((profileId, index) => {
    settingsByProfile[profileId] = { 'editor.fontSize': 13 + index };
  });
  return JSON.stringify({
    values: {
      'editor.fontSize': 13,
      'appearance.profileState': {
        activeProfileId: first,
        stack: VISUAL_LAYER_KINDS.map((kind) => ({ profileId: first, kind, enabled: true })),
        userProfiles: [],
        base: {},
        settingsByProfile,
      },
    },
    updatedAt: null,
  });
}
