/** Parse an M3U radio playlist to its first stream URL. */
export function parseM3uPlaylist(text: string): string | null {
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed && !trimmed.startsWith('#')) return trimmed;
  }
  return null;
}
