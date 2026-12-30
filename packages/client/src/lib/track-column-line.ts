import type {
  TrackColumn,
  TrackColumnSource,
} from '@dockflow/plugin-music/functions/music-settings-depth';

/** The row secondary line: visible columns in order, empty fields skipped. */
export function trackColumnLine(
  track: TrackColumnSource,
  columns: readonly TrackColumn[],
  formatDuration: (durationMs: number | null | undefined) => string,
): string {
  const parts: string[] = [];
  for (const column of columns) {
    if (!column.visible) continue;
    switch (column.id) {
      case 'artist':
        if (track.artist) parts.push(track.artist);
        break;
      case 'album':
        if (track.album) parts.push(track.album);
        break;
      case 'duration':
        parts.push(formatDuration(track.durationMs));
        break;
      case 'residency':
        if (track.residency) parts.push(track.residency);
        break;
      case 'format':
        if (track.format) parts.push(track.format);
        break;
      case 'genre':
        if (track.genre) parts.push(track.genre);
        break;
      case 'year':
        if (track.year) parts.push(String(track.year));
        break;
      case 'bpm':
        if (track.bpm) parts.push(`${track.bpm} BPM`);
        break;
      case 'musicalKey':
        if (track.musicalKey) parts.push(track.musicalKey);
        break;
      case 'rating':
        if ((track.rating ?? 0) > 0) parts.push(`★ ${track.rating}`);
        break;
    }
  }
  return parts.join(' · ');
}
