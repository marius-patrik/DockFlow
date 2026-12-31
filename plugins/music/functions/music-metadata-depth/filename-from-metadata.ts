import { FILENAME_TOKENS, type FilenamePatternTrack, type FilenameToken } from './filename-pattern';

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
    return FILENAME_TOKENS.includes(token) ? tokenValue(token, track) : match;
  });
  return sanitiseFilename(replaced) || 'untitled';
}
