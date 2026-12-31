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

export const DAY_MS = 86_400_000;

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
