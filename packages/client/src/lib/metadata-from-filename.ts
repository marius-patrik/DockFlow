/**
 * Parse common filename patterns into tags. Supported separators are
 * "Artist - Album - 03 - Title", "03. Artist - Title" and
 * "Artist - Title"; unknown shapes only yield a cleaned title.
 */
export function metadataFromFilename(filename: string): {
  title: string;
  artist?: string;
  album?: string | undefined;
  trackNo?: number;
} {
  const stem = filename
    .replace(/\.[^.]+$/, '')
    .replace(/_/g, ' ')
    .trim();
  const parts = stem
    .split(/\s+-\s+/)
    .map((part) => part.trim())
    .filter(Boolean);
  const numbered = stem.match(/^(\d{1,3})[.\s-]+(.+)$/);
  if (parts.length >= 4 && /^\d{1,3}$/.test(parts[2] ?? '')) {
    return {
      artist: parts[0]!,
      album: parts[1]!,
      trackNo: Number(parts[2]),
      title: parts.slice(3).join(' - '),
    };
  }
  if (numbered && parts.length >= 2) {
    const rest = (numbered[2] ?? '').split(/\s+-\s+/);
    if (rest.length >= 2) {
      return { trackNo: Number(numbered[1]), artist: rest[0]!, title: rest.slice(1).join(' - ') };
    }
  }
  if (parts.length >= 2) return { artist: parts[0]!, title: parts.slice(1).join(' - ') };
  return { title: stem };
}
