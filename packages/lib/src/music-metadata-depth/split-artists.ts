export interface ArtistSplitOptions {
  featuring?: boolean | undefined;
  ampersand?: boolean | undefined;
  comma?: boolean | undefined;
  cross?: boolean | undefined;
  with?: boolean | undefined;
  versus?: boolean | undefined;
  semicolon?: boolean | undefined;
}

export const DEFAULT_ARTIST_SPLIT_OPTIONS: Required<ArtistSplitOptions> = {
  featuring: true,
  ampersand: true,
  comma: true,
  cross: true,
  with: true,
  versus: true,
  semicolon: true,
};

/**
 * Split a credited artist string into individual artists. Every rule
 * is switchable so names that legitimately contain `&` or commas
 * survive when the caller turns that rule off. Featured artists keep
 * no marker; order is credit order, duplicates fold away.
 */
export function splitArtists(value: string, options: ArtistSplitOptions = {}): string[] {
  const rules = { ...DEFAULT_ARTIST_SPLIT_OPTIONS, ...options };
  let text = value.trim();
  if (!text) return [];
  // Bracketed featuring credits: "Song artist (feat. Guest)".
  if (rules.featuring) {
    text = text.replace(
      /\s*[([]\s*(?:feat\.?|ft\.?|featuring)\s+([^)\]]+)[)\]]/gi,
      (_match, guest: string) => `; ${guest}`,
    );
  }
  const separators: string[] = [];
  if (rules.semicolon) separators.push(';');
  if (rules.featuring)
    separators.push('\\bfeat\\.?(?=\\s|$)', '\\bft\\.?(?=\\s|$)', '\\bfeaturing\\b');
  if (rules.versus) separators.push('\\bvs\\.?(?=\\s|$)', '\\bversus\\b');
  if (rules.with) separators.push('\\bwith\\b');
  if (rules.cross) separators.push('\\s+x\\s+');
  if (rules.ampersand) separators.push('&');
  if (rules.comma) separators.push(',');
  const parts = separators.length ? text.split(new RegExp(separators.join('|'), 'i')) : [text];
  const seen = new Set<string>();
  const artists: string[] = [];
  for (const part of parts) {
    const name = part
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^[([]|[)\]]$/g, '')
      .trim();
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    artists.push(name.slice(0, 300));
  }
  return artists.slice(0, 32);
}
