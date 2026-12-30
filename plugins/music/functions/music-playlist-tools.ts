/**
 * Music slice 14: playlist export formats (XSPF/PLS) and playlist
 * tools (merge, dedupe, permanent sort, in-playlist filter, stats,
 * cover collage). Pure logic shared by server procedures and the
 * panel; parsing/matching lives in `music-playlist-io.ts`.
 */
import { type MatchableTrack, normalizeForMatch } from './music-playlist-io';

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export interface ExportableTrack extends MatchableTrack {
  artworkUrl?: string | null;
  sizeBytes?: number | null;
  format?: string | null;
  year?: number | null;
  rating?: number | null;
  bpm?: number | null;
  genre?: string;
  residency?: string;
}

export function exportPlaylistXspf(tracks: ExportableTrack[], name: string): string {
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<playlist version="1" xmlns="http://xspf.org/ns/0/">',
    `  <title>${escapeXml(name)}</title>`,
    '  <trackList>',
  ];
  for (const track of tracks) {
    lines.push('    <track>');
    lines.push(`      <title>${escapeXml(track.title)}</title>`);
    if (track.artist) lines.push(`      <creator>${escapeXml(track.artist)}</creator>`);
    if (track.album) lines.push(`      <album>${escapeXml(track.album)}</album>`);
    if (track.durationMs) lines.push(`      <duration>${Math.round(track.durationMs)}</duration>`);
    if (track.isrc) {
      lines.push(`      <identifier>urn:isrc:${escapeXml(track.isrc)}</identifier>`);
    }
    if (track.location) lines.push(`      <location>${escapeXml(track.location)}</location>`);
    if (track.artworkUrl) lines.push(`      <image>${escapeXml(track.artworkUrl)}</image>`);
    lines.push('    </track>');
  }
  lines.push('  </trackList>', '</playlist>');
  return lines.join('\n');
}

export function exportPlaylistPls(tracks: ExportableTrack[], name: string): string {
  const lines = ['[playlist]', `PlaylistName=${name}`];
  tracks.forEach((track, index) => {
    const number = index + 1;
    lines.push(`File${number}=${track.location ?? ''}`);
    lines.push(`Title${number}=${track.artist ? `${track.artist} - ` : ''}${track.title}`);
    lines.push(`Length${number}=${track.durationMs ? Math.round(track.durationMs / 1000) : -1}`);
  });
  lines.push(`NumberOfEntries=${tracks.length}`, 'Version=2');
  return lines.join('\n');
}

/** Keep the first occurrence of each track; report what was removed. */
export function dedupeTrackIds(trackIds: number[]): {
  trackIds: number[];
  removedCount: number;
} {
  const seen = new Set<number>();
  const kept: number[] = [];
  for (const id of trackIds) {
    if (seen.has(id)) continue;
    seen.add(id);
    kept.push(id);
  }
  return { trackIds: kept, removedCount: trackIds.length - kept.length };
}

/** Merge playlists in order, optionally skipping tracks already present. */
export function mergeTrackIds(lists: number[][], skipDuplicates = true): number[] {
  const merged = lists.flat();
  return skipDuplicates ? dedupeTrackIds(merged).trackIds : merged;
}

export const PLAYLIST_SORT_FIELDS = [
  'title',
  'artist',
  'album',
  'year',
  'duration',
  'rating',
  'bpm',
  'genre',
] as const;
export type PlaylistSortField = (typeof PLAYLIST_SORT_FIELDS)[number];

/** Permanent playlist reorder by a field; stable for equal keys. */
export function sortPlaylistTracks<T extends ExportableTrack>(
  tracks: T[],
  field: PlaylistSortField,
  direction: 'asc' | 'desc' = 'asc',
): T[] {
  const sign = direction === 'desc' ? -1 : 1;
  const text = (value: string | undefined) => normalizeForMatch(value ?? '');
  const number = (value: number | null | undefined) =>
    value == null || !Number.isFinite(value) ? Number.POSITIVE_INFINITY : value;
  return tracks
    .map((track, index) => ({ track, index }))
    .sort((a, b) => {
      let compared = 0;
      switch (field) {
        case 'artist':
          compared =
            text(a.track.artist).localeCompare(text(b.track.artist)) ||
            text(a.track.album).localeCompare(text(b.track.album)) ||
            text(a.track.title).localeCompare(text(b.track.title));
          break;
        case 'album':
          compared =
            text(a.track.album).localeCompare(text(b.track.album)) ||
            text(a.track.title).localeCompare(text(b.track.title));
          break;
        case 'year':
          compared = number(a.track.year) - number(b.track.year);
          break;
        case 'duration':
          compared = number(a.track.durationMs) - number(b.track.durationMs);
          break;
        case 'rating':
          compared = number(b.track.rating) - number(a.track.rating);
          break;
        case 'bpm':
          compared = number(a.track.bpm) - number(b.track.bpm);
          break;
        case 'genre':
          compared =
            text(a.track.genre).localeCompare(text(b.track.genre)) ||
            text(a.track.title).localeCompare(text(b.track.title));
          break;
        default:
          compared = text(a.track.title).localeCompare(text(b.track.title));
      }
      return compared !== 0 ? compared * sign : a.index - b.index;
    })
    .map(({ track }) => track);
}

/** Diacritics-insensitive filter within one playlist. */
export function filterPlaylistTracks<T extends ExportableTrack>(tracks: T[], query: string): T[] {
  const needle = normalizeForMatch(query);
  if (!needle) return tracks;
  return tracks.filter((track) =>
    [track.title, track.artist, track.album, track.genre ?? ''].some((value) =>
      normalizeForMatch(value).includes(needle),
    ),
  );
}

const LOSSLESS_FORMATS = new Set(['flac', 'alac', 'wav', 'aiff', 'ape', 'wv', 'dsf', 'dff']);

export function playlistStats(tracks: ExportableTrack[]): {
  count: number;
  totalDurationMs: number;
  totalSizeBytes: number;
  losslessCount: number;
  artworkUrls: string[];
} {
  const artworkUrls: string[] = [];
  for (const track of tracks) {
    if (track.artworkUrl && !artworkUrls.includes(track.artworkUrl)) {
      artworkUrls.push(track.artworkUrl);
      if (artworkUrls.length >= 4) break;
    }
  }
  return {
    count: tracks.length,
    totalDurationMs: tracks.reduce((sum, track) => sum + (track.durationMs ?? 0), 0),
    totalSizeBytes: tracks.reduce((sum, track) => sum + (track.sizeBytes ?? 0), 0),
    losslessCount: tracks.filter((track) =>
      LOSSLESS_FORMATS.has((track.format ?? '').toLowerCase()),
    ).length,
    artworkUrls,
  };
}
