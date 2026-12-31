export function buildPortablePlaylist(
  name: string,
  entries: Array<{ path: string; title: string; artist: string; durationMs: number | null }>,
): string {
  const lines = ['#EXTM3U', `#PLAYLIST:${name.replace(/[\r\n]/g, ' ')}`];
  for (const entry of entries) {
    const seconds = entry.durationMs ? Math.round(entry.durationMs / 1000) : -1;
    lines.push(`#EXTINF:${seconds},${entry.artist} - ${entry.title}`.replace(/[\r\n]/g, ' '));
    lines.push(entry.path);
  }
  return `${lines.join('\n')}\n`;
}
