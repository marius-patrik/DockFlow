import type { ExportableTrack } from '@dockflow/plugin-music/functions/music-playlist-tools';

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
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
