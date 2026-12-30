import { albumBaseTitle } from './album-base-title';
import type { MbReleaseGroup } from './music-enrichment';
import { yearOf } from './music-enrichment-year-of';

export function parseReleaseGroups(json: unknown): MbReleaseGroup[] {
  const groups =
    (json as { 'release-groups'?: Record<string, unknown>[] } | null)?.['release-groups'] ?? [];
  return groups
    .filter((group) => typeof group.id === 'string' && typeof group.title === 'string')
    .map((group) => {
      const date =
        typeof group['first-release-date'] === 'string' ? group['first-release-date'] : '';
      return {
        mbid: group.id as string,
        title: group.title as string,
        baseTitle: albumBaseTitle(group.title as string),
        primaryType: typeof group['primary-type'] === 'string' ? group['primary-type'] : '',
        secondaryTypes: Array.isArray(group['secondary-types'])
          ? (group['secondary-types'] as unknown[]).filter(
              (entry): entry is string => typeof entry === 'string',
            )
          : [],
        firstReleaseDate: date,
        year: yearOf(date),
      };
    })
    .sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999) || a.title.localeCompare(b.title));
}
