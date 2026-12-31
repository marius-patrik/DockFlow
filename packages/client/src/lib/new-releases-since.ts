import type { MbReleaseGroup } from './music-enrichment';

export function newReleasesSince(
  releaseGroups: MbReleaseGroup[],
  sinceIso: string,
): MbReleaseGroup[] {
  return releaseGroups
    .filter((group) => group.firstReleaseDate && group.firstReleaseDate >= sinceIso)
    .sort((a, b) => b.firstReleaseDate.localeCompare(a.firstReleaseDate));
}
