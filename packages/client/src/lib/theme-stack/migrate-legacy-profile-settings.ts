import { isRecord } from './is-record';
import { parseProfileState } from './parse-profile-state';
import { settingsBucketId } from './settings-bucket-id';
import { snapshotProfileSettings } from './snapshot-profile-settings';

/**
 * Migration from global settings: a record whose profile state has no
 * per-profile snapshots seeds the active bucket from the current
 * (global) values. Records already migrated, or with no profile state
 * at all, pass through untouched (the first switch captures instead).
 */
export function migrateLegacyProfileSettings(
  values: Record<string, unknown>,
): Record<string, unknown> {
  if (!isRecord(values['appearance.profileState'])) return values;
  const state = parseProfileState(values['appearance.profileState']);
  if (Object.keys(state.settingsByProfile).length > 0) return values;
  return {
    ...values,
    'appearance.profileState': {
      ...state,
      settingsByProfile: {
        [settingsBucketId(state.activeProfileId)]: snapshotProfileSettings(values, state.base),
      },
    },
  };
}
