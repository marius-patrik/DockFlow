import { dedupeTrackIds } from './dedupe-track-ids';

/** Merge playlists in order, optionally skipping tracks already present. */
export function mergeTrackIds(lists: number[][], skipDuplicates = true): number[] {
  const merged = lists.flat();
  return skipDuplicates ? dedupeTrackIds(merged).trackIds : merged;
}
