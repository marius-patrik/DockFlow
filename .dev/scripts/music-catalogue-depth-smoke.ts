/**
 * Music catalogue depth smoke (slice 35): Discogs parsing, artist /
 * discography / album models, wishlist matching, hit actions,
 * provider status and procedure presence. Pure — no DB/network.
 */
import { catalogueHitActions } from '../../packages/client/src/lib/catalogue-hit-actions';
import { catalogueProviderStatus } from '../../packages/client/src/lib/catalogue-provider-status';
import { parseDiscography } from '../../packages/client/src/lib/parse-discography';
import { parseDiscogsResults } from '../../packages/client/src/lib/parse-discogs-results';
import { parseMusicBrainzRelease } from '../../packages/client/src/lib/parse-music-brainz-release';
import { parseWishlist } from '../../packages/client/src/lib/parse-wishlist';
import { wishlistStatus } from '../../packages/client/src/lib/wishlist-status';
import { musicCatalogueDepthProcedures } from '../../packages/server/src/music-catalogue-depth';

let failures = 0;
function check(name: string, ok: boolean) {
  if (!ok) {
    failures += 1;
    console.error(`FAIL ${name}`);
  }
}

check(
  'discogs needs-key without token',
  catalogueProviderStatus({}).find((p) => p.id === 'discogs')?.state === 'needs-key',
);
check(
  'discogs parse',
  parseDiscogsResults({
    results: [{ id: 1, type: 'release', title: 'A - B', uri: '/release/1' }],
  })[0]?.artist === 'A',
);
check(
  'discography newest first',
  parseDiscography({
    'release-groups': [
      { id: '1', title: 'Old', 'primary-type': 'Album', 'first-release-date': '2010' },
      { id: '2', title: 'New', 'primary-type': 'Album', 'first-release-date': '2024' },
    ],
  })[0]?.title === 'New',
);
check(
  'album tracklist',
  parseMusicBrainzRelease({
    id: 'r',
    title: 'T',
    media: [{ tracks: [{ position: 1, title: 'One', length: 1000, recording: { id: 'x' } }] }],
  })?.totalLengthMs === 1000,
);
const wishlist = parseWishlist([{ title: 'One', artist: 'A', addedAt: 1 }]);
check(
  'wishlist owned match',
  wishlistStatus(wishlist, [{ id: 5, title: 'One', artist: 'A' }]).owned === 1,
);
check(
  'hit actions',
  catalogueHitActions({ title: 'T', artist: 'A' }).some(
    (action) => action.id === 'youtubeMatch' && action.enabled,
  ),
);
for (const name of [
  'catalogueProviders',
  'catalogueArtist',
  'catalogueAlbum',
  'wishlistCheck',
  'catalogueActions',
] as const)
  check(`procedure ${name}`, name in musicCatalogueDepthProcedures);

if (failures) process.exit(1);
console.log('music catalogue depth smoke: all ok');
