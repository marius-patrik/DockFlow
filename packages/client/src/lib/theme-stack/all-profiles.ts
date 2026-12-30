import { BUILTIN_PROFILES, type ProfileFolder, type ProfileState } from './part-01';

export function allProfiles(state: ProfileState): ProfileFolder[] {
  const userIds = new Set(state.userProfiles.map((profile) => profile.manifest.id));
  return [
    ...BUILTIN_PROFILES.filter((profile) => !userIds.has(profile.manifest.id)),
    ...state.userProfiles,
  ];
}
