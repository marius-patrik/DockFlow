/**
 * Music dynamic mixes smoke (slice 38): catalogue, all ten mixes
 * from a synthetic library + history, determinism, procedure
 * presence. Pure — no DB.
 */

import type { MixTrackLike } from '@dockflow/plugin-music/functions/music-dynamic-mixes';
import { dynamicMixCatalogue } from '../../packages/client/src/lib/dynamic-mix-catalogue';
import { generateDynamicMix } from '../../packages/client/src/lib/generate-dynamic-mix';
import { generateDynamicMixes } from '../../packages/client/src/lib/generate-dynamic-mixes';
import { musicDynamicMixProcedures } from '../../packages/server/src/music-dynamic-mixes';

let failures = 0;
function check(name: string, ok: boolean) {
  if (!ok) {
    failures += 1;
    console.error(`FAIL ${name}`);
  }
}

const NOW = Date.parse('2026-12-27T12:00:00Z');
const DAY = 86_400_000;
const tracks: MixTrackLike[] = Array.from({ length: 30 }, (_, i) => ({
  id: i + 1,
  title: `Song ${i + 1}`,
  artist: i % 3 === 0 ? 'Yzomandias' : `Artist ${i % 7}`,
  album: 'Album',
  durationMs: 180_000,
  artworkUrl: null,
  residency: 'server',
  format: 'flac',
  sizeBytes: 1,
  favourite: i % 5 === 0,
  genre: i % 2 ? 'Hip hop' : 'Dance',
  year: 1995 + (i % 30),
  rating: i % 6,
  bpm: 80 + i * 3,
  energy: (i % 10) / 10,
  danceability: (i % 9) / 9,
  valence: 0.5,
  plays: i % 4,
  createdAt: new Date(NOW - i * DAY),
}));
const history = tracks.flatMap((track) =>
  Array.from({ length: track.id % 5 }, (_, i) => ({
    trackId: track.id,
    playedAt: new Date(NOW - (i + 1) * DAY),
  })),
);

check('catalogue', dynamicMixCatalogue().length === 10);
const mixes = generateDynamicMixes(tracks, history, {
  now: NOW,
  followedArtists: ['Yzomandias'],
  blendArtists: ['Artist 1'],
  mood: 'workout',
});
check('all mixes', mixes.length === 10);
check('daily filled', mixes[0]!.trackIds.length > 0);
check(
  'deterministic',
  JSON.stringify(generateDynamicMix('daily', tracks, history, { now: NOW }).trackIds) ===
    JSON.stringify(mixes[0]!.trackIds),
);
check('release radar followed only', mixes[5]!.trackIds.length > 0);
for (const name of [
  'dynamicMixCatalogue',
  'dynamicMixes',
  'dynamicMix',
  'tasteProfile',
  'saveDynamicMix',
] as const) {
  check(`procedure ${name}`, name in musicDynamicMixProcedures);
}

if (failures) {
  console.error(`music-dynamic-mixes-smoke: ${failures} failure(s)`);
  process.exit(1);
}
console.log('music-dynamic-mixes-smoke: all ok');
