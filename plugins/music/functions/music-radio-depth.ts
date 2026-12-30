/**
 * Seeded radio depth (music slice 42): song/artist/genre/mood radio
 * generated from the account library — scoring, artist spacing, endless
 * refill, ICY artwork matching, scheduled-recording plan validation.
 * Pure logic, no I/O.
 */
export type RadioSeedKind = 'song' | 'artist' | 'genre' | 'mood';

export interface RadioCandidate {
  id: number;
  title: string;
  artist: string;
  genre: string;
  bpm: number | null;
  energy: number | null;
  rating: number;
  favourite: boolean;
  artworkUrl: string | null;
}

export interface RadioPick extends RadioCandidate {
  score: number;
  reason: string;
}

export const RADIO_MOODS = {
  focus: { bpm: [70, 110], energy: [0.2, 0.55] },
  chill: { bpm: [60, 100], energy: [0.1, 0.45] },
  workout: { bpm: [120, 170], energy: [0.65, 1] },
  party: { bpm: [110, 140], energy: [0.6, 1] },
  sleep: { bpm: [40, 80], energy: [0, 0.3] },
  drive: { bpm: [90, 130], energy: [0.4, 0.8] },
} as const;

export type RadioMood = keyof typeof RADIO_MOODS;
