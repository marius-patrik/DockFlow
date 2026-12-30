import assert from 'node:assert/strict';
import type {
  MusicHistoryEntryLike,
  MusicStatsTrackLike,
} from '@dockflow/plugin-music/functions/music-stats';
import { exportMusicHistory } from '../../packages/client/src/lib/export-music-history';
import { filterMusicHistory } from '../../packages/client/src/lib/filter-music-history';
import { musicListeningStats } from '../../packages/client/src/lib/music-listening-stats';

const now = new Date('2026-12-27T20:00:00').getTime();
const at = (daysAgo: number, hour: number) => {
  const date = new Date(now - daysAgo * 86_400_000);
  date.setHours(hour, 0, 0, 0);
  return date;
};
const tracks: MusicStatsTrackLike[] = [
  {
    id: 1,
    title: 'Co Ty Oči??',
    artist: 'Yzomandias',
    album: 'Album',
    genre: 'Hip hop',
    year: 2023,
    rating: 5,
    bpm: 140,
    durationMs: 180_000,
    favourite: true,
  },
  {
    id: 2,
    title: 'Druhá',
    artist: 'Yzomandias',
    album: 'Album',
    genre: 'Hip hop',
    year: 2023,
    rating: 4,
    bpm: 90,
    durationMs: 120_000,
  },
  {
    id: 3,
    title: 'Jazzová',
    artist: 'Iný',
    album: 'Iné',
    genre: 'Jazz',
    year: 2000,
    rating: 0,
    bpm: null,
    durationMs: 60_000,
  },
];
const entry = (
  track: MusicStatsTrackLike,
  daysAgo: number,
  hour: number,
): MusicHistoryEntryLike => ({
  trackId: track.id,
  title: track.title,
  artist: track.artist,
  album: track.album,
  contextLabel: '',
  playedAt: at(daysAgo, hour),
});
const history = [
  entry(tracks[0]!, 0, 20),
  entry(tracks[0]!, 1, 20),
  entry(tracks[1]!, 1, 9),
  entry(tracks[0]!, 2, 20),
  entry(tracks[2]!, 40, 9),
  { trackId: null, title: 'Preview, "live"', artist: 'Niekto', album: '', playedAt: at(0, 8) },
];

const week = musicListeningStats(history, tracks, '7d', now);
assert.equal(week.totalPlays, 5);
assert.equal(week.uniqueTracks, 3);
assert.equal(week.topTracks[0]!.name, 'Co Ty Oči??');
assert.equal(week.topTracks[0]!.plays, 3);
assert.equal(week.topArtists[0]!.name, 'Yzomandias');
assert.equal(week.topGenres[0]!.name, 'Hip hop');
assert.equal(week.listeningMs, 180_000 * 3 + 120_000);
assert.equal(week.byHour[20], 3);
assert.equal(
  week.heatmap.flat().reduce((a, b) => a + b, 0),
  5,
);
assert.equal(week.currentStreakDays, 3);
assert.equal(week.longestStreakDays, 3);
assert.equal(week.taste.averageBpm, 128);
assert.equal(week.taste.favouriteShare, 0.75);
assert.ok(week.milestones[0]!.reached === false);

const all = musicListeningStats(history, tracks, 'all', now);
assert.equal(all.totalPlays, 6);
assert.equal(all.activeDays, 4);

// Diacritics-insensitive multi-word history search.
assert.equal(filterMusicHistory(history, { query: 'yzomandias oci', now }).length, 3);
assert.equal(filterMusicHistory(history, { period: '30d', now }).length, 5);

const csv = exportMusicHistory(history, 'csv');
assert.ok(csv.startsWith('playedAt,title,artist,album,context,trackId'));
assert.ok(csv.includes('"Preview, ""live"""'));
const json = JSON.parse(exportMusicHistory(history, 'json')) as Array<{ title: string }>;
assert.equal(json.length, 6);

console.log('music-stats-smoke: all ok');
