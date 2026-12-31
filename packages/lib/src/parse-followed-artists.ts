import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { FollowedArtist } from '@dockflow/lib/music-enrichment';

export function parseFollowedArtists(raw: string | null): FollowedArtist[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (entry): entry is FollowedArtist =>
          Boolean(entry) &&
          typeof (entry as FollowedArtist).name === 'string' &&
          typeof (entry as FollowedArtist).since === 'string',
      )
      .map((entry) => ({
        name: entry.name,
        mbid: typeof entry.mbid === 'string' ? entry.mbid : null,
        since: entry.since,
      }))
      .slice(0, 200);
  } catch (error) {
    ignoreCaughtError(
      'parse followed artists',
      error,
      'unparseable JSON is the invalid-input outcome',
    );
    return [];
  }
}
