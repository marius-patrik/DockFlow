import { allProfiles } from './all-profiles';
import type { ProfileFolder, ProfileState } from './part-01';

export function findProfile(state: ProfileState, id: string): ProfileFolder | null {
  return allProfiles(state).find((profile) => profile.manifest.id === id) ?? null;
}
