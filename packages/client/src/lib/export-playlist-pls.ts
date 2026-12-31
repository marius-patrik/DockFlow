import type { ExportableTrack } from '@dockflow/plugin-music/functions/music-playlist-tools';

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
