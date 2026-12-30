import assert from 'node:assert/strict';
import { commonMusicMetadata } from '../../packages/client/src/lib/common-music-metadata';
import { evaluateSmartPlaylist } from '../../packages/client/src/lib/evaluate-smart-playlist';
import { groupAlbums } from '../../packages/client/src/lib/group-albums';
import { groupMusicFacet } from '../../packages/client/src/lib/group-music-facet';
import { metadataFromFilename } from '../../packages/client/src/lib/metadata-from-filename';
import { metadataFromProbeTags } from '../../packages/client/src/lib/metadata-from-probe-tags';
import { normalizeMusicMetadataPatch } from '../../packages/client/src/lib/normalize-music-metadata-patch';
import { searchLibrary } from '../../packages/client/src/lib/search-library';
import { sortLibraryTracks } from '../../packages/client/src/lib/sort-library-tracks';

let checks = 0;
const check = (name: string, fn: () => void) => {
  fn();
  checks += 1;
  console.log(`ok ${name}`);
};

const base = {
  durationMs: 180_000,
  artworkUrl: null,
  residency: 'server',
  format: 'flac',
  sizeBytes: 10,
  favourite: false,
  createdAt: new Date('2026-01-01'),
};
const tracks = [
  {
    ...base,
    id: 1,
    title: 'Co Ty Oči??',
    artist: 'Yzomandias',
    album: 'Zhora Vypadá Všechno Líp',
    albumArtist: 'Yzomandias',
    composer: 'Yzomandias',
    genre: 'Hip-hop',
    year: 2023,
    trackNo: 2,
    rating: 5,
    bpm: 140,
    musicalKey: '8A',
  },
  {
    ...base,
    id: 2,
    title: 'Intro',
    artist: 'Guest',
    album: 'Zhora Vypadá Všechno Líp',
    albumArtist: 'Yzomandias',
    composer: 'Producer',
    genre: 'Hip-hop',
    year: 2023,
    trackNo: 1,
    rating: 4,
    bpm: 90,
    musicalKey: '8A',
  },
  {
    ...base,
    id: 3,
    title: 'Old Song',
    artist: 'Someone',
    album: 'Archive',
    albumArtist: '',
    composer: 'Composer',
    genre: 'Jazz',
    year: 1961,
    trackNo: 1,
    rating: 3,
    bpm: 72,
    musicalKey: 'C',
  },
];

check('probe tags map ID3/Vorbis names', () => {
  const meta = metadataFromProbeTags({
    album_artist: 'Yzomandias',
    composer: 'Writer',
    genre: 'Hip-hop',
    date: '2023-05-01',
    track: '2/12',
    disc: '1/2',
    bpm: '140',
    initialkey: '8A',
    rating: '255',
  });
  assert.equal(meta.albumArtist, 'Yzomandias');
  assert.equal(meta.year, 2023);
  assert.equal(meta.trackNo, 2);
  assert.equal(meta.rating, 5);
});
check('filename patterns parse', () => {
  assert.deepEqual(metadataFromFilename('Yzomandias - Album - 03 - Song.flac'), {
    artist: 'Yzomandias',
    album: 'Album',
    trackNo: 3,
    title: 'Song',
  });
  assert.deepEqual(metadataFromFilename('03. Artist - Song.mp3'), {
    trackNo: 3,
    artist: 'Artist',
    title: 'Song',
  });
});
check('facet grouping genre/year/decade', () => {
  assert.equal(groupMusicFacet(tracks, 'genre')[0]?.label, 'Hip-hop');
  assert.equal(groupMusicFacet(tracks, 'year')[0]?.label, '2023');
  assert.equal(groupMusicFacet(tracks, 'decade').at(-1)?.label, '1960s');
});
check('album grouping uses album artist and disc/track order', () => {
  const album = groupAlbums(tracks).find((group) => group.album.startsWith('Zhora'));
  assert.equal(album?.artist, 'Yzomandias');
  assert.deepEqual(
    album?.tracks.map((track) => track.id),
    [2, 1],
  );
});
check('search and sort use metadata', () => {
  assert.equal(searchLibrary(tracks, 'hip-hop 2023').length, 2);
  assert.equal(sortLibraryTracks(tracks, 'rating')[0]?.id, 1);
  assert.equal(sortLibraryTracks(tracks, 'year')[0]?.year, 2023);
});
check('batch common fields and patch normalisation', () => {
  const common = commonMusicMetadata(tracks.slice(0, 2));
  assert.equal(common.genre, 'Hip-hop');
  assert.equal('title' in common, false);
  assert.deepEqual(
    normalizeMusicMetadataPatch({ genre: ' Rap ', year: '1999-01-01', rating: 9, composer: null }),
    {
      genre: 'Rap',
      year: 1999,
      rating: 5,
      composer: null,
    },
  );
});
check('smart rules use genre/year/rating/bpm/key', () => {
  const matched = evaluateSmartPlaylist(tracks, {
    match: 'all',
    rules: [
      { field: 'genre', operator: 'contains', value: 'hip' },
      { field: 'year', operator: 'atLeast', value: 2020 },
      { field: 'rating', operator: 'atLeast', value: 5 },
      { field: 'bpm', operator: 'greaterThan', value: 120 },
      { field: 'musicalKey', operator: 'is', value: '8A' },
    ],
    limit: null,
    limitBy: 'mostRecent',
  });
  assert.deepEqual(
    matched.map((track) => track.id),
    [1],
  );
});

console.log(`music-metadata-smoke: ${checks} checks ok`);
