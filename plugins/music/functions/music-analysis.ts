/**
 * Pure server audio-analysis logic for the Music panel (slice 11,
 * .agents/notes/plans/music-app.md): loudness parsing (ffmpeg loudnorm JSON),
 * BPM detection (onset-envelope autocorrelation), musical key
 * detection (chromagram + Krumhansl profiles, Camelot notation),
 * energy/danceability/valence estimation, and silence/segment
 * detection over decoded mono PCM. Shared by the server analysis
 * procedures (auto-MCP) and .dev/scripts/music-analysis-smoke.ts.
 * No new dependencies; estimation is heuristic and labelled as such.
 */
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

export interface LoudnessResult {
  integratedLufs: number;
  truePeakDb: number;
  loudnessRangeLu: number;
  thresholdLufs: number;
  /** Gain in dB to reach the -14 LUFS streaming target, peak-capped. */
  normalisationGainDb: number;
}
export interface BpmResult {
  bpm: number;
  confidence: number;
}
export const MAJOR_PROFILE = [
  6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88,
];
export const MINOR_PROFILE = [
  6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17,
];
export const KEY_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
/** Camelot wheel codes by pitch class (C=0) for major (B) and minor (A). */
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
export interface KeyResult {
  key: string;
  mode: 'major' | 'minor';
  camelot: string;
  confidence: number;
}
export interface EnergyResult {
  energy: number;
  danceability: number;
  valence: number;
  spectralCentroidHz: number;
  rmsDb: number;
}
export interface SilenceSegment {
  startSec: number;
  endSec: number;
}
export interface SegmentResult {
  silence: SilenceSegment[];
  introSilenceSec: number;
  outroSilenceSec: number;
  /** Energy change points (seconds) — candidate section/chorus markers. */
  sectionMarkersSec: number[];
}
export interface TrackAnalysis {
  bpm: number | null;
  bpmConfidence: number | null;
  key: string | null;
  mode: 'major' | 'minor' | null;
  camelot: string | null;
  keyConfidence: number | null;
  energy: number;
  danceability: number;
  valence: number;
  spectralCentroidHz: number;
  rmsDb: number;
  silence: SilenceSegment[];
  introSilenceSec: number;
  outroSilenceSec: number;
  sectionMarkersSec: number[];
}
