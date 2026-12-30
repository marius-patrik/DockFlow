import {
  MUSIC_METADATA_FIELDS,
  type MusicMetadataPatch,
} from '@dockflow/plugin-music/functions/music-metadata';
import { cleanText } from './music-metadata-clean-text';
import { parseMusicPosition } from './parse-music-position';
import { parseMusicYear } from './parse-music-year';

/** Normalise an editor patch, preserving explicit null clears. */
export function normalizeMusicMetadataPatch(patch: MusicMetadataPatch): MusicMetadataPatch {
  const normalized: MusicMetadataPatch = {};
  for (const field of MUSIC_METADATA_FIELDS) {
    if (!(field in patch)) continue;
    const value = patch[field];
    if (value == null) {
      normalized[field] =
        field === 'rating' || field === 'tagPlayCount'
          ? 0
          : field === 'compilation'
            ? false
            : field.startsWith('replayGain')
              ? null
              : null;
    } else if (field === 'compilation')
      normalized[field] = value === true || value === 'true' || value === 1;
    else if (field === 'tagPlayCount')
      normalized[field] = Math.min(1_000_000_000, Math.max(0, Math.round(Number(value)) || 0));
    else if (field.startsWith('replayGain')) {
      const numeric = Number(String(value).replace(/db$/i, '').trim());
      const peak = field.endsWith('Peak');
      normalized[field] = Number.isFinite(numeric)
        ? Math.min(peak ? 4 : 30, Math.max(peak ? 0 : -30, numeric))
        : null;
    } else if (field === 'year') normalized[field] = parseMusicYear(value);
    else if (field === 'trackNo' || field === 'discNo')
      normalized[field] = parseMusicPosition(value);
    else if (field === 'rating')
      normalized[field] = Math.min(5, Math.max(0, Math.round(Number(value)) || 0));
    else if (field === 'bpm')
      normalized[field] = Number.isFinite(Number(value))
        ? Math.min(400, Math.max(20, Math.round(Number(value))))
        : null;
    else
      normalized[field] = cleanText(
        value,
        field === 'artworkUrl'
          ? 2000
          : field === 'embeddedLyrics'
            ? 20000
            : field === 'artists'
              ? 1000
              : 500,
      );
  }
  if (typeof normalized.title === 'string' && !normalized.title) delete normalized.title;
  return normalized;
}
