import { describe, expect, test } from 'bun:test';
import {
  albumGroupingArtist,
  albumGroupingKey,
  deriveSortName,
  extendedMetadataFromProbeTags,
  FOLDER_ARTWORK_STEMS,
  filenameFromMetadata,
  genreTree,
  metadataConflicts,
  metadataFromFilenamePattern,
  normalizeExtendedMetadata,
  normalizeGenre,
  parseMusicBrainzRecordingSearch,
  pickArtworkFilename,
  splitArtists,
} from '../../../packages/client/src/lib/music-metadata-depth';
import { mergeExtendedMetadata } from '../../../packages/client/src/lib/music-metadata-depth/normalize-extended-metadata';
import type { ExtendedMusicMetadata } from '../../../packages/client/src/lib/music-metadata-depth/types';

type ExtendedMusicMetadataPatch = Partial<ExtendedMusicMetadata> & { genre?: string };

describe('extended metadata record', () => {
  test('junk repair bounds and dedupes', () => {
    const normalized = normalizeExtendedMetadata({
      artists: ['A', 'a', ' B ', 42],
      compilation: '1',
      lyrics: '[00:01.00] line',
      replayGainTrackGainDb: '-7.25',
      replayGainTrackPeak: 99,
      tagPlayCount: 12.6,
      musicBrainzReleaseId: 'x'.repeat(100),
      genre: 'dnb',
      bogus: 'drop me',
    });
    expect(normalized.artists).toEqual(['A', 'B']);
    expect(normalized.compilation).toBe(true);
    expect(normalized.lyricsSynced).toBe(true);
    expect(normalized.replayGainTrackGainDb).toBe(-7.25);
    expect(normalized.replayGainTrackPeak).toBe(10);
    expect(normalized.tagPlayCount).toBe(13);
    expect(normalized.musicBrainzReleaseId).toHaveLength(64);
    expect(normalized.genrePath).toEqual(['Electronic', 'Drum & Bass']);
    expect('bogus' in normalized).toBe(false);
  });

  test('probe tags map ID3/Vorbis/MP4/APE spellings', () => {
    const id3 = extendedMetadataFromProbeTags(
      {
        TCMP: '1',
        'TXXX:MusicBrainz Album Id': 'release-id',
        USLT: 'plain lyrics',
        replaygain_track_gain: '-6.5 dB',
        replaygain_track_peak: '0.98',
        barcode: '1234567890123',
        label: 'Label',
        conductor: 'Conductor',
      },
      { artist: 'A feat. B', genre: 'Hip Hop' },
    );
    expect(id3.compilation).toBe(true);
    expect(id3.musicBrainzReleaseId).toBe('release-id');
    expect(id3.lyrics).toBe('plain lyrics');
    expect(id3.replayGainTrackGainDb).toBe(-6.5);
    expect(id3.artists).toEqual(['A', 'B']);
    expect(id3.genrePath).toEqual(['Hip-Hop']);

    const mp4 = extendedMetadataFromProbeTags({
      cpil: 'true',
      '----:com.apple.iTunes:MusicBrainz Artist Id': 'artist-id',
      '©lyr': '[00:02.00] synced',
      catalognumber: 'CAT-1',
    });
    expect(mp4.compilation).toBe(true);
    expect(mp4.musicBrainzArtistId).toBe('artist-id');
    expect(mp4.lyricsSynced).toBe(true);
    expect(mp4.catalogueNumber).toBe('CAT-1');
  });
});

describe('artist splitting + sort names', () => {
  test('configurable rules', () => {
    expect(splitArtists('Yzomandias feat. Guest & Other, Third x Fourth')).toEqual([
      'Yzomandias',
      'Guest',
      'Other',
      'Third',
      'Fourth',
    ]);
    expect(splitArtists('Simon & Garfunkel', { ampersand: false })).toEqual(['Simon & Garfunkel']);
    expect(splitArtists('Main (featuring Guest)')).toEqual(['Main', 'Guest']);
    expect(splitArtists('A vs. B with C; D')).toEqual(['A', 'B', 'C', 'D']);
  });

  test('sort names move leading articles', () => {
    expect(deriveSortName('The Beatles')).toBe('Beatles, The');
    expect(deriveSortName('Die Ärzte')).toBe('Ärzte, Die');
    expect(deriveSortName('Beatles, The')).toBe('Beatles, The');
    expect(deriveSortName('Yzomandias')).toBe('Yzomandias');
  });
});

describe('genres', () => {
  test('aliases canonicalise with hierarchy', () => {
    expect(normalizeGenre('hip hop')).toEqual({
      canonical: 'Hip-Hop',
      path: ['Hip-Hop'],
      genres: ['Hip-Hop'],
    });
    expect(normalizeGenre('DnB; Jungle').path).toEqual(['Electronic', 'Drum & Bass']);
    expect(normalizeGenre('custom thing').canonical).toBe('Custom Thing');
  });

  test('tree parents include descendants', () => {
    const tree = genreTree([
      { id: 1, genre: 'dnb' },
      { id: 2, genre: 'house' },
      { id: 3, genre: 'rap' },
    ]);
    const electronic = tree.find((node) => node.name === 'Electronic');
    expect(electronic?.count).toBe(2);
    expect(electronic?.trackIds).toEqual([1, 2]);
    expect(electronic?.children.map((child) => child.name).sort()).toEqual([
      'Drum & Bass',
      'House',
    ]);
  });
});

describe('album grouping', () => {
  test('compilations group by album alone', () => {
    const a = { artist: 'A', album: 'Hits', albumArtist: 'Various Artists' };
    const b = { artist: 'B', album: 'Hits', albumArtist: '' };
    const c = {
      artist: 'C',
      album: 'Hits',
      albumArtist: '',
      extendedMetadata: { compilation: true },
    };
    expect(albumGroupingKey(a)).toBe(albumGroupingKey(c));
    expect(albumGroupingKey(a)).not.toBe(albumGroupingKey(b));
    expect(albumGroupingArtist(a)).toBe('Various Artists');
  });
});

describe('filename patterns', () => {
  test('both directions with padding and sanitising', () => {
    const track = {
      artist: 'AC/DC',
      album: 'Album',
      title: 'Song: One',
      trackNo: 3,
      year: 2023,
    };
    expect(filenameFromMetadata('%artist% - %album% - %track% - %title%', track)).toBe(
      'AC_DC - Album - 03 - Song_ One',
    );
    expect(filenameFromMetadata('%artist% - %album% - %title%', { artist: 'A', title: 'T' })).toBe(
      'A - T',
    );
    expect(
      metadataFromFilenamePattern(
        '%artist% - %album% - %track% - %title%',
        'Yzomandias - Album - 03 - Song.flac',
      ),
    ).toEqual({ artist: 'Yzomandias', album: 'Album', trackNo: 3, title: 'Song' });
  });
});

describe('conflicts + artwork names', () => {
  test('only non-empty differing file values conflict', () => {
    expect(
      metadataConflicts(
        { title: 'File', genre: '', year: 2020, compilation: true },
        { title: 'Database', genre: 'Rap', year: 2020, compilation: false },
      ),
    ).toEqual([
      { field: 'compilation', fileValue: true, databaseValue: false },
      { field: 'title', fileValue: 'File', databaseValue: 'Database' },
    ]);
  });

  test('folder artwork priority', () => {
    expect(
      pickArtworkFilename(['folder.png', 'cover.jpg', 'song.flac'], FOLDER_ARTWORK_STEMS),
    ).toBe('cover.jpg');
    expect(pickArtworkFilename(['song.flac'], FOLDER_ARTWORK_STEMS)).toBeNull();
  });
});

describe('MusicBrainz auto-tag', () => {
  test('ISRC match scores 100 and candidates carry cover art', () => {
    const candidates = parseMusicBrainzRecordingSearch(
      {
        recordings: [
          {
            id: 'rec-1',
            title: 'Co Ty Oči??',
            isrcs: ['CZABC1234567'],
            'artist-credit': [{ name: 'Yzomandias', artist: { id: 'artist-1' } }],
            releases: [
              {
                id: 'rel-1',
                title: 'Zhora Vypadá Všechno Líp',
                date: '2023-05-01',
                barcode: '123',
                'label-info': [{ 'catalog-number': 'CAT', label: { name: 'Label' } }],
              },
            ],
          },
          { id: 'rec-2', title: 'Other', 'artist-credit': [{ name: 'Someone' }] },
        ],
      },
      { title: 'Co Ty Oči??', artist: 'Yzomandias', isrc: 'CZABC1234567' },
    );
    expect(candidates[0]?.score).toBe(100);
    expect(candidates[0]?.coverArtUrl).toContain('rel-1');
    expect(candidates[0]?.catalogueNumber).toBe('CAT');
    expect(candidates[1]?.score).toBeLessThan(50);
  });
});

describe('mergeExtendedMetadata', () => {
  test('patch wins, untouched fields survive, clears are explicit', () => {
    const patch: ExtendedMusicMetadataPatch = { genre: 'dnb', lyrics: '' };
    const merged = mergeExtendedMetadata(
      { artists: ['A'], lyrics: 'old', genre: 'house' },
      patch as Record<string, unknown>,
    );
    expect(merged.artists).toEqual(['A']);
    expect(merged.lyrics).toBe('');
    expect(merged.genrePath).toEqual(['Electronic', 'Drum & Bass']);
  });
});
