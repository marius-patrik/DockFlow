/** Smart-playlist smoke (music slice 5): rule evaluation, limits,
 *  templates, untrusted-rules parsing. Pure, offline. */
import { evaluateSmartPlaylist } from '../../packages/client/src/lib/evaluate-smart-playlist';
import {
  SMART_PLAYLIST_TEMPLATES,
  type SmartTrackLike,
} from '../../packages/client/src/lib/music-smart-playlist';
import { isLosslessFormat } from '../../packages/client/src/lib/music-smart-playlist-is-lossless-format';
import { parseSmartPlaylistRules } from '../../packages/client/src/lib/parse-smart-playlist-rules';

let failures = 0;
function check(name: string, condition: boolean) {
  console.log(`${condition ? 'ok' : 'FAIL'} ${name}`);
  if (!condition) failures += 1;
}

const now = new Date('2026-12-27T12:00:00Z');
const day = 86_400_000;
function track(partial: Partial<SmartTrackLike> & { id: number }): SmartTrackLike {
  return {
    title: `Track ${partial.id}`,
    artist: 'Yzomandias',
    album: 'Album',
    durationMs: 180_000,
    artworkUrl: null,
    residency: 'server',
    format: 'mp3',
    sizeBytes: 1000,
    favourite: false,
    createdAt: new Date(now.getTime() - 10 * day),
    source: 'upload',
    plays: 0,
    lastPlayedAt: null,
    ...partial,
  };
}
const tracks = [
  track({ id: 1, favourite: true, plays: 5, lastPlayedAt: new Date(now.getTime() - 200 * day) }),
  track({ id: 2, artist: 'Duchess', format: 'flac', plays: 0 }),
  track({
    id: 3,
    title: 'Život',
    durationMs: 600_000,
    createdAt: new Date(now.getTime() - 2 * day),
    plays: 9,
    lastPlayedAt: new Date(now.getTime() - day),
  }),
  track({ id: 4, residency: 'client', createdAt: new Date(now.getTime() - 400 * day), plays: 2 }),
];
const ids = (list: SmartTrackLike[]) => list.map((t) => t.id).join(',');

check(
  'all-match favourite + not played in 90d',
  ids(
    evaluateSmartPlaylist(
      tracks,
      {
        match: 'all',
        rules: [
          { field: 'favourite', operator: 'is', value: true },
          { field: 'lastPlayedDays', operator: 'notWithinDays', value: 90 },
        ],
        limit: null,
        limitBy: 'mostRecent',
      },
      now,
    ),
  ) === '1',
);
check(
  'any-match diacritics-insensitive contains',
  ids(
    evaluateSmartPlaylist(
      tracks,
      {
        match: 'any',
        rules: [
          { field: 'title', operator: 'contains', value: 'zivot' },
          { field: 'artist', operator: 'is', value: 'duchess' },
        ],
        limit: null,
        limitBy: 'mostRecent',
      },
      now,
    ),
  ) === '2,3',
);
check(
  'never played + lossless',
  ids(
    evaluateSmartPlaylist(
      tracks,
      {
        match: 'all',
        rules: [
          { field: 'plays', operator: 'is', value: 0 },
          { field: 'lossless', operator: 'is', value: true },
        ],
        limit: null,
        limitBy: 'mostRecent',
      },
      now,
    ),
  ) === '2',
);
check(
  'duration + dateAdded + residency',
  ids(
    evaluateSmartPlaylist(
      tracks,
      {
        match: 'all',
        rules: [
          { field: 'durationMinutes', operator: 'lessThan', value: 5 },
          { field: 'dateAddedDays', operator: 'notWithinDays', value: 30 },
          { field: 'residency', operator: 'is', value: 'client' },
        ],
        limit: null,
        limitBy: 'mostRecent',
      },
      now,
    ),
  ) === '4',
);
check(
  'limit mostPlayed',
  ids(
    evaluateSmartPlaylist(
      tracks,
      {
        match: 'all',
        rules: [{ field: 'plays', operator: 'atLeast', value: 1 }],
        limit: 2,
        limitBy: 'mostPlayed',
      },
      now,
    ),
  ) === '3,1',
);
check(
  'limit random is deterministic within a day',
  ids(
    evaluateSmartPlaylist(tracks, { match: 'all', rules: [], limit: 2, limitBy: 'random' }, now),
  ) ===
    ids(
      evaluateSmartPlaylist(
        tracks,
        { match: 'all', rules: [], limit: 2, limitBy: 'random' },
        new Date(now.getTime() + 3600_000),
      ),
    ),
);
check(
  'lossless formats',
  isLosslessFormat('FLAC') && !isLosslessFormat('mp3') && !isLosslessFormat(null),
);
check(
  'templates evaluate',
  SMART_PLAYLIST_TEMPLATES.every(
    (template) => evaluateSmartPlaylist(tracks, template.rules, now).length >= 0,
  ) && SMART_PLAYLIST_TEMPLATES.length === 9,
);
check(
  'parse rejects bad field',
  parseSmartPlaylistRules({ rules: [{ field: 'notAField', operator: 'is', value: 1 }] }) === null,
);
check(
  'parse clamps limit + defaults',
  parseSmartPlaylistRules({ rules: [], limit: 99999 })?.limit === 5000,
);

if (failures) process.exit(1);
console.log('music-smart-playlist-smoke: all ok');
