/** Parse a PLS radio playlist to its first stream URL. */
export function parsePlsPlaylist(text: string): string | null {
  const match = /^File1=(.+)$/m.exec(text);
  return match ? (match[1] as string).trim() : null;
}
