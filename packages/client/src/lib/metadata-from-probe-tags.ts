import type { MusicMetadata } from '@dockflow/plugin-music/functions/music-metadata';
import { boundedInteger } from './music-metadata-bounded-integer';
import { normalizeMusicMetadata } from './normalize-music-metadata';
import { parseMusicPosition } from './parse-music-position';
import { parseMusicYear } from './parse-music-year';

/** Map ffprobe format tags (ID3/Vorbis/MP4 names vary by container). */
export function metadataFromProbeTags(tags: Record<string, string>): MusicMetadata & {
  title?: string | undefined;
  artist?: string | undefined;
  album?: string | undefined;
  isrc?: string | undefined;
} {
  const pick = (...keys: string[]) => {
    for (const key of keys) {
      const found = Object.entries(tags).find(([name]) => name.toLowerCase() === key);
      if (found?.[1]?.trim()) return found[1].trim();
    }
    return undefined;
  };
  const ratingRaw = pick('rating', 'popularimeter', 'popm');
  const ratingNumber = ratingRaw ? Number(ratingRaw) : Number.NaN;
  return {
    title: pick('title'),
    artist: pick('artist'),
    album: pick('album'),
    isrc: pick('isrc'),
    ...normalizeMusicMetadata({
      albumArtist: pick('album_artist', 'albumartist', 'album artist', 'aart'),
      composer: pick('composer', 'wcom'),
      genre: pick('genre'),
      year: parseMusicYear(pick('date', 'year', 'originaldate', 'tyer', 'tdrc')),
      trackNo: parseMusicPosition(pick('track', 'tracknumber', 'trck')),
      discNo: parseMusicPosition(pick('disc', 'discnumber', 'tpos')),
      rating: Number.isFinite(ratingNumber)
        ? ratingNumber > 5
          ? Math.round((ratingNumber / 255) * 5)
          : ratingNumber
        : 0,
      bpm: boundedInteger(pick('bpm', 'tbpm'), 20, 400),
      musicalKey: pick('initialkey', 'musicalkey', 'key', 'tkey') ?? '',
    }),
  };
}
