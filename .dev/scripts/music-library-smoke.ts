import { activeLyricIndex } from '../../packages/client/src/lib/active-lyric-index';
import { exportTrackList } from '../../packages/client/src/lib/export-track-list';
import { groupAlbums } from '../../packages/client/src/lib/group-albums';
import { groupArtists } from '../../packages/client/src/lib/group-artists';
import { libraryStatistics } from '../../packages/client/src/lib/library-statistics';
import type { LibraryTrackLike } from '../../packages/client/src/lib/music-library';
import { parseSyncedLyrics } from '../../packages/client/src/lib/parse-synced-lyrics';
import { rankByPlays } from '../../packages/client/src/lib/rank-by-plays';
import { searchLibrary } from '../../packages/client/src/lib/search-library';
import { sortLibraryTracks } from '../../packages/client/src/lib/sort-library-tracks';

let failures = 0;
function check(name: string, condition: boolean) {
  console.log(`${condition ? 'ok' : 'FAIL'} ${name}`);
  if (!condition) failures += 1;
}

const track = (partial: Partial<LibraryTrackLike> & { id: number }): LibraryTrackLike => ({
  title: `Track ${partial.id}`,
  artist: 'Artist',
  album: 'Album',
  durationMs: 180_000,
  artworkUrl: null,
  residency: 'server',
  format: 'flac',
  sizeBytes: 1000,
  favourite: false,
  createdAt: '2026-12-27T00:00:00Z',
  ...partial,
});

const tracks = [
  track({
    id: 1,
    title: 'Co Ty Oči??',
    artist: 'Yzomandias',
    album: 'Zhora Vypadá Všechno Líp',
    favourite: true,
  }),
  track({
    id: 2,
    title: 'Druhá',
    artist: 'Yzomandias',
    album: 'Zhora Vypadá Všechno Líp',
    durationMs: 120_000,
  }),
  track({
    id: 3,
    title: 'Alpha',
    artist: 'Beta',
    album: '',
    residency: 'client',
    format: null,
    createdAt: '2026-12-28T00:00:00Z',
  }),
];

check('search folds diacritics', searchLibrary(tracks, 'oci').length === 1);
check('search multi-term artist+title', searchLibrary(tracks, 'yzomandias druha').length === 1);
check('search empty returns all', searchLibrary(tracks, ' ').length === 3);
check('sort title', sortLibraryTracks(tracks, 'title')[0]?.id === 3);
check('sort duration', sortLibraryTracks(tracks, 'duration')[0]?.id === 2);
check('sort dateAdded desc', sortLibraryTracks(tracks, 'dateAdded')[0]?.id === 3);
const albums = groupAlbums(tracks);
check('albums grouped', albums.length === 2 && albums.some((a) => a.tracks.length === 2));
check(
  'unknown album labelled',
  albums.some((a) => a.album === 'Unknown album'),
);
const artists = groupArtists(tracks);
check('artists grouped', artists.length === 2 && artists[1]?.albumCount === 1);
const stats = libraryStatistics(tracks);
check(
  'statistics counts',
  stats.trackCount === 3 && stats.favouriteCount === 1 && stats.byResidency.server === 2,
);
check('statistics duration', stats.totalDurationMs === 480_000);
const ranked = rankByPlays(
  tracks,
  new Map([
    [1, 5],
    [3, 9],
  ]),
);
check('rank by plays', ranked[0]?.track.id === 3 && ranked.length === 2);

const lines = parseSyncedLyrics(
  '[00:01.50]First\n[00:03.00][00:05.25]Again\nplain line\n[ti:Title]',
);
check(
  'lrc parsed + multi-stamp',
  lines.length === 3 && lines[0]?.atMs === 1500 && lines[2]?.atMs === 5250,
);
check(
  'active lyric index',
  activeLyricIndex(lines, 0) === -1 && activeLyricIndex(lines, 3200) === 1,
);

check(
  'export m3u8',
  exportTrackList(tracks, 'm3u8', 'Mix').includes('#EXTINF:180,Yzomandias - Co Ty Oči??'),
);
check('export csv header+rows', exportTrackList(tracks, 'csv').split('\n').length === 4);
check('export json', JSON.parse(exportTrackList(tracks, 'json')).tracks.length === 3);

if (failures) process.exit(1);
console.log('music-library-smoke: all ok');
