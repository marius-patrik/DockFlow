import { discographyGroup } from './discography-group';
import type { DiscographyEntry } from './music-catalogue-depth';
import { asArray } from './music-catalogue-depth-as-array';
import { asRecord } from './music-catalogue-depth-as-record';
import { asString } from './music-catalogue-depth-as-string';

export function parseDiscography(payload: unknown): DiscographyEntry[] {
  const entries: DiscographyEntry[] = [];
  for (const raw of asArray(asRecord(payload)['release-groups'])) {
    const group = asRecord(raw);
    const id = asString(group.id);
    const title = asString(group.title);
    if (!id || !title) continue;
    const date = asString(group['first-release-date']);
    const primaryType = asString(group['primary-type']);
    entries.push({
      id,
      title,
      primaryType,
      secondaryTypes: asArray(group['secondary-types']).map(asString).filter(Boolean),
      firstReleaseDate: date,
      year: Number.parseInt(date.slice(0, 4), 10) || null,
      group: discographyGroup(primaryType),
    });
  }
  return entries.sort(
    (a, b) =>
      (b.firstReleaseDate || '').localeCompare(a.firstReleaseDate || '') ||
      a.title.localeCompare(b.title),
  );
}
