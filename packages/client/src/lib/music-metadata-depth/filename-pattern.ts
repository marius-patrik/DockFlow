export interface FilenamePatternTrack {
  title?: string | undefined;
  artist?: string | undefined;
  albumArtist?: string | undefined;
  album?: string | undefined;
  composer?: string | undefined;
  genre?: string | undefined;
  year?: number | null | undefined;
  trackNo?: number | null | undefined;
  discNo?: number | null | undefined;
}

const TOKENS = [
  'albumartist',
  'artist',
  'album',
  'title',
  'composer',
  'genre',
  'year',
  'track',
  'disc',
] as const;
type FilenameToken = (typeof TOKENS)[number];

function tokenValue(token: FilenameToken, track: FilenamePatternTrack): string {
  switch (token) {
    case 'artist':
      return track.artist ?? '';
    case 'albumartist':
      return track.albumArtist || track.artist || '';
    case 'album':
      return track.album ?? '';
    case 'title':
      return track.title ?? '';
    case 'composer':
      return track.composer ?? '';
    case 'genre':
      return track.genre ?? '';
    case 'year':
      return track.year ? String(track.year) : '';
    case 'track':
      return track.trackNo ? String(track.trackNo).padStart(2, '0') : '';
    case 'disc':
      return track.discNo ? String(track.discNo) : '';
  }
}

function sanitiseFilename(value: string): string {
  return value
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/\s+/g, ' ')
    .replace(/(\s*-\s*){2,}/g, ' - ')
    .replace(/^[\s.-]+|[\s.-]+$/g, '')
    .trim()
    .slice(0, 240);
}

/** Tag-to-filename: `%artist% - %album% - %track% - %title%`. */
export function filenameFromMetadata(pattern: string, track: FilenamePatternTrack): string {
  const replaced = pattern.replace(/%([a-z]+)%/gi, (match, name: string) => {
    const token = name.toLowerCase() as FilenameToken;
    return TOKENS.includes(token) ? tokenValue(token, track) : match;
  });
  return sanitiseFilename(replaced) || 'untitled';
}

/** Filename-to-tag with the same pattern language. */
export function metadataFromFilenamePattern(
  pattern: string,
  filename: string,
): Partial<
  Record<
    | 'artist'
    | 'albumArtist'
    | 'album'
    | 'title'
    | 'composer'
    | 'genre'
    | 'year'
    | 'trackNo'
    | 'discNo',
    string | number
  >
> {
  const stem = filename.replace(/\.[^.]+$/, '');
  const tokens: FilenameToken[] = [];
  const source = pattern
    .split(/(%[a-z]+%)/gi)
    .map((part) => {
      const match = part.match(/^%([a-z]+)%$/i);
      const token = match?.[1]?.toLowerCase() as FilenameToken | undefined;
      if (token && TOKENS.includes(token)) {
        tokens.push(token);
        return '(.+?)';
      }
      return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    })
    .join('');
  const match = stem.match(new RegExp(`^${source}$`, 'i'));
  if (!match) return {};
  const out: Partial<
    Record<
      | 'artist'
      | 'albumArtist'
      | 'album'
      | 'title'
      | 'composer'
      | 'genre'
      | 'year'
      | 'trackNo'
      | 'discNo',
      string | number
    >
  > = {};
  tokens.forEach((token, index) => {
    const raw = (match[index + 1] ?? '').trim();
    if (!raw) return;
    const key =
      token === 'track'
        ? 'trackNo'
        : token === 'disc'
          ? 'discNo'
          : token === 'albumartist'
            ? 'albumArtist'
            : token;
    if (token === 'track' || token === 'disc' || token === 'year') {
      const number = Number.parseInt(raw, 10);
      if (Number.isFinite(number)) out[key] = number;
    } else {
      out[key] = raw;
    }
  });
  return out;
}
