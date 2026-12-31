import {
  DAY_MS,
  type MusicHistoryEntryLike,
  type MusicListeningStats,
  type MusicRankedName,
  type MusicStatsPeriod,
  type MusicStatsTrackLike,
} from '@dockflow/plugin-music/functions/music-stats';
import { filterMusicHistory } from './filter-music-history';
import { dayKey } from './music-stats-day-key';
import { fold } from './music-stats-fold';
import { playedTime } from './music-stats-played-time';

function rankNames(
  entries: readonly MusicHistoryEntryLike[],
  keyOf: (entry: MusicHistoryEntryLike) => { name: string; detail: string } | null,
  limit: number,
): MusicRankedName[] {
  const counts = new Map<string, MusicRankedName>();
  for (const entry of entries) {
    const key = keyOf(entry);
    if (!key?.name) continue;
    const id = fold(`${key.name}\u0000${key.detail}`);
    const row = counts.get(id) ?? { ...key, plays: 0, share: 0 };
    row.plays += 1;
    counts.set(id, row);
  }
  const total = entries.length || 1;
  return [...counts.values()]
    .sort((a, b) => b.plays - a.plays || a.name.localeCompare(b.name))
    .slice(0, limit)
    .map((row) => ({ ...row, share: row.plays / total }));
}

function streaks(entries: readonly MusicHistoryEntryLike[], now: number) {
  const days = new Set(entries.map((entry) => dayKey(playedTime(entry))));
  let longest = 0;
  let run = 0;
  let previous: number | null = null;
  const sorted = [...days]
    .map((key) => {
      const [year = 0, month = 0, day] = key.split('-').map(Number);
      return new Date(year, month, day).getTime();
    })
    .sort((a, b) => a - b);
  for (const day of sorted) {
    run = previous != null && Math.round((day - previous) / DAY_MS) === 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = day;
  }
  // Current streak counts today, or yesterday if today has no play yet.
  let current = 0;
  let cursor = new Date(now);
  if (!days.has(dayKey(cursor.getTime()))) cursor = new Date(now - DAY_MS);
  while (days.has(dayKey(cursor.getTime()))) {
    current += 1;
    cursor = new Date(cursor.getTime() - DAY_MS);
  }
  return { currentStreakDays: current, longestStreakDays: longest, activeDays: days.size };
}

export function musicListeningStats(
  entries: readonly MusicHistoryEntryLike[],
  tracks: readonly MusicStatsTrackLike[],
  period: MusicStatsPeriod = 'all',
  now: number = Date.now(),
): MusicListeningStats {
  const scoped = filterMusicHistory(entries, { period, now });
  const trackById = new Map(tracks.map((track) => [track.id, track]));
  const byHour = Array.from({ length: 24 }, () => 0);
  const byWeekday = Array.from({ length: 7 }, () => 0);
  const heatmap = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 0));
  let listeningMs = 0;
  let bpmSum = 0;
  let bpmCount = 0;
  let yearSum = 0;
  let yearCount = 0;
  let ratingSum = 0;
  let ratingCount = 0;
  let favouritePlays = 0;
  let knownPlays = 0;
  const genreEntries: MusicHistoryEntryLike[] = [];
  for (const entry of scoped) {
    const date = new Date(playedTime(entry));
    const weekday = (date.getDay() + 6) % 7;
    byHour[date.getHours()] = (byHour[date.getHours()] ?? 0) + 1;
    byWeekday[weekday] = (byWeekday[weekday] ?? 0) + 1;
    if (!heatmap[weekday]) heatmap[weekday] = [];
    const heatRow = heatmap[weekday];
    heatRow[date.getHours()] = (heatRow[date.getHours()] ?? 0) + 1;
    const track = entry.trackId != null ? trackById.get(entry.trackId) : undefined;
    if (!track) continue;
    knownPlays += 1;
    listeningMs += track.durationMs ?? 0;
    if (track.genre) genreEntries.push({ ...entry, title: track.genre, artist: '', album: '' });
    if (track.bpm) {
      bpmSum += track.bpm;
      bpmCount += 1;
    }
    if (track.year) {
      yearSum += track.year;
      yearCount += 1;
    }
    if (track.rating) {
      ratingSum += track.rating;
      ratingCount += 1;
    }
    if (track.favourite) favouritePlays += 1;
  }
  const topGenres = rankNames(genreEntries, (entry) => ({ name: entry.title, detail: '' }), 10).map(
    (row) => ({ ...row, share: scoped.length ? row.plays / scoped.length : 0 }),
  );
  const uniqueTracks = new Set(
    scoped.map((entry) =>
      entry.trackId != null ? `id:${entry.trackId}` : fold(`${entry.artist} ${entry.title}`),
    ),
  ).size;
  const times = scoped.map(playedTime).filter((time) => time > 0);
  return {
    period,
    totalPlays: scoped.length,
    uniqueTracks,
    uniqueArtists: new Set(scoped.map((entry) => fold(entry.artist)).filter(Boolean)).size,
    uniqueAlbums: new Set(
      scoped.map((entry) => fold(`${entry.artist} ${entry.album}`)).filter((key) => key.trim()),
    ).size,
    listeningMs,
    topTracks: rankNames(scoped, (entry) => ({ name: entry.title, detail: entry.artist }), 20),
    topArtists: rankNames(scoped, (entry) => ({ name: entry.artist, detail: '' }), 20),
    topAlbums: rankNames(
      scoped,
      (entry) => (entry.album ? { name: entry.album, detail: entry.artist } : null),
      20,
    ),
    topGenres,
    byHour,
    byWeekday,
    heatmap,
    ...streaks(scoped, now),
    firstPlayedAt: times.length ? new Date(Math.min(...times)).toISOString() : null,
    lastPlayedAt: times.length ? new Date(Math.max(...times)).toISOString() : null,
    taste: {
      topGenre: topGenres[0]?.name ?? null,
      topGenreShare: topGenres[0]?.share ?? 0,
      averageBpm: bpmCount ? Math.round(bpmSum / bpmCount) : null,
      averageYear: yearCount ? Math.round(yearSum / yearCount) : null,
      averageRating: ratingCount ? ratingSum / ratingCount : null,
      favouriteShare: knownPlays ? favouritePlays / knownPlays : 0,
      repeatShare: scoped.length ? 1 - uniqueTracks / scoped.length : 0,
    },
    milestones: [10, 50, 100, 500, 1000, 5000, 10000].map((plays) => ({
      plays,
      reached: scoped.length >= plays,
    })),
  };
}
