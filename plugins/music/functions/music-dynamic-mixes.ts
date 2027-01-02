/**
 * Dynamic mixes (Music slice 38, .agents/requirements/music-dynamic-mixes.md):
 * daily/weekly generated mixes, on-repeat, repeat-rewind, discover,
 * release radar, blend, time capsule/decade, mood/activity and smart
 * shuffle seed mixes. Pure and deterministic: daily seeds from the
 * calendar day, weekly-class mixes from the ISO week, so a mix is
 * stable inside its period and rotates after it. Shared by server
 * procedures (auto-MCP), the Mixes panel section and unit tests.
 */
import type { LibraryTrackLike } from './music-library';
export const DYNAMIC_MIX_KINDS = [
  'daily',
  'weekly',
  'onRepeat',
  'repeatRewind',
  'discover',
  'releaseRadar',
  'blend',
  'timeCapsule',
  'mood',
  'smartShuffle',
] as const;
export type DynamicMixKind = (typeof DYNAMIC_MIX_KINDS)[number];
export const MIX_MOODS = ['focus', 'workout', 'chill'] as const;
export type MixMood = (typeof MIX_MOODS)[number];
export interface MixTrackLike extends LibraryTrackLike {
  plays?: number;
  lastPlayedAt?: string | Date | null;
}
export interface MixHistoryLike {
  trackId: number | null;
  playedAt: string | Date;
}
export interface MixExternalCandidate {
  title: string;
  artist: string;
  album?: string;
  year?: number | null;
  source: string;
  ref: string;
}
export interface MixOptions {
  now?: number;
  limit?: number;
  seed?: string;
  followedArtists?: string[];
  /** Second taste profile for blend: artist -> weight (or plain names). */
  blendArtists?: (string | { artist: string; weight: number })[];
  mood?: MixMood;
  decade?: number;
  seedTrackId?: number;
  externalCandidates?: MixExternalCandidate[];
}
export interface DynamicMix {
  kind: DynamicMixKind;
  title: string;
  subtitle: string;
  seed: string;
  generatedFor: string;
  trackIds: number[];
  external: (MixExternalCandidate & { reason: string })[];
  reasons: Record<number, string>;
  stats: { tracks: number; artists: number; durationMs: number; external: number };
}
export const DAY_MS = 86_400_000;
export interface TasteProfile {
  artists: { artist: string; weight: number }[];
  genres: { genre: string; weight: number }[];
  totalPlays: number;
}
export interface Scored {
  track: MixTrackLike;
  score: number;
  reason: string;
}
export const MOOD_TARGETS: Record<
  MixMood,
  {
    bpm: [number, number];
    energy: [number, number];
    valence: [number, number];
    dance: [number, number];
    genres: string[];
  }
> = {
  focus: {
    bpm: [60, 110],
    energy: [0, 0.55],
    valence: [0.2, 0.8],
    dance: [0, 0.6],
    genres: ['ambient', 'classical', 'jazz', 'lo-fi', 'instrumental', 'soundtrack'],
  },
  workout: {
    bpm: [120, 180],
    energy: [0.65, 1],
    valence: [0.4, 1],
    dance: [0.5, 1],
    genres: ['dance', 'electronic', 'hip-hop', 'rock', 'metal', 'pop'],
  },
  chill: {
    bpm: [50, 100],
    energy: [0, 0.45],
    valence: [0.3, 0.9],
    dance: [0, 0.55],
    genres: ['soul', 'r&b', 'folk', 'acoustic', 'jazz', 'downtempo'],
  },
};
