/**
 * Video slice 34 (parity §37): multi-window session & state engine.
 * Pure decisions only — session snapshots, per-file state keyed by a
 * credential-free source hash, crash recovery, audio-focus/ducking
 * policy, sleep timer, wake status and state export/import.
 */
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { isSensitiveQueryKey } from './is-sensitive-query-key';

export interface SessionPlayer {
  id: string;
  source: string;
  positionSec: number;
  durationSec: number;
  rate: number;
  volume: number;
  audioTrack: number;
  subtitleTrack: number;
  queue: string[];
  queueIndex: number;
  playing: boolean;
}
export interface SessionSnapshot {
  version: 1;
  savedAt: number;
  players: SessionPlayer[];
}
export interface FileState {
  positionSec: number;
  rate: number;
  volume: number;
  audioTrack: number;
  subtitleTrack: number;
  audioDelayMs: number;
  subtitleDelayMs: number;
  brightness: number;
  contrast: number;
  bookmarks: number[];
  updatedAt: number;
}
export const MAX_PLAYERS = 16;
export const MAX_QUEUE = 500;
export const MAX_FILE_STATES = 1000;
export const MAX_BOOKMARKS = 200;
export interface RecoveryPlan {
  players: SessionPlayer[];
  ageSec: number;
  stale: boolean;
  wasPlaying: string[];
}
export type AudioFocusPolicy = 'pause-others' | 'duck-others' | 'allow-all';
export interface FocusAction {
  playerId: string;
  action: 'pause' | 'duck' | 'keep';
}
export type SleepMode = 'minutes' | 'end-of-item' | 'end-of-chapter';
export interface SleepPlan {
  mode: SleepMode;
  fireInSec: number | null;
  action: 'pause' | 'stop';
  reason: string;
}
export type WakeStatus = 'pending' | 'due' | 'missed' | 'none';
export interface VideoStateExport {
  version: 1;
  exportedAt: number;
  session: SessionSnapshot;
  fileStates: Record<string, FileState>;
  preferences: Record<string, unknown>;
}
