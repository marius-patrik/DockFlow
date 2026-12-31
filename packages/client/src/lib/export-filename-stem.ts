/** Filesystem-safe export filename stem from artist/title. */
export function exportFilenameStem(artist: string, title: string, suffix: string): string {
  const base = [artist.trim(), title.trim()].filter(Boolean).join(' - ') || 'track';
  const cleaned = base
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w\- ]+/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 80)
    .replace(/-+$/, '');
  const cleanSuffix = suffix.replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '');
  return cleanSuffix ? `${cleaned || 'track'}-${cleanSuffix}` : cleaned || 'track';
}
