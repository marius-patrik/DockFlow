import { normalizeExtendedMetadata } from './normalize-extended-metadata';
import { normalizeGenre } from './normalize-genre';
import { splitArtists } from './split-artists';
import type { ExtendedMusicMetadata } from './types';

/**
 * Map ffprobe tag names to the extended record. The same logical field
 * arrives under different names per container: ID3v2.3/v2.4 frames
 * (TCMP, TXXX:MusicBrainz Album Id, USLT), Vorbis comments
 * (COMPILATION, MUSICBRAINZ_ALBUMID, LYRICS), MP4 atoms (cpil,
 * ----:com.apple.iTunes:MusicBrainz Album Id, ©lyr) and APE tags
 * (Compilation, MusicBrainz Album Id, Lyrics). Matching is
 * case-insensitive and ignores separators so all spellings land.
 */
export function extendedMetadataFromProbeTags(
  tags: Record<string, string>,
  context: { artist?: string | undefined; genre?: string | undefined } = {},
): ExtendedMusicMetadata {
  const byFoldedKey = new Map<string, string>();
  for (const [key, value] of Object.entries(tags)) {
    if (!value?.trim()) continue;
    const folded = key.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!byFoldedKey.has(folded)) byFoldedKey.set(folded, value.trim());
    // TXXX / ---- frames: keep the description part addressable too.
    const tail = key.split(/[:/]/).pop() ?? '';
    const foldedTail = tail.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (foldedTail && !byFoldedKey.has(foldedTail)) byFoldedKey.set(foldedTail, value.trim());
  }
  const pick = (...keys: string[]) => {
    for (const key of keys) {
      const found = byFoldedKey.get(key.toLowerCase().replace(/[^a-z0-9]/g, ''));
      if (found) return found;
    }
    return '';
  };
  const number = (...keys: string[]) => {
    const raw = pick(...keys).replace(',', '.').match(/-?\d+(?:\.\d+)?/);
    return raw ? Number(raw[0]) : null;
  };
  const compilationRaw = pick('compilation', 'tcmp', 'cpil', 'itunescompilation');
  const artist = context.artist || pick('artist');
  const genre = context.genre || pick('genre');
  return normalizeExtendedMetadata({
    artists: splitArtists(artist),
    barcode: pick('barcode', 'upc', 'ean', 'gtin'),
    catalogueNumber: pick(
      'catalognumber',
      'cataloguenumber',
      'catalog',
      'labelno',
      'catalognr',
    ),
    label: pick('label', 'publisher', 'organization', 'organisation', 'tpub'),
    copyright: pick('copyright', 'tcop', 'cprt'),
    compilation: /^(1|true|yes)$/i.test(compilationRaw),
    work: pick('work', 'grouping', 'tit1', 'contentgroup'),
    movement: pick('movement', 'movementname', 'mvin'),
    conductor: pick('conductor', 'tpe3'),
    orchestra: pick('orchestra', 'ensemble', 'tpe2ensemble'),
    soloist: pick('soloist', 'performer', 'tpe1soloist'),
    artistSort: pick('artistsort', 'artistsortorder', 'tsop', 'soar'),
    albumSort: pick('albumsort', 'albumsortorder', 'tsoa', 'soal'),
    titleSort: pick('titlesort', 'titlesortorder', 'tsot', 'sonm'),
    musicBrainzRecordingId: pick(
      'musicbrainzrecordingid',
      'musicbrainztrackid',
      'musicbrainz recording id',
    ),
    musicBrainzReleaseId: pick('musicbrainzalbumid', 'musicbrainzreleaseid'),
    musicBrainzArtistId: pick('musicbrainzartistid'),
    lyrics: pick('lyrics', 'uslt', 'unsyncedlyrics', 'syncedlyrics', 'lyr'),
    replayGainTrackGainDb: number('replaygaintrackgain', 'rgad', 'replaygain track gain'),
    replayGainTrackPeak: number('replaygaintrackpeak'),
    replayGainAlbumGainDb: number('replaygainalbumgain'),
    replayGainAlbumPeak: number('replaygainalbumpeak'),
    tagPlayCount: number('playcount', 'playcounter', 'pcnt'),
    genrePath: normalizeGenre(genre).path,
  });
}
