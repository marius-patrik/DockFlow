import type { MusicMetadata } from '@dockflow/plugin-music/functions/music-metadata';
import { boundedInteger } from './music-metadata-bounded-integer';
import { cleanText } from './music-metadata-clean-text';
import { parseMusicYear } from './parse-music-year';

export function normalizeMusicMetadata(
  value: { [K in keyof MusicMetadata]?: MusicMetadata[K] | undefined } | null | undefined,
): MusicMetadata {
  return {
    albumArtist: cleanText(value?.albumArtist),
    composer: cleanText(value?.composer),
    genre: cleanText(value?.genre),
    year: parseMusicYear(value?.year),
    trackNo: boundedInteger(value?.trackNo, 1, 9999),
    discNo: boundedInteger(value?.discNo, 1, 999),
    rating: boundedInteger(value?.rating, 0, 5) ?? 0,
    bpm: boundedInteger(value?.bpm, 20, 400),
    musicalKey: cleanText(value?.musicalKey, 32),
  };
}
