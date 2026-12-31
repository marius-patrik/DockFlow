import type { BackupTrack, HealthTrack, LibraryBackup, RestorePlan } from './music-library-health';
import { trackIdentityKey } from './track-identity-key';

/**
 * Merge-restore plan: a backup track is skipped when the library
 * already holds the same recording (ISRC, else folded artist/title
 * with duration within 2 s when both are known).
 */
export function restorePlan(backup: LibraryBackup, existing: HealthTrack[]): RestorePlan {
  const create: BackupTrack[] = [];
  const existingByKey: Record<string, number> = {};
  let skipped = 0;
  for (const track of backup.tracks) {
    const identity = trackIdentityKey(track);
    const match = existing.find((candidate) => {
      if (trackIdentityKey(candidate) !== identity) return false;
      if (identity.startsWith('isrc:')) return true;
      if (track.durationMs == null || candidate.durationMs == null) return true;
      return Math.abs(track.durationMs - candidate.durationMs) <= 2000;
    });
    if (match) {
      existingByKey[track.key] = match.id;
      skipped += 1;
    } else {
      create.push(track);
    }
  }
  return { create, existingByKey, skipped };
}
