/**
 * Music slice 16 smoke: release-variant grouping, explicit/clean
 * badges, discography completeness + missing albums, followed-artist
 * new-release alerts, MusicBrainz/Wikidata/Cover Art payload parsing,
 * album credits + booklet images, own-stats popularity, and MCP
 * projection of the enrichment procedures. Fixture payloads keep the
 * smoke offline; live MusicBrainz checks run manually per slice.
 */

import { discographyCompleteness } from '../../packages/client/src/lib/discography-completeness';
import { explicitBadge } from '../../packages/client/src/lib/explicit-badge';
import { groupReleaseVariants } from '../../packages/client/src/lib/group-release-variants';
import type { EnrichmentTrack } from '../../packages/client/src/lib/music-enrichment';
import { parseMusicBrainzArtist } from '../../packages/client/src/lib/music-enrichment-parse-music-brainz-artist';
import { newReleasesSince } from '../../packages/client/src/lib/new-releases-since';
import { parseAlbumCredits } from '../../packages/client/src/lib/parse-album-credits';
import { parseCoverArtImages } from '../../packages/client/src/lib/parse-cover-art-images';
import { parseReleaseGroups } from '../../packages/client/src/lib/parse-release-groups';
import { toggleFollowedArtist } from '../../packages/client/src/lib/toggle-followed-artist';
import { trackPopularity } from '../../packages/client/src/lib/track-popularity';

let failures = 0;
function check(name: string, ok: boolean, detail = '') {
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
}

function track(partial: Partial<EnrichmentTrack> & { id: number }): EnrichmentTrack {
  return {
    title: `Track ${partial.id}`,
    artist: 'Yzomandias',
    album: 'Zhůra',
    albumArtist: '',
    genre: 'Hip hop',
    year: 2023,
    favourite: false,
    rating: 0,
    artworkUrl: null,
    ...partial,
  };
}
const library = [
  track({ id: 1, title: 'Co Ty Oči?? (Explicit)', favourite: true, rating: 5 }),
  track({ id: 2, title: 'Bonus', album: 'Zhůra (Deluxe)' }),
  track({ id: 3, title: 'Bonus 2', album: 'Zhůra (Deluxe)' }),
  track({ id: 4, title: 'Clean Cut (Clean)', album: 'Jiná [Clean]', year: 2021 }),
];
const plays = [
  { trackId: 1, title: 'Co Ty Oči?? (Explicit)', artist: 'Yzomandias', playedAtMs: 1 },
  { trackId: 1, title: 'Co Ty Oči?? (Explicit)', artist: 'Yzomandias', playedAtMs: 2 },
];

const groups = groupReleaseVariants(library);
check('variant grouping', groups.length === 1 && groups[0]?.preferredAlbum === 'Zhůra (Deluxe)');
check('explicit badge', explicitBadge('Song (Explicit)') === 'explicit');
check('clean badge', explicitBadge('Song', 'Album [Clean]') === 'clean');

const releaseGroups = parseReleaseGroups({
  'release-groups': [
    { id: 'rg-1', title: 'Zhůra', 'primary-type': 'Album', 'first-release-date': '2023-05-01' },
    { id: 'rg-2', title: 'Jiná', 'primary-type': 'Album', 'first-release-date': '2021-03-01' },
    {
      id: 'rg-3',
      title: 'Nová deska',
      'primary-type': 'Album',
      'first-release-date': '2026-12-20',
    },
  ],
});
const completeness = discographyCompleteness(library, 'Yzomandias', releaseGroups);
check(
  'discography completeness',
  completeness.owned === 2 && completeness.percent === 67,
  `${completeness.owned}/${completeness.total}`,
);
check('missing album', completeness.missing[0]?.title === 'Nová deska');
check('new-release alert window', newReleasesSince(releaseGroups, '2026-01-01').length === 1);

const followed = toggleFollowedArtist(
  [],
  { name: 'Yzomandias', mbid: 'mbid-1' },
  '2026-12-27T10:00:00Z',
);
check('follow artist', followed[0]?.since === '2026-12-27' && followed[0]?.mbid === 'mbid-1');

const artist = parseMusicBrainzArtist({
  id: 'mbid-1',
  name: 'Yzomandias',
  country: 'CZ',
  relations: [
    { type: 'wikidata', url: { resource: 'https://www.wikidata.org/wiki/Q12345' } },
    { type: 'member of band', artist: { id: 'mbid-2', name: 'Milion+' } },
  ],
});
check('related artists', artist?.related[0]?.name === 'Milion+' && artist.wikidataId === 'Q12345');

const credits = parseAlbumCredits({
  id: 'rel-1',
  title: 'Zhůra',
  'artist-credit': [{ name: 'Yzomandias', joinphrase: '' }],
  'label-info': [{ 'catalog-number': 'CAT-1', label: { name: 'Milion+ Entertainment' } }],
  media: [{ 'track-count': 12 }],
});
check('album credits', credits?.labels[0]?.catalogNumber === 'CAT-1' && credits.trackCount === 12);
const images = parseCoverArtImages({
  images: [{ id: 2, types: ['Booklet'], image: 'https://example.test/booklet.jpg' }],
});
check('booklet images', images[0]?.isBooklet === true);

const popular = trackPopularity(library, plays);
check('popularity', popular[0]?.track.id === 1 && popular[0]?.badge === 'explicit');

process.env.DATABASE_URL ??= 'postgres://dockflow:dockflow@127.0.0.1:5432/dockflow';
const { musicRouter } = await import('../../packages/server/src/music');
const procedures = Object.keys(
  (musicRouter as unknown as { _def: { procedures: Record<string, unknown> } })._def.procedures,
);
for (const name of [
  'enrichmentOverview',
  'artistPage',
  'followedNewReleases',
  'albumCredits',
  'releaseVariants',
  'trackPopularity',
]) {
  check(`procedure music.${name}`, procedures.includes(name));
}

if (failures) {
  console.error(`${failures} failures`);
  process.exit(1);
}
console.log('music-enrichment-smoke all ok');
