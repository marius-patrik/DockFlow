import { NO_PROFILE_BUCKET } from './part-01';

/** Bucket a profile state's live settings belong to. */
export function settingsBucketId(activeProfileId: string | null): string {
  return activeProfileId ?? NO_PROFILE_BUCKET;
}
