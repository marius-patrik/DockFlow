export function splitArtistTitle(text: string): { artist: string; title: string } {
  const cleaned = text.replace(/^\s*\d{1,3}[.)]\s+/, '').trim();
  const dash = cleaned.match(/^(.+?)\s+[-–—]\s+(.+)$/);
  if (dash) return { artist: (dash[1] ?? '').trim(), title: (dash[2] ?? '').trim() };
  const by = cleaned.match(/^(.+?)\s+by\s+(.+)$/i);
  if (by) return { artist: (by[2] ?? '').trim(), title: (by[1] ?? '').trim() };
  return { artist: '', title: cleaned };
}
