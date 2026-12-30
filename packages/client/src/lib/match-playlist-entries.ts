import type {
  MatchableTrack,
  PlaylistEntry,
  PlaylistEntryMatch,
} from '@dockflow/plugin-music/functions/music-playlist-io';
import { normalizeForMatch } from './normalize-for-match';

function primaryArtist(artist: string): string {
  return normalizeForMatch(
    artist.split(/\s*(?:,|;|\bfeat\.?\b|\bft\.?\b|\bfeaturing\b|&|\bx\b)\s*/i)[0] ?? artist,
  );
}

function basename(location: string): string {
  let decoded = location;
  try {
    decoded = decodeURIComponent(location);
  } catch {
    // keep raw
  }
  return normalizeForMatch((decoded.split(/[\\/]/).pop() ?? '').replace(/\.[a-z0-9]{2,5}$/i, ''));
}

/**
 * Match imported entries to owned tracks. ISRC and file-location hits
 * are near-certain; normalised artist+title scores 90 (+album/duration
 * agreement); a unique exact title alone scores 70. Anything weaker is
 * reported unmatched rather than guessed into the playlist.
 */
export function matchPlaylistEntries<T extends MatchableTrack>(
  entries: PlaylistEntry[],
  tracks: T[],
): PlaylistEntryMatch[] {
  const byIsrc = new Map<string, T>();
  const byBasename = new Map<string, T[]>();
  const byArtistTitle = new Map<string, T[]>();
  const byTitle = new Map<string, T[]>();
  const push = (map: Map<string, T[]>, key: string, track: T) => {
    if (!key) return;
    const list = map.get(key);
    if (list) list.push(track);
    else map.set(key, [track]);
  };
  for (const track of tracks) {
    if (track.isrc) byIsrc.set(track.isrc.toUpperCase(), track);
    if (track.location) push(byBasename, basename(track.location), track);
    push(byArtistTitle, `${primaryArtist(track.artist)}|${normalizeForMatch(track.title)}`, track);
    push(byTitle, normalizeForMatch(track.title), track);
  }
  const pickBest = (candidates: T[] | undefined, item: PlaylistEntry): T | null => {
    if (!candidates || candidates.length === 0) return null;
    if (candidates.length === 1) return candidates[0]!;
    let best: T | null = null;
    let bestScore = -1;
    for (const candidate of candidates) {
      let score = 0;
      if (item.album && normalizeForMatch(candidate.album) === normalizeForMatch(item.album)) {
        score += 2;
      }
      if (item.durationMs && candidate.durationMs) {
        const diff = Math.abs(item.durationMs - candidate.durationMs);
        if (diff <= 2000) score += 2;
        else if (diff <= 5000) score += 1;
      }
      if (score > bestScore) {
        bestScore = score;
        best = candidate;
      }
    }
    return best;
  };
  return entries.map((item) => {
    if (item.isrc) {
      const hit = byIsrc.get(item.isrc.toUpperCase());
      if (hit) return { entry: item, trackId: hit.id, confidence: 100, method: 'isrc' };
    }
    if (item.location) {
      const hit = pickBest(byBasename.get(basename(item.location)), item);
      if (hit) return { entry: item, trackId: hit.id, confidence: 95, method: 'location' };
    }
    const artistTitle = pickBest(
      byArtistTitle.get(`${primaryArtist(item.artist)}|${normalizeForMatch(item.title)}`),
      item,
    );
    if (artistTitle && item.artist) {
      let confidence = 90;
      if (item.album && normalizeForMatch(artistTitle.album) === normalizeForMatch(item.album)) {
        confidence += 5;
      }
      if (
        item.durationMs &&
        artistTitle.durationMs &&
        Math.abs(item.durationMs - artistTitle.durationMs) <= 2000
      ) {
        confidence += 5;
      }
      return {
        entry: item,
        trackId: artistTitle.id,
        confidence: Math.min(100, confidence),
        method: 'artist-title',
      };
    }
    const titleOnly = byTitle.get(normalizeForMatch(item.title));
    if (titleOnly && titleOnly.length === 1) {
      return { entry: item, trackId: titleOnly[0]?.id ?? null, confidence: 70, method: 'title' };
    }
    return { entry: item, trackId: null, confidence: 0, method: null };
  });
}
