import { parseDiscogsResults } from '@dockflow/plugin-music/functions/music-catalogue-depth';
import { type ExplicitLabel, explicitLabel } from '@dockflow/plugin-music/functions/music-privacy';
import { discogsToken } from './music-catalogue-depth';
import { musicRemoteFetchJson } from './music-privacy';

/** Catalogue search over MusicBrainz + Deezer + iTunes (.agents/notes/plans/music-app.md §6.1).
 *  Hand-written REST clients, merged/deduped, diacritics-insensitive ranking. */

export interface CatalogueTrack {
  title: string;
  artist: string;
  album: string;
  durationMs: number | null;
  isrc: string | null;
  artworkUrl: string | null;
  previewUrl: string | null;
  providers: string[];
  explicitness: ExplicitLabel;
  externalRefs: { provider: string; id: string; url: string }[];
  score: number;
}

export function foldText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function mergeCatalogueTracks(
  tracks: CatalogueTrack[],
  query: string,
  sourcePriority: readonly string[] = [],
): CatalogueTrack[] {
  const foldedQuery = foldText(query);
  const byKey = new Map<string, CatalogueTrack>();
  for (const track of tracks) {
    const key = track.isrc
      ? `isrc:${track.isrc.toUpperCase()}`
      : `${foldText(track.title)}|${foldText(track.artist.split(/[,&]/)[0] ?? '')}`;
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, {
        ...track,
        providers: [...track.providers],
        externalRefs: [...track.externalRefs],
      });
      continue;
    }
    existing.providers = [...new Set([...existing.providers, ...track.providers])];
    existing.externalRefs.push(...track.externalRefs);
    existing.artworkUrl ??= track.artworkUrl;
    existing.previewUrl ??= track.previewUrl;
    existing.durationMs ??= track.durationMs;
    existing.isrc ??= track.isrc;
    if (track.explicitness === 'explicit' || existing.explicitness === null) {
      existing.explicitness = track.explicitness ?? existing.explicitness;
    }
    if (!existing.album) existing.album = track.album;
    existing.score = Math.max(existing.score, track.score);
  }
  return [...byKey.values()]
    .map((track) => ({
      ...track,
      score:
        track.score +
        (foldText(track.artist) === foldedQuery ? 50 : 0) +
        (foldText(track.artist).includes(foldedQuery) ? 20 : 0) +
        track.providers.length * 5 +
        (track.previewUrl ? 3 : 0) +
        // music.metadataSources: earlier sources rank higher.
        Math.max(
          0,
          ...track.providers.map((provider) => {
            const rank = sourcePriority.indexOf(provider);
            return rank === -1 ? 0 : (sourcePriority.length - rank) * 2;
          }),
        ),
    }))
    .sort((a, b) => b.score - a.score);
}

export function classifyAcquisitionInput(input: string): 'magnet' | 'youtube' | 'http' {
  const value = input.trim();
  if (value.startsWith('magnet:?')) return 'magnet';
  if (/^(https?:\/\/)?(www\.|m\.|music\.)?(youtube\.com|youtu\.be)\//i.test(value))
    return 'youtube';
  return 'http';
}

async function fetchJson<T>(provider: string, url: string): Promise<T | null> {
  return musicRemoteFetchJson<T>(provider, url);
}

interface MbRecording {
  id: string;
  title: string;
  length?: number;
  isrcs?: string[];
  score?: number;
  'artist-credit'?: { name: string }[];
  releases?: { title: string; id: string }[];
}
interface DeezerTrack {
  id: number;
  title: string;
  duration: number;
  isrc?: string;
  preview?: string;
  link: string;
  artist: { name: string };
  album: { title: string; cover_medium?: string };
}
interface ItunesTrack {
  trackId: number;
  trackName: string;
  artistName: string;
  collectionName?: string;
  trackTimeMillis?: number;
  previewUrl?: string;
  artworkUrl100?: string;
  trackViewUrl?: string;
  trackExplicitness?: string;
}

export async function searchCatalogue(
  query: string,
  limit = 25,
  sourcePriority: readonly string[] = [],
): Promise<CatalogueTrack[]> {
  const q = encodeURIComponent(query);
  const token = discogsToken();
  const [mb, deezer, itunes, discogs] = await Promise.all([
    fetchJson<{ recordings?: MbRecording[] }>(
      'musicbrainz',
      `https://musicbrainz.org/ws/2/recording/?query=${q}&fmt=json&limit=${limit}`,
    ),
    fetchJson<{ data?: DeezerTrack[] | undefined }>(
      'deezer',
      `https://api.deezer.com/search?q=${q}&limit=${limit}`,
    ),
    fetchJson<{ results?: ItunesTrack[] }>(
      'itunes',
      `https://itunes.apple.com/search?term=${q}&entity=song&limit=${limit}`,
    ),
    // Discogs search requires a personal token (slice 35); without
    // DISCOGS_TOKEN in .env the provider reports needs-key and is
    // skipped here, never faked.
    token
      ? musicRemoteFetchJson<unknown>(
          'discogs',
          `https://api.discogs.com/database/search?q=${q}&type=release&per_page=${limit}`,
          [['authorization', `Discogs token=${token}`]],
        )
      : Promise.resolve(null),
  ]);
  const tracks: CatalogueTrack[] = [];
  for (const r of mb?.recordings ?? []) {
    tracks.push({
      title: r.title,
      artist: (r['artist-credit'] ?? []).map((a) => a.name).join(', '),
      album: r.releases?.[0]?.title ?? '',
      durationMs: r.length ?? null,
      isrc: r.isrcs?.[0] ?? null,
      artworkUrl: r.releases?.[0]
        ? `https://coverartarchive.org/release/${r.releases[0].id}/front-250`
        : null,
      previewUrl: null,
      providers: ['musicbrainz'],
      externalRefs: [
        { provider: 'musicbrainz', id: r.id, url: `https://musicbrainz.org/recording/${r.id}` },
      ],
      explicitness: explicitLabel({ title: r.title, album: r.releases?.[0]?.title }),
      score: r.score ?? 0,
    });
  }
  for (const t of deezer?.data ?? []) {
    tracks.push({
      title: t.title,
      artist: t.artist.name,
      album: t.album.title,
      durationMs: t.duration * 1000,
      isrc: t.isrc ?? null,
      artworkUrl: t.album.cover_medium ?? null,
      previewUrl: t.preview || null,
      providers: ['deezer'],
      externalRefs: [{ provider: 'deezer', id: String(t.id), url: t.link }],
      explicitness: explicitLabel({ title: t.title, album: t.album.title }),
      score: 40,
    });
  }
  for (const t of itunes?.results ?? []) {
    tracks.push({
      title: t.trackName,
      artist: t.artistName,
      album: t.collectionName ?? '',
      durationMs: t.trackTimeMillis ?? null,
      isrc: null,
      artworkUrl: t.artworkUrl100?.replace('100x100', '300x300') ?? null,
      previewUrl: t.previewUrl ?? null,
      providers: ['itunes'],
      externalRefs: [{ provider: 'itunes', id: String(t.trackId), url: t.trackViewUrl ?? '' }],
      explicitness: explicitLabel({
        title: t.trackName,
        album: t.collectionName,
        providerExplicitness: t.trackExplicitness,
      }),
      score: 40,
    });
  }
  for (const hit of parseDiscogsResults(discogs)) {
    tracks.push({
      title: hit.title,
      artist: hit.artist,
      album: hit.album,
      durationMs: null,
      isrc: null,
      artworkUrl: hit.artworkUrl,
      previewUrl: null,
      providers: ['discogs'],
      externalRefs: [hit.externalRef],
      explicitness: explicitLabel({ title: hit.title, album: hit.album }),
      score: 35,
    });
  }
  return mergeCatalogueTracks(tracks, query, sourcePriority).slice(0, limit);
}

export interface LyricsResult {
  plain: string | null;
  synced: string | null;
  source: string;
  trackName: string;
  artistName: string;
}

export async function fetchLyrics(artist: string, title: string): Promise<LyricsResult | null> {
  const data = await fetchJson<
    {
      trackName: string;
      artistName: string;
      plainLyrics?: string;
      syncedLyrics?: string;
    }[]
  >('lrclib', `https://lrclib.net/api/search?q=${encodeURIComponent(`${artist} ${title}`)}`);
  if (!data?.length) return null;
  const best =
    data.find(
      (entry) =>
        foldText(entry.artistName).includes(foldText(artist).split(' ')[0] ?? '') &&
        foldText(entry.trackName) === foldText(title),
    ) ?? data[0];
  if (!best) return null;
  return {
    plain: best.plainLyrics ?? null,
    synced: best.syncedLyrics ?? null,
    source: 'lrclib',
    trackName: best.trackName,
    artistName: best.artistName,
  };
}
