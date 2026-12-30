import type { MusicHistoryEntryLike } from '@dockflow/plugin-music/functions/music-stats';
import { playedTime } from './music-stats-played-time';

function csvCell(value: string): string {
  return /[",\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

export function exportMusicHistory(
  entries: readonly MusicHistoryEntryLike[],
  format: 'csv' | 'json',
): string {
  const rows = entries.map((entry) => ({
    playedAt: new Date(playedTime(entry)).toISOString(),
    title: entry.title,
    artist: entry.artist,
    album: entry.album,
    context: entry.contextLabel ?? '',
    trackId: entry.trackId,
  }));
  if (format === 'json') return JSON.stringify(rows, null, 2);
  const lines = ['playedAt,title,artist,album,context,trackId'];
  for (const row of rows) {
    lines.push(
      [row.playedAt, row.title, row.artist, row.album, row.context, String(row.trackId ?? '')]
        .map(csvCell)
        .join(','),
    );
  }
  return lines.join('\n');
}
