import { migrateSettingKeys } from '@/lib/migrate-setting-keys';
import { isRecord } from './is-record';
import { parseProfileFolder } from './parse-profile-folder';
import {
  EMPTY_PROFILE_STATE,
  NO_PROFILE_BUCKET,
  type ProfileFolder,
  type ProfileSettingsSnapshot,
  type ProfileState,
  type StackLayerRef,
  THEME_LAYER_KINDS,
  type ThemeLayerKind,
} from './part-01';

export function parseProfileState(raw: unknown): ProfileState {
  if (!isRecord(raw)) return EMPTY_PROFILE_STATE;
  const parsedProfiles = Array.isArray(raw.userProfiles)
    ? raw.userProfiles
        .map(parseProfileFolder)
        .filter((entry): entry is ProfileFolder => entry !== null)
    : [];
  // Duplicate ids: first wins, matching findProfile, so a later copy
  // cannot shadow the profile the stack already resolved against.
  const seenProfileIds = new Set<string>();
  const userProfiles = parsedProfiles.filter((profile) => {
    if (seenProfileIds.has(profile.manifest.id)) return false;
    seenProfileIds.add(profile.manifest.id);
    return true;
  });
  const parsedStack = Array.isArray(raw.stack)
    ? raw.stack.flatMap((entry): StackLayerRef[] => {
        if (!isRecord(entry)) return [];
        if (typeof entry.profileId !== 'string') return [];
        if (!THEME_LAYER_KINDS.includes(entry.kind as ThemeLayerKind)) return [];
        return [
          {
            profileId: entry.profileId,
            kind: entry.kind as ThemeLayerKind,
            enabled: entry.enabled !== false,
          },
        ];
      })
    : [];
  // The same layer twice in the stack would merge twice (context-menu
  // custom actions can duplicate); first ref wins.
  const seenRefs = new Set<string>();
  const stack = parsedStack.filter((ref) => {
    const key = `${ref.profileId}\0${ref.kind}`;
    if (seenRefs.has(key)) return false;
    seenRefs.add(key);
    return true;
  });
  const settingsByProfile: Record<string, ProfileSettingsSnapshot> = {};
  if (isRecord(raw.settingsByProfile)) {
    for (const [bucket, snapshot] of Object.entries(raw.settingsByProfile)) {
      if (bucket !== NO_PROFILE_BUCKET && !/^[a-z0-9][a-z0-9-_]*$/i.test(bucket)) continue;
      if (!isRecord(snapshot)) continue;
      const clean: ProfileSettingsSnapshot = {};
      for (const [key, value] of Object.entries(migrateSettingKeys(snapshot))) {
        if (key !== 'appearance.profileState' && value !== undefined) clean[key] = value;
      }
      settingsByProfile[bucket] = clean;
    }
  }
  return {
    activeProfileId: typeof raw.activeProfileId === 'string' ? raw.activeProfileId : null,
    stack,
    userProfiles,
    base: isRecord(raw.base) ? migrateSettingKeys(raw.base) : {},
    settingsByProfile,
  };
}
