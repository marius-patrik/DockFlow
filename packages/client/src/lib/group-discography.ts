import type { DiscographyEntry } from './music-catalogue-depth';

export function groupDiscography(
  entries: DiscographyEntry[],
): Record<DiscographyEntry['group'], DiscographyEntry[]> {
  const grouped: Record<DiscographyEntry['group'], DiscographyEntry[]> = {
    album: [],
    single: [],
    ep: [],
    other: [],
  };
  for (const entry of entries) grouped[entry.group].push(entry);
  return grouped;
}
