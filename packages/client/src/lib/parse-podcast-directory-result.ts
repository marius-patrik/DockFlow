import type { PodcastDirectoryResult } from './music-podcast';
import { normalizeFeedUrl } from './normalize-feed-url';

/** Apple iTunes Search API podcast result → directory entry. */
export function parsePodcastDirectoryResult(raw: unknown): PodcastDirectoryResult | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  const feedUrl = typeof row.feedUrl === 'string' ? normalizeFeedUrl(row.feedUrl) : null;
  const title = typeof row.collectionName === 'string' ? row.collectionName.trim() : '';
  if (!feedUrl || !title) return null;
  return {
    title: title.slice(0, 300),
    author: typeof row.artistName === 'string' ? row.artistName.slice(0, 300) : '',
    feedUrl,
    artworkUrl:
      typeof row.artworkUrl600 === 'string'
        ? row.artworkUrl600.slice(0, 2000)
        : typeof row.artworkUrl100 === 'string'
          ? row.artworkUrl100.slice(0, 2000)
          : '',
    genre: typeof row.primaryGenreName === 'string' ? row.primaryGenreName.slice(0, 100) : '',
    episodeCount: typeof row.trackCount === 'number' ? row.trackCount : 0,
  };
}
