/**
 * Listening statistics + history logic (Music slice 7, plan §8 slice 5
 * stats half). Pure functions over history snapshots joined to library
 * tracks: period filtering, top tracks/artists/albums/genres, listening
 * clock heatmap, day streaks, taste profile, history search + export.
 * Server computes authoritatively; the panel only renders.
 */

export const MUSIC_STATS_PERIODS = ['7d', '30d', '90d', '365d', 'all'] as const;
export type MusicStatsPeriod = (typeof MUSIC_STATS_PERIODS)[number];

export interface MusicHistoryEntryLike {
  id?: number | undefined;
  trackId: number | null;
  title: string;
  artist: string;
  album: string;
  contextLabel?: string | undefined;
  playedAt: Date | string;
}

export interface MusicStatsTrackLike {
  id: number;
  title: string;
  artist: string;
  album: string;
  genre?: string;
  year?: number | null | undefined;
  rating?: number;
  bpm?: number | null;
  durationMs?: number | null;
  favourite?: boolean;
}

export interface MusicRankedName {
  name: string;
  detail: string;
  plays: number;
  share: number;
}

const DAY_MS = 86_400_000;

function fold(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function playedTime(entry: MusicHistoryEntryLike): number {
  const time =
    entry.playedAt instanceof Date ? entry.playedAt.getTime() : Date.parse(entry.playedAt);
  return Number.isFinite(time) ? time : 0;
}

/** Start instant (ms) for a period ending at `now`; null for all time. */
export function musicStatsPeriodStart(period: MusicStatsPeriod, now: number): number | null {
  if (period === 'all') return null;
  const days = Number.parseInt(period, 10);
  return now - days * DAY_MS;
}

export function filterMusicHistory<T extends MusicHistoryEntryLike>(
  entries: readonly T[],
  options: { period?: MusicStatsPeriod; query?: string; now?: number | undefined } = {},
): T[] {
  const now = options.now ?? Date.now();
  const start = musicStatsPeriodStart(options.period ?? 'all', now);
  const needle = fold(options.query ?? '');
  return entries.filter((entry) => {
    const time = playedTime(entry);
    if (start != null && (time < start || time > now + DAY_MS)) return false;
    if (!needle) return true;
    const haystack = fold(
      `${entry.title} ${entry.artist} ${entry.album} ${entry.contextLabel ?? ''}`,
    );
    return needle.split(/\s+/).every((word) => haystack.includes(word));
  });
}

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

function dayKey(time: number): string {
  const date = new Date(time);
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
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

export interface MusicListeningStats {
  period: MusicStatsPeriod;
  totalPlays: number;
  uniqueTracks: number;
  uniqueArtists: number;
  uniqueAlbums: number;
  /** Sum of library durations for played tracks (estimate; 0 if unknown). */
  listeningMs: number;
  topTracks: MusicRankedName[];
  topArtists: MusicRankedName[];
  topAlbums: MusicRankedName[];
  topGenres: MusicRankedName[];
  /** Plays per hour of day, index 0-23 (local time of the server). */
  byHour: number[];
  /** Plays per weekday, index 0 = Monday .. 6 = Sunday. */
  byWeekday: number[];
  /** heatmap[weekday Mon=0][hour] play counts. */
  heatmap: number[][];
  currentStreakDays: number;
  longestStreakDays: number;
  activeDays: number;
  firstPlayedAt: string | null;
  lastPlayedAt: string | null;
  taste: {
    topGenre: string | null;
    topGenreShare: number;
    averageBpm: number | null;
    averageYear: number | null;
    averageRating: number | null;
    favouriteShare: number;
    /** 0..1, share of plays that are repeats of an already-played track. */
    repeatShare: number;
  };
  milestones: Array<{ plays: number; reached: boolean }>;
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

function csvCell(value: string): string {
  return /[",\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

export function exportMusicHistory(
  entries: readonly MusicHistoryEntryLike[],
  format: 'csv' | 'json',
): string {
  const rows = entries.map((entry) => ({
    playedAt: new Date(playedTime(entry)).toISOString(),
    title: entry.title,
    artist: entry.artist,
    album: entry.album,
    context: entry.contextLabel ?? '',
    trackId: entry.trackId,
  }));
  if (format === 'json') return JSON.stringify(rows, null, 2);
  const lines = ['playedAt,title,artist,album,context,trackId'];
  for (const row of rows) {
    lines.push(
      [row.playedAt, row.title, row.artist, row.album, row.context, String(row.trackId ?? '')]
        .map(csvCell)
        .join(','),
    );
  }
  return lines.join('\n');
}
