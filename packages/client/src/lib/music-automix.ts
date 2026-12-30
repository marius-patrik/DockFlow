/**
 * Music slice 12: automix / harmonic mixing (.agents/notes/plans/music-app.md).
 * Pure transition scoring over slice-11 analysis (BPM, Camelot key,
 * energy, loudness): key relation, tempo match incl. half/double-time,
 * energy-arc fit and loudness step combine into a 0-100 score with a
 * concrete crossfade plan (seconds, curve, tempo adjust). `planAutomix`
 * greedily orders a set from a seed with artist spacing; `smartShuffle`
 * is a deterministic seeded shuffle with the same spacing rule.
 */
export interface AutomixTrack {
  id: number;
  title: string;
  artist: string;
  bpm: number | null;
  /** Camelot code ("8A") or key name ("A minor", "Am", "F# major"). */
  musicalKey: string;
  energy: number | null;
  loudnessLufs: number | null;
  durationMs: number | null;
  favourite?: boolean;
  rating?: number;
  introSilenceSec?: number | null;
  outroSilenceSec?: number | null;
}
export type EnergyArc = 'flat' | 'build' | 'peak' | 'cooldown';
export type KeyRelation =
  'same' | 'relative' | 'adjacent' | 'energy-boost' | 'mood-shift' | 'clash' | 'unknown';
export interface TransitionPlan {
  fromId: number;
  toId: number;
  score: number;
  keyRelation: KeyRelation;
  /** Signed tempo difference after half/double-time folding, percent. */
  bpmDeltaPct: number | null;
  /** Playback-rate adjust for the incoming track to beatmatch, percent. */
  tempoAdjustPct: number | null;
  energyDelta: number | null;
  loudnessDeltaDb: number | null;
  crossfadeSec: number;
  curve: 'equal-power' | 'linear' | 's-curve';
  /** Start the crossfade this many seconds before the outgoing track ends. */
  startBeforeEndSec: number;
}
export const CAMELOT_MAJOR = [
  '8B',
  '3B',
  '10B',
  '5B',
  '12B',
  '7B',
  '2B',
  '9B',
  '4B',
  '11B',
  '6B',
  '1B',
];
export const CAMELOT_MINOR = [
  '5A',
  '12A',
  '7A',
  '2A',
  '9A',
  '4A',
  '11A',
  '6A',
  '1A',
  '8A',
  '3A',
  '10A',
];
export const PITCH: Record<string, number> = {
  C: 0,
  'B#': 0,
  'C#': 1,
  DB: 1,
  D: 2,
  'D#': 3,
  EB: 3,
  E: 4,
  FB: 4,
  F: 5,
  'E#': 5,
  'F#': 6,
  GB: 6,
  G: 7,
  'G#': 8,
  AB: 8,
  A: 9,
  'A#': 10,
  BB: 10,
  B: 11,
  CB: 11,
};
export const KEY_SCORE: Record<KeyRelation, number> = {
  same: 40,
  relative: 36,
  adjacent: 34,
  'energy-boost': 28,
  'mood-shift': 22,
  clash: 4,
  unknown: 18,
};
export interface AutomixPlan {
  tracks: AutomixTrack[];
  transitions: TransitionPlan[];
  averageScore: number;
  totalDurationMs: number;
}
