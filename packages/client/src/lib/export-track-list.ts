import type { LibraryTrackLike } from './music-library';
import { csvCell } from './music-library-csv-cell';

/** Export a track list as M3U8, CSV or JSON text (playlist/library export). */
export function exportTrackList(
  tracks: LibraryTrackLike[],
  format: 'm3u8' | 'csv' | 'json',
  name = 'Dockflow playlist',
): string {
  if (format === 'json') {
    return JSON.stringify(
      {
        name,
        tracks: tracks.map((t) => ({
          title: t.title,
          artist: t.artist,
          album: t.album,
          durationMs: t.durationMs,
          residency: t.residency,
          format: t.format,
          albumArtist: t.albumArtist ?? '',
          composer: t.composer ?? '',
          genre: t.genre ?? '',
          year: t.year ?? null,
          trackNo: t.trackNo ?? null,
          discNo: t.discNo ?? null,
          rating: t.rating ?? 0,
          bpm: t.bpm ?? null,
          musicalKey: t.musicalKey ?? '',
        })),
      },
      null,
      2,
    );
  }
  if (format === 'csv') {
    const rows = tracks.map((t) =>
      [
        t.title,
        t.artist,
        t.album,
        t.albumArtist ?? '',
        t.composer ?? '',
        t.genre ?? '',
        String(t.year ?? ''),
        String(t.trackNo ?? ''),
        String(t.discNo ?? ''),
        String(t.rating ?? 0),
        String(t.bpm ?? ''),
        t.musicalKey ?? '',
        String(t.durationMs ?? ''),
        t.residency,
        t.format ?? '',
      ]
        .map(csvCell)
        .join(','),
    );
    return [
      'title,artist,album,albumArtist,composer,genre,year,trackNo,discNo,rating,bpm,musicalKey,durationMs,residency,format',
      ...rows,
    ].join('\n');
  }
  const lines = ['#EXTM3U', `#PLAYLIST:${name}`];
  for (const track of tracks) {
    const seconds = track.durationMs ? Math.round(track.durationMs / 1000) : -1;
    lines.push(`#EXTINF:${seconds},${track.artist} - ${track.title}`);
    lines.push(track.residency === 'server' ? `/api/music/stream/${track.id}` : track.title);
  }
  return lines.join('\n');
}
