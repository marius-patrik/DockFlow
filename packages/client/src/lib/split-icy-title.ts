/** Split an ICY "Artist - Title" string when it has that shape. */
export function splitIcyTitle(title: string): { artist: string; title: string } {
  const index = title.indexOf(' - ');
  if (index <= 0) return { artist: '', title };
  return { artist: title.slice(0, index).trim(), title: title.slice(index + 3).trim() };
}
