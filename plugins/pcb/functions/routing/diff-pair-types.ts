import type { Track, Via } from '../board';

export interface DiffPairRoute {
  positive: Track[];
  negative: Track[];
  vias: Via[];
  widthMm: number;
  gapMm: number;
  positiveLengthMm: number;
  negativeLengthMm: number;
  skewMm: number;
}

export interface NetLengthReadout {
  netId: number;
  net: string;
  lengthMm: number;
  delayPs: number;
  viaCount: number;
}

export interface TuningSettings {
  targetLengthMm: number;
  amplitudeMm: number;
  spacingMm: number;
  style: 'serpentine' | 'sawtooth';
}

export type UnrouteScope =
  | { kind: 'selected'; uuids: string[] }
  | { kind: 'net'; netId: number }
  | { kind: 'net-class'; className: string }
  | { kind: 'global' };

export interface CleanupReport {
  zeroLengthTracks: number;
  duplicateTracks: number;
  danglingTracks: number;
  redundantVias: number;
  collinearMerges: number;
}
