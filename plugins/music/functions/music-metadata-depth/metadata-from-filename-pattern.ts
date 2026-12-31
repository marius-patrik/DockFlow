import { FILENAME_TOKENS, type FilenameToken } from './filename-pattern';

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
      if (token && FILENAME_TOKENS.includes(token)) {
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
