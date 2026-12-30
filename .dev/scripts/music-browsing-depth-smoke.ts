/**
 * Music browsing depth smoke (slice 36): pages, grouping toggle,
 * folder tree, chips, columns and procedure presence. Pure — no DB.
 */
import {
  albumPage,
  applyFilterChips,
  artistPage,
  type BrowsingTrack,
  browsingArtistGroups,
  folderTree,
  parseVisibleColumns,
} from '@dockflow/plugin-music/functions/music-browsing-depth';
import { musicBrowsingDepthProcedures } from '../../packages/server/src/music-browsing-depth';

let failures = 0;
function check(name: string, ok: boolean) {
  if (!ok) {
    failures += 1;
    console.error(`FAIL ${name}`);
  }
}

const track: BrowsingTrack = {
  id: 1,
  title: 'One',
  artist: 'A feat. B',
  album: 'Alb',
  durationMs: 1000,
  artworkUrl: null,
  residency: 'server',
  format: 'flac',
  sizeBytes: 1,
  favourite: true,
  albumArtist: 'A',
  genre: 'Rap',
  year: 2020,
  trackNo: 1,
  discNo: 1,
  rating: 5,
  createdAt: '2026-01-01T00:00:00Z',
  location: '/music/A/Alb/one.flac',
  playCount: 3,
};

check('track mode splits guest', browsingArtistGroups([track], 'track').length === 2);
check('album page', albumPage([track], 'Alb', 'A')?.trackCount === 1);
check('artist appears-on', artistPage([track], 'B')?.appearsOn.length === 1);
check('folder tree', folderTree([track])[0]?.trackCount === 1);
check('chips', applyFilterChips([track], ['lossless', 'favourites']).length === 1);
check('columns', parseVisibleColumns('plays')[0] === 'title');
for (const name of [
  'browsingArtists',
  'albumPage',
  'artistPage',
  'genrePage',
  'composerPage',
  'folderTree',
  'browsingColumns',
] as const) {
  check(`procedure ${name}`, name in musicBrowsingDepthProcedures);
}

if (failures) process.exit(1);
console.log('music browsing depth smoke ok');
